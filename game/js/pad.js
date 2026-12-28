/* ЖЕЛЕЙКИ — пульт (телефон).
   Экраны: вход, гардероб, пульт (джойстик-капля, кнопки, живое желе, эмоции, «Готов»), настройки партии для главного.
   Использует: NET, WARDROBE, Jelly, JELLY, SFX (по SPEC.md). Любой модуль может отсутствовать —
   пульт тогда деградирует, но кнопки и джойстик продолжают работать. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const DONE_KEY = 'zheleyki-wardrobe-done';
  const HINT_KEY = 'zheleyki-stick-seen';
  const HAND_KEY = 'zheleyki-lefty';
  // Айфон и айпад (там любой браузер — это Safari): pointer-события он обрывает на двойном тапе, долгом нажатии и щипке,
  // поэтому касания пульта читаем из touch-событий. ?touch=1 — то же самое для проверки на другом устройстве
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const BY_TOUCH = 'ontouchstart' in window && (IOS || /[?&]touch=1/.test(location.search));
  const skipPointer = (e) => BY_TOUCH && e.pointerType === 'touch';
  const ROOM_KEY = 'zheleyki-room'; // sessionStorage: в какую комнату уже вошли в этой вкладке
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const EMOTES = [
    { id: 'hi', text: 'Привет!' },
    { id: 'lol', text: 'Ха-ха' },
    { id: 'oops', text: 'Ой' },
    { id: 'go', text: 'Погнали!' },
    { id: 'hmm', text: 'Хм…' },
    { id: 'love', text: 'Обожаю' },
    { id: 'boo', text: 'Фу' },
    { id: 'wait', text: 'Ждите!' }
  ];

  /* состояния экрана «подключение» */
  const MSG = {
    search: { mood: 'search', text: 'Подключаемся…', retry: false, other: true },
    notfound: { mood: 'huh', text: 'Комната не найдена', sub: 'Проверь четыре буквы на большом экране или попробуй ещё раз', retry: true, other: true },
    slow: { mood: 'huh', text: 'Комната молчит', sub: 'Проверь код и интернет', retry: true, other: true },
    full: { mood: 'huh', text: 'Комната полная', sub: 'Подожди, пока кто-нибудь выйдет', retry: true, other: true },
    lost: { mood: 'sleep', text: 'Связь пропала', sub: 'Желе задремало. Разбудим?', retry: true, other: true },
    replaced: { mood: 'sleep', text: 'Пульт открыт в другой вкладке', sub: 'Играй там или вернись сюда', retry: true, other: true }
  };

  const S = {
    profile: null,
    look: null,
    cl: null,
    connId: 0,
    code: '',
    joined: false,
    joinTimer: 0,
    view: 'login',
    screen: '',
    ready: false,
    offline: false,
    cat: '',
    wardBuilt: false,
    pad: null,      // схема пульта от экрана во время мини-игры (null — лобби)
    result: null,   // итог раунда/партии
    sad: false,
    layoutKey: '',
    phaseKey: '',
    auto: false     // идёт автовход после перезагрузки страницы
  };

  const VIEWS = { login: 'v-login', msg: 'v-msg', ward: 'v-ward', pad: 'v-pad' };

  /* ---------- мелочи ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* нет хранилища */ } }
  function roomGet() {
    try { const r = JSON.parse(sessionStorage.getItem(ROOM_KEY)); return r && cleanCode(r.code).length === 4 ? r : null; } catch (e) { return null; }
  }
  function roomSet() {
    try { sessionStorage.setItem(ROOM_KEY, JSON.stringify({ code: S.code, pid: S.profile.pid, name: S.profile.name })); } catch (e) { /* нет хранилища */ }
    try { history.replaceState(null, '', location.pathname + '?r=' + S.code); } catch (e) { /* адрес не поменялся — не страшно */ }
  }
  function roomForget() { S.auto = false; try { sessionStorage.removeItem(ROOM_KEY); } catch (e) { /* нет хранилища */ } }
  function vib(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* нет вибро */ } }
  function sfx(name, opts) { try { if (window.SFX) window.SFX.play(name, opts); } catch (e) { /* нет звука */ } }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function send(msg) {
    if (!S.cl) return false;
    try { S.cl.send(msg); return true; } catch (e) { return false; }
  }

  const LOOKALIKE = { 'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'К': 'K', 'М': 'M', 'О': 'O', 'Р': 'P', 'Т': 'T', 'Х': 'X' };
  function cleanCode(s) {
    return String(s || '').toUpperCase().split('').map((ch) => LOOKALIKE[ch] || ch).join('').replace(/[^A-Z]/g, '').slice(0, 4);
  }

  function validLook(l) {
    try { if (window.WARDROBE && window.WARDROBE.validateLook) return window.WARDROBE.validateLook(l); } catch (e) { /* ниже запасной вариант */ }
    return l || {};
  }
  function defaultLook() {
    try { if (window.WARDROBE) return window.WARDROBE.defaultLook(); } catch (e) { /* пусто */ }
    return {};
  }
  function randomLook() {
    try { if (window.WARDROBE) return window.WARDROBE.randomLook(); } catch (e) { /* пусто */ }
    return defaultLook();
  }
  function flavorColor(look) {
    const list = (window.WARDROBE && window.WARDROBE.flavors) || [];
    const f = list.find((x) => look && x.id === look.flavor);
    return f ? f.color : '#FF4F79';
  }

  /* ---------- экраны ---------- */
  function showView(v) {
    if (S.view === 'pad' && v !== 'pad') { releaseInput(); closeEmotes(); }
    S.view = v;
    Object.keys(VIEWS).forEach((k) => $(VIEWS[k]).classList.toggle('is-on', k === v));
    if (v === 'ward') { buildWardrobe(); fitPreview(); renderNow(); }
    if (v === 'pad') { renderPad(); layoutStick(); fitLive(); }
    if (v === 'ward' || v === 'pad') lockOn(); else lockOff();
    if (v !== 'login') { unshift(); setTimeout(unshift, 350); }
  }

  // айфон после клавиатуры оставляет страницу сдвинутой: рисунок в одном месте, а касания в другом
  function unshift() {
    if (S.view === 'login') return;
    const a = document.activeElement, vv = window.visualViewport;
    if (a && a.tagName === 'INPUT') a.blur();
    if (window.scrollX || window.scrollY || (vv && (vv.offsetTop > 0.5 || vv.offsetLeft > 0.5))) window.scrollTo(0, 0);
    if (S.view === 'pad') layoutStick();
  }

  function showMsg(state, sub) {
    const m = MSG[state] || MSG.lost;
    $('msg-text').textContent = m.text;
    const subText = sub != null ? sub : (state === 'search' && S.code ? 'Комната ' + S.code : (m.sub || ''));
    $('msg-sub').textContent = subText;
    $('msg-sub').hidden = !subText;
    $('retry').hidden = !m.retry;
    $('msg-other').hidden = !m.other;
    const blob = $('blob');
    blob.dataset.mood = m.mood;
    blob.style.setProperty('--blob', flavorColor(S.look));
    $('v-msg').dataset.state = state;
    showView('msg');
    if (m.retry) $('retry').focus({ preventScroll: true });
  }

  function loginError(text, focusId) {
    $('login-err').textContent = text || '';
    showView('login');
    if (focusId) $(focusId).focus();
  }

  /* ---------- Wake Lock ---------- */
  let wake = null;
  function lockOn() {
    try {
      if (!('wakeLock' in navigator) || wake || document.hidden) return;
      navigator.wakeLock.request('screen').then((w) => {
        wake = w;
        w.addEventListener('release', () => { if (wake === w) wake = null; });
      }).catch(() => { /* не страшно */ });
    } catch (e) { /* не страшно */ }
  }
  function lockOff() {
    if (!wake) return;
    try { wake.release().catch(() => {}); } catch (e) { /* не страшно */ }
    wake = null;
  }

  /* ---------- всплывашка ---------- */
  let toastTimer = 0;
  function toast(text) {
    const t = $('toast');
    t.textContent = String(text || '').slice(0, 120);
    t.hidden = false;
    t.classList.remove('is-in');
    void t.offsetWidth;
    t.classList.add('is-in');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  /* плашка «связь пропала»: желе наверху засыпает, управление тускнеет */
  function showConn(text) {
    const c = $('conn');
    if (text) { c.textContent = text; c.hidden = false; } else { c.hidden = true; }
    const off = !!text;
    if (off !== S.offline) {
      S.offline = off;
      $('v-pad').classList.toggle('is-offline', off);
      syncLive();
    }
  }

  /* ---------- связь ---------- */
  function closeClient() {
    S.connId++;
    clearTimeout(S.joinTimer);
    releaseInput();
    if (S.cl) { try { S.cl.close(); } catch (e) { /* уже закрыт */ } S.cl = null; }
    S.joined = false;
    showConn('');
  }

  function connect(code) {
    closeClient();
    S.code = code;
    S.ready = false;
    showMsg('search');
    const id = ++S.connId;
    const alive = (fn) => function () { if (id === S.connId) return fn.apply(null, arguments); };
    S.joinTimer = setTimeout(() => {
      if (id === S.connId && !S.joined && S.view === 'msg') showMsg('slow');
    }, 16000);
    try {
      S.cl = window.NET.createClient({
        code: code,
        profile: S.profile,
        onWelcome: alive(onWelcome),
        onMessage: alive(onMessage),
        onStatus: alive(onStatus),
        onClose: alive(onClose)
      });
    } catch (e) {
      console.error(e);
      showMsg('slow', 'Не получилось запустить связь. Проверь интернет.');
    }
  }

  function onWelcome(msg) {
    clearTimeout(S.joinTimer);
    const again = S.joined;
    S.joined = true;
    const back = S.auto; // вернулся после перезагрузки — сразу на пульт, не в гардероб
    S.auto = false;
    showConn('');
    if (msg && msg.name && msg.name !== S.profile.name) {
      S.profile.name = msg.name;
      window.NET.saveProfile(S.profile);
    }
    roomSet();
    if (again) {
      S.pause = null; // если пауза ещё идёт, экран пришлёт её снова
      resendInput();
    }
    if (S.view === 'msg' || S.view === 'login') {
      showView(back || lsGet(DONE_KEY) ? 'pad' : 'ward');
    } else {
      renderPad();
    }
  }

  function onStatus(text, kind) {
    if (S.joined) {
      if (kind === 'lost' || kind === 'connecting') showConn('Связь пропала, переподключаемся…');
      else if (kind === 'ok') showConn('');
      return;
    }
    if (kind === 'ok') { showConn(''); return; }
    if (kind === 'error' && S.view === 'msg' && text) $('msg-sub').textContent = text;
  }

  function onClose(reason) {
    clearTimeout(S.joinTimer);
    S.joined = false;
    S.cl = null;
    releaseInput();
    showConn('');
    if (reason === 'not-found') {
      const auto = S.auto;
      roomForget();
      if (auto) loginError('Комнаты ' + S.code + ' уже нет. Введи новый код');
      else showMsg('notfound');
    } else if (reason === 'full') {
      showMsg('full');
    } else if (reason === 'kicked') {
      roomForget();
      loginError('Тебя убрали из комнаты', 'in-room');
    } else if (reason === 'replaced') {
      showMsg('replaced');
    } else {
      showMsg('lost');
    }
  }

  function onMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'screen': applyScreen(msg); break;
      case 'pad': applyPad(msg); break;
      case 'result': applyResult(msg); break;
      case 'photo': takePhoto(msg); break;
      case 'buzz': vib(clamp(Number(msg.ms) || 100, 10, 1000)); liveBuzz(); break;
      case 'toast': if (msg.text) toast(msg.text); break;
      case 'skin': S.skin = typeof msg.flavor === 'string' ? msg.flavor : null; syncLive(); break;   // вкус занят — на эту партию другой
      case 'pause': applyPause(msg); break;
      default: break;
    }
  }

  /* пауза: ею управляет только компьютер, телефон просто показывает, что игра ждёт */
  function applyPause(msg) {
    S.pause = !!msg.on;
    if (S.pause) releaseInput();
    renderPause();
  }

  function renderPause() {
    const on = !!S.pause && inGame();
    $('pausebox').hidden = !on;
    $('v-pad').classList.toggle('is-paused', on);
  }

  // язык: свой выбор на телефоне важнее, иначе — как на большом экране
  function setLang(l) {
    LANG.set(l);
    document.querySelectorAll('.b-lang').forEach((b) => { b.textContent = LANG.lang === 'kk' ? 'Русский' : 'Қазақша'; });
  }

  function applyScreen(msg) {
    const hl = msg.settings && msg.settings.lang;
    if (Array.isArray(msg.names)) msg.names.forEach(LANG.name);   // имена игроков не переводятся
    if (hl) { lsSet('zheleyki-lang-host', hl); if (!lsGet('zheleyki-lang')) setLang(hl); }
    if ('s' in msg) {
      S.screen = msg.s;
      if (S.screen !== 'game') { S.pad = null; setResult(null); if (S.skin) { S.skin = null; syncLive(); } }
    }
    if ('ready' in msg) S.ready = !!msg.ready;
    if (S.screen !== 'game') S.pause = null;
    renderPad();
    renderPause();
  }

  /* ---------- вход ---------- */
  function submitLogin(e) {
    e.preventDefault();
    try { if (window.SFX) window.SFX.unlock(); } catch (err) { /* без звука */ }
    if (!window.NET) { loginError('Не загрузился модуль связи — обнови страницу'); return; }
    const code = cleanCode($('in-room').value);
    const name = $('in-name').value.replace(/\s+/g, ' ').trim().slice(0, 14);
    if (code.length !== 4) { loginError('Код — четыре буквы, он написан на большом экране', 'in-room'); return; }
    if (!name) { loginError('Напиши, как тебя зовут', 'in-name'); return; }
    $('login-err').textContent = '';
    if (!lsGet(DONE_KEY) && !S.profile.name) S.look = randomLook();
    S.profile.name = name; LANG.name(name);
    S.profile.look = S.look;
    window.NET.saveProfile(S.profile);
    connect(code);
  }

  /* ---------- гардероб ---------- */
  const W = { cv: null, ctx: null, dpr: 1, w: 0, h: 0, cx: 0, cy: 0, r: 40, jelly: null, nextPoke: 0, broken: false, spin: null };

  function itemsFor(cat) {
    const wd = window.WARDROBE;
    if (!wd) return [];
    if (cat === 'flavor') return wd.flavors || [];
    return (wd.items && wd.items[cat]) || [];
  }
  function catList() {
    const l = (window.WARDROBE && window.WARDROBE.categories) || [];
    return window.STICKERS ? l.concat({ id: 'stickers', name: 'Наклейки' }) : l;
  }
  function itemName(cat, id) {
    const it = itemsFor(cat).find((x) => x.id === id);
    return it ? (it.name || it.id) : '';
  }

  function buildWardrobe() {
    if (S.wardBuilt) return;
    S.wardBuilt = true;
    const cats = catList();
    if (!S.cat && cats.length) S.cat = cats[0].id;
    const tabs = $('w-tabs');
    tabs.textContent = '';
    cats.forEach((c) => {
      const b = el('button', 'cat', c.name);
      b.type = 'button';
      b.dataset.cat = c.id;
      tabs.appendChild(b);
    });
    renderGrid(0);
  }

  function renderTabs() {
    $('w-tabs').querySelectorAll('.cat').forEach((b) => {
      const on = b.dataset.cat === S.cat;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* что сейчас надето в выбранной категории — подпись в шапке */
  function renderNow() {
    const c = catList().find((x) => x.id === S.cat);
    const now = $('w-now');
    now.textContent = '';
    if (!c) return;
    now.appendChild(el('small', null, c.name));
    now.appendChild(el('span', null, S.cat === 'stickers' ? STICKERS.count() + ' из ' + STICKERS.list.length : itemName(S.cat, S.look[S.cat]) || '—'));
  }

  function renderGrid(dir) {
    renderTabs();
    const grid = $('w-grid');
    grid.textContent = '';
    grid.scrollTop = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const album = S.cat === 'stickers';
    grid.classList.toggle('is-album', album);
    if (album) $('b-ward').classList.remove('has-new');
    (album ? STICKERS.list : itemsFor(S.cat)).forEach((it, i) => {
      const b = el('button', 'cell');
      b.type = 'button';
      b.dataset.id = it.id;
      b.style.setProperty('--i', String(Math.min(i, 9)));
      const cv = document.createElement('canvas');
      cv.width = Math.round(64 * dpr);
      cv.height = Math.round(64 * dpr);
      b.appendChild(cv);
      const lock = album && !STICKERS.got(it.id);
      b.classList.toggle('is-lock', lock);
      b.appendChild(el('span', null, it.name || it.id));
      if (lock) {
        const pr = STICKERS.progress(it.id);
        if (pr.need > 1) b.appendChild(el('small', null, pr.have + ' из ' + pr.need));
      }
      grid.appendChild(b);
    });
    grid.classList.remove('is-swap-l', 'is-swap-r');
    if (dir) {
      void grid.offsetWidth;
      grid.classList.add(dir > 0 ? 'is-swap-r' : 'is-swap-l');
    }
    refreshGrid();
    renderNow();
  }

  function refreshGrid() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (S.cat === 'stickers') {
      $('w-grid').querySelectorAll('.cell').forEach((b) => {
        const c = b.firstChild.getContext('2d');
        c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, 64, 64);
        STICKERS.draw(c, b.dataset.id, 32, 32, 64, STICKERS.got(b.dataset.id));
      });
      return;
    }
    const items = itemsFor(S.cat);
    $('w-grid').querySelectorAll('.cell').forEach((b, i) => {
      const id = b.dataset.id;
      const on = S.look[S.cat] === id;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      drawIcon(b.firstChild, S.cat, id, items[i], dpr);
    });
  }

  function drawIcon(cv, cat, id, item, dpr) {
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 64, 64);
    try {
      if (window.JELLY && window.JELLY.drawItemIcon) {
        window.JELLY.drawItemIcon(ctx, cat, id, S.look, 32, 32, 60);
        return;
      }
    } catch (e) { /* ниже запасной значок */ }
    // запасной значок: цветной кружок или первая буква
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#2B1A3D';
    ctx.fillStyle = (item && item.color) || '#FFE9A8';
    ctx.beginPath();
    ctx.arc(32, 32, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!(item && item.color)) {
      ctx.fillStyle = '#2B1A3D';
      ctx.font = '24px "Dela Gothic One", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String((item && item.name) || id).charAt(0), 32, 34);
    }
  }

  function applyLook(look, opts) {
    S.look = validLook(look);
    S.profile.look = S.look;
    try { window.NET.saveProfile(S.profile); } catch (e) { /* не сохранилось */ }
    send({ t: 'look', look: S.look });
    if (W.jelly) {
      try {
        W.jelly.setLook(S.look);
        if (!opts || !opts.quiet) { W.jelly.squash(0.35); W.jelly.poke(0, -1, 0.35); }
      } catch (e) { W.broken = true; }
    }
    syncLive();
    sfx('cloth');
    vib(10);
    refreshGrid();
    renderNow();
  }

  function setPart(cat, id) {
    if (W.spin) return;
    if (cat === 'stickers') {
      const x = STICKERS.list.find((s) => s.id === id);
      if (x) { toast(STICKERS.got(id) ? x.name + ' — наклейка твоя!' : x.how); sfx('blip'); vib(8); }
      return;
    }
    if (S.look[cat] === id) {
      if (W.jelly) { try { W.jelly.poke(0, -1, 0.4); } catch (e) { /* ничего */ } }
      sfx('wobble');
      return;
    }
    const next = Object.assign({}, S.look);
    next[cat] = id;
    applyLook(next);
  }

  /* «Случайно»: желе крутится вокруг оси и на пол-обороте меняет наряд */
  function startSpin() {
    if (W.spin) return;
    const next = randomLook();
    if (!W.jelly || W.broken || REDUCED) { applyLook(next); return; }
    W.spin = { t: 0, next: next, swapped: false };
    $('w-rand').classList.add('is-busy');
    sfx('whoosh', { vol: 0.7 });
    vib(14);
  }

  function fitPreview() {
    const cv = $('w-canvas');
    const rect = cv.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    W.cv = cv;
    W.ctx = cv.getContext('2d');
    W.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W.w = rect.width;
    W.h = rect.height;
    cv.width = Math.round(W.w * W.dpr);
    cv.height = Math.round(W.h * W.dpr);
    W.r = Math.max(28, Math.min(W.w * 0.24, W.h * 0.24));
    W.cx = W.w / 2;
    W.cy = W.h * 0.6;
    W.jelly = null;
    W.broken = false;
    try {
      if (window.Jelly) W.jelly = new window.Jelly(S.look, { r: W.r });
    } catch (e) { console.error(e); W.broken = true; }
  }

  function drawPlate(ctx, px, py, rx, ry, dash) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#2B1A3D';
    ctx.fillStyle = '#2B1A3D';
    ctx.beginPath();
    ctx.ellipse(px, py + (dash ? 7 : 5), rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (dash) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#B9D7F0';
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.ellipse(px, py, rx * 0.72, ry * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawWardrobe(dt, t) {
    if (!W.ctx || !W.w) return;
    const ctx = W.ctx;
    ctx.setTransform(W.dpr, 0, 0, W.dpr, 0, 0);
    ctx.clearRect(0, 0, W.w, W.h);
    drawPlate(ctx, W.cx, W.cy + W.r * 0.95, W.r * 1.85, W.r * 0.5, true);
    if (W.jelly && !W.broken) {
      try {
        W.jelly.update(dt, { x: W.cx, y: W.cy, vx: 0, vy: 0, grounded: true, facing: 1 });
        if (t > W.nextPoke && !W.spin) {
          const a = Math.random() * Math.PI * 2;
          W.jelly.poke(Math.cos(a), Math.sin(a), 0.16);
          W.nextPoke = t + 2 + Math.random() * 2.5;
        }
        let sx = 1;
        let lift = 0;
        const sp = W.spin;
        if (sp) {
          sp.t += dt;
          const p = Math.min(1, sp.t / 0.75);
          const ease = 1 - Math.pow(1 - p, 2.2);
          sx = Math.cos(ease * Math.PI * 4);
          lift = Math.sin(p * Math.PI) * W.r * 0.45;
          if (!sp.swapped && p > 0.3) { sp.swapped = true; applyLook(sp.next, { quiet: true }); }
          if (Math.abs(sx) < 0.05) sx = sx < 0 ? -0.05 : 0.05;
          if (p >= 1) {
            W.spin = null;
            $('w-rand').classList.remove('is-busy');
            W.jelly.squash(0.6);
            W.jelly.poke(0, -1, 0.5);
            if (typeof W.jelly.celebrate === 'function') W.jelly.celebrate();
            sx = 1; lift = 0;
          }
        }
        ctx.save();
        ctx.translate(W.cx, W.cy - lift);
        ctx.scale(sx, 1);
        ctx.translate(-W.cx, -W.cy);
        W.jelly.draw(ctx, { name: '', alpha: 1, emote: null, ready: false, scale: 1 });
        ctx.restore();
        return;
      } catch (e) { console.error(e); W.broken = true; W.spin = null; }
    }
    // запасной вариант: простой шарик нужного цвета
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#2B1A3D';
    ctx.fillStyle = flavorColor(S.look);
    ctx.beginPath();
    ctx.arc(W.cx, W.cy, W.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  function pokePreview(e) {
    if (!W.cv) return;
    const rect = W.cv.getBoundingClientRect();
    let nx = e.clientX - rect.left - W.cx;
    let ny = e.clientY - rect.top - W.cy;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;
    if (W.jelly) { try { W.jelly.poke(nx, ny, 0.85); } catch (err) { W.broken = true; } }
    sfx('wobble');
    vib(8);
  }

  /* ---------- своё живое желе наверху пульта ---------- */
  const HOP_G = 3200;
  const M = {
    cv: $('me-live'), ctx: null, dpr: 1, w: 0, h: 0, cx: 0, cy: 0, r: 22,
    jelly: null, broken: false, face: 1,
    hop: { y: 0, vy: 0, air: false },
    dash: { x: 0, vx: 0 }
  };
  M.ctx = M.cv.getContext('2d');

  function liveLook() {
    const look = S.skin ? Object.assign({}, S.look, { flavor: S.skin }) : S.look;
    return (S.offline || S.sad) ? Object.assign({}, look, { eyes: 'sleepy', mouth: 'flat' }) : look;
  }
  function syncLive() {
    if (!M.jelly) return;
    try { M.jelly.setLook(liveLook()); } catch (e) { M.broken = true; }
  }

  function fitLive() {
    const rect = M.cv.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cw = Math.round(rect.width * dpr);
    const ch = Math.round(rect.height * dpr);
    if (M.cv.width !== cw || M.cv.height !== ch) { M.cv.width = cw; M.cv.height = ch; }
    M.dpr = dpr;
    M.w = rect.width;
    M.h = rect.height;
    const r = Math.max(15, Math.min(M.w * 0.22, M.h * 0.27));
    M.cx = M.w / 2;
    M.cy = M.h - r - Math.max(9, r * 0.55);
    if (!M.jelly || Math.abs(M.r - r) > 0.5) {
      M.r = r;
      M.jelly = null;
      M.broken = false;
      try {
        if (window.Jelly) {
          M.jelly = new window.Jelly(liveLook(), { r: r });
          if (typeof M.jelly.spawn === 'function') M.jelly.spawn();
        }
      } catch (e) { console.error(e); M.broken = true; }
    }
  }

  function liveJump() {
    if (S.offline) return;
    const h = M.hop;
    if (h.air) return;
    h.air = true;
    h.vy = -Math.sqrt(2 * HOP_G * M.r * 0.62);
    if (M.jelly) { try { M.jelly.squash(0.18); } catch (e) { M.broken = true; } }
  }
  function livePush() {
    if (S.offline) return;
    const dir = Math.abs(IN.x) > 0.3 ? (IN.x > 0 ? 1 : -1) : M.face;
    M.face = dir;
    M.dash.vx = dir * M.r * 17;
    if (M.jelly) { try { M.jelly.poke(dir, 0, 0.65); } catch (e) { M.broken = true; } }
  }
  function liveBuzz() {
    if (M.jelly) { try { M.jelly.poke(Math.random() < 0.5 ? -1 : 1, 0.3, 0.7); } catch (e) { M.broken = true; } }
  }
  function liveCheer() {
    if (!S.offline && M.jelly && typeof M.jelly.celebrate === 'function') { try { M.jelly.celebrate(); } catch (e) { M.broken = true; } return; }
    liveJump();
    if (M.jelly && S.offline) { try { M.jelly.poke(0, -1, 0.3); } catch (e) { M.broken = true; } }
  }

  // прыжок и рывок — простые пружинки вокруг желе
  function stepLive(dt) {
    const r = M.r;
    const h = M.hop;
    let landed = false;
    if (h.air) {
      h.vy += HOP_G * dt;
      h.y += h.vy * dt;
      if (h.y >= 0) { h.y = 0; h.vy = 0; h.air = false; landed = true; }
    }
    const d = M.dash;
    d.vx += (-260 * d.x - 13 * d.vx) * dt;
    d.x += d.vx * dt;
    if (Math.abs(d.x) < 0.01 && Math.abs(d.vx) < 0.5) { d.x = 0; d.vx = 0; }

    const sx = S.offline ? 0 : IN.x;
    if (Math.abs(sx) > 0.3) M.face = sx > 0 ? 1 : -1;

    if (M.jelly && !M.broken) {
      try {
        if (typeof M.jelly.lookAt === 'function') {
          if (!S.offline && (IN.x || IN.y)) M.jelly.lookAt(M.cx + d.x + IN.x * r * 4, M.cy + h.y + IN.y * r * 3 - r * 0.3);
          else M.jelly.lookAt(null);
        }
        M.jelly.update(dt, {
          x: M.cx + d.x, y: M.cy + h.y,
          vx: d.vx + sx * r * 12, vy: h.air ? h.vy * 1.5 : 0,
          grounded: !h.air, facing: M.face
        });
        if (landed) { M.jelly.squash(0.55); M.jelly.poke(0, 1, 0.25); }
      } catch (e) { console.error(e); M.broken = true; }
    }
  }

  let liveAcc = 0;
  function drawLive(dt, t) {
    if (!M.w) return;
    // в игре смотрят на большой экран: 12 кадров/с хватает, в заставке и итогах — 30
    const every = !inGame() ? 0 : (S.pad && S.pad.phase === 'play' && !S.result ? 1 / 12 : 1 / 30);
    liveAcc = Math.min(liveAcc + dt, 0.1);
    if (liveAcc < every - 0.004) return;
    while (liveAcc > 0.0005) { const step = Math.min(liveAcc, 1 / 30); stepLive(step); liveAcc -= step; }
    liveAcc = 0;

    const ctx = M.ctx;
    ctx.setTransform(M.dpr, 0, 0, M.dpr, 0, 0);
    ctx.clearRect(0, 0, M.w, M.h);
    const r = M.r;
    const d = M.dash;
    const h = M.hop;
    drawPlate(ctx, M.cx, M.cy + r * 0.92, r * 1.75, r * 0.4, false);
    if (M.jelly && !M.broken) {
      try {
        M.jelly.draw(ctx, { name: '', alpha: 1, emote: null, ready: false, scale: 1 });
        if (S.offline) drawZ(ctx, t);
        return;
      } catch (e) { console.error(e); M.broken = true; }
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#2B1A3D';
    ctx.fillStyle = flavorColor(S.look);
    ctx.beginPath();
    ctx.arc(M.cx + d.x, M.cy + h.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  function drawZ(ctx, t) {
    ctx.fillStyle = '#2B1A3D';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 2; i++) {
      const p = ((t * 0.5 + i * 0.5) % 1);
      ctx.globalAlpha = Math.sin(p * Math.PI);
      ctx.font = (11 + p * 8) + 'px "Dela Gothic One", sans-serif';
      ctx.fillText('z', M.cx + M.r * (0.7 + p * 0.5), M.cy - M.r * (0.9 + p * 0.7));
    }
    ctx.globalAlpha = 1;
  }

  function pokeLive(e) {
    if (!M.jelly) return;
    const rect = M.cv.getBoundingClientRect();
    let nx = e.clientX - rect.left - M.cx;
    let ny = e.clientY - rect.top - M.cy;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;
    try { M.jelly.poke(nx, ny, 0.8); } catch (err) { M.broken = true; }
    sfx('wobble', { vol: 0.6 });
    vib(8);
  }

  /* ---------- главный цикл рисования (только пока вкладка видна) ---------- */
  let lastTs = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (document.hidden) { lastTs = ts; return; }
    const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
    lastTs = ts;
    if (S.view === 'ward') {
      drawWardrobe(dt, ts / 1000);
    } else if (S.view === 'pad') {
      drawLive(dt, ts / 1000);
      drawStick(dt, ts / 1000);
    }
  }

  /* ---------- пульт: интерфейс ---------- */
  const LAYOUTS = { move: 1, run: 1, stick: 1, tap: 1, mash: 1, none: 1, vote: 1 };
  const PHASES = { intro: 1, play: 1, results: 1, final: 1, vote: 1 };

  function inGame() { return S.screen === 'game' || !!S.pad; }

  function applyPad(msg) {
    const phase = msg.phase || 'play';
    if (phase === 'off' || !PHASES[phase]) {
      S.pad = null;
      if (S.screen === 'game') S.screen = 'lobby';
      setResult(null);
      renderPad();
      return;
    }
    const prev = S.pad;
    if ((phase === 'intro' || phase === 'vote') && (!prev || prev.phase !== phase)) { S.photoNew = false; hidePhoto(); }   // пошла новая партия
    S.pad = {
      layout: LAYOUTS[msg.layout] ? msg.layout : 'move',
      a: String(msg.a || '').slice(0, 14),
      b: String(msg.b || '').slice(0, 14),
      title: String(msg.title || '').slice(0, 40),
      goal: String(msg.goal || '').slice(0, 140),
      phase: phase,
      options: Array.isArray(msg.options) ? msg.options.slice(0, 4).map((o) => ({
        name: String((o && o.name) || '').slice(0, 40), map: String((o && o.map) || '').slice(0, 30), d3: !!(o && o.d3),
      })) : null
    };
    if (phase !== 'vote' || !prev || prev.phase !== 'vote') S.myVote = -1;
    if (!prev || prev.phase !== phase) setResult(null); // результат приходит после pad своей фазы
    renderPad();
    // в гардеробе кнопок нет: когда начинается раунд или голосование, возвращаем на пульт
    if (S.view === 'ward' && S.pad.layout !== 'none' && (!prev || prev.phase !== phase) && (phase === 'intro' || phase === 'vote')) showView('pad');
  }

  function plural(n, one, few, many) {
    const m = Math.abs(n) % 100;
    const d = m % 10;
    if (m > 10 && m < 20) return many;
    if (d === 1) return one;
    if (d >= 2 && d <= 4) return few;
    return many;
  }

  function applyResult(msg) {
    const place = Math.max(1, Math.round(Number(msg.place) || 1));
    const of = Math.max(1, Math.round(Number(msg.of) || 1));
    const total = Math.round(Number(msg.total) || 0);
    const points = Math.round(Number(msg.points) || 0);
    const fin = !!msg.final;
    const win = place === 1 && of > 1;
    const sad = of > 2 && place > Math.ceil(of / 2);
    const r = { place: place, of: of, total: total, points: points, final: fin, mood: win ? 'win' : (sad ? 'sad' : 'ok') };
    const last = of > 1 && place === of;
    r.last = last;
    r.quip = win ? (fin ? 'Желе-чемпион! Корона твоя' : 'Желе-чемпион!')
      : (last ? pick(['Зато самое мягкое желе!', 'Желе тоже падает — и дрожит красиво', 'Следующий раунд — твой, честно'])
        : (sad ? pick(['Ничего, желе упругое — отпрыгнет!', 'Почти! Ещё чуть-чуть']) : 'Крепкое желе!'));
    if (fin) {
      r.big = win ? 'Победа твоя!' : place + ' место в вечеринке';
      r.pts = '';
      r.sub = 'Всего ' + total + ' ' + plural(total, 'очко', 'очка', 'очков');
    } else {
      r.big = place + ' место';
      r.pts = points > 0 ? '+' + points + ' ' + plural(points, 'очко', 'очка', 'очков') : 'без очков';
      r.sub = 'Всего: ' + total;
    }
    // турнир присылает свои слова
    for (const k of ['big', 'pts', 'sub']) if (typeof msg[k] === 'string') { r[k] = msg[k].slice(0, 60); r.own = true; }
    setResult(r);
    renderPad();
    if (window.STICKERS) newStickers(msg);
    if (!win) vib(25);
    celebrate(r);
    sfx(win ? 'fanfare' : (sad ? 'wobble' : 'blip'), { vol: 0.5 });
    if (win || r.mood === 'ok') liveCheer(); else liveBuzz();
  }

  /* ---------- фото вечеринки (js/photo.js) ---------- */
  let snapUrl = '', snapBlob = null, snapFor = '';
  function takePhoto(msg) {
    const d = window.PHOTO && PHOTO.clean(msg);
    if (!d) return;
    S.photo = d; S.photoNew = true; snapFor = '';
    PHOTO.keep(d);
    renderPad();
  }
  function makePhoto() {
    const key = S.photo.at + LANG.lang;
    if (snapFor === key) return;
    snapFor = key; snapBlob = null;
    $('snap-save').disabled = true;
    const fonts = document.fonts ? Promise.all(['40px "Dela Gothic One"', '40px Pangolin'].map((f) => document.fonts.load(f, 'Жә1'))).catch(() => {}) : Promise.resolve();
    fonts.then(() => {
      if (snapFor !== key) return;
      const cv = document.createElement('canvas');
      PHOTO.draw(cv, S.photo);
      cv.toBlob((b) => {
        if (!b || snapFor !== key) return;
        snapBlob = b;
        if (snapUrl) URL.revokeObjectURL(snapUrl);
        $('snap-img').src = snapUrl = URL.createObjectURL(b);
        $('snap-save').disabled = false;
      }, 'image/jpeg', 0.92);
    });
  }
  function showPhoto() {
    if (!S.photo) return;
    releaseInput();
    $('snap').hidden = false;
    makePhoto();
    sfx('select');
  }
  function hidePhoto() { $('snap').hidden = true; }
  // на телефоне — окно «Поделиться» (там же «Сохранить в галерею»), где его нет — обычная загрузка файла
  function savePhoto() {
    if (!snapBlob) return;
    const name = 'zheleyki-' + new Date(S.photo.at).toISOString().slice(0, 10) + '.jpg';
    const load = () => { const a = document.createElement('a'); a.href = snapUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
    let file = null;
    try { file = new File([snapBlob], name, { type: 'image/jpeg' }); } catch (e) { /* старый браузер */ }
    if (file && 'ontouchstart' in window && navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch((e) => { if (e && e.name !== 'AbortError') load(); });
    else load();
  }

  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  /* ---------- новая наклейка: шлёпается сверху экрана, по одной ---------- */
  const popQ = [];
  let popOn = false;
  function newStickers(msg) {
    const list = STICKERS.add(msg);
    if (!list.length) return;
    list.forEach((x) => popQ.push({ title: x.name, sub: 'Новая наклейка', paint: (c) => STICKERS.draw(c, x.id, 44, 44, 86, true) }));
    $('b-ward').classList.add('has-new');
    if (S.cat === 'stickers') S.wardBuilt = false;   // альбом перерисуется при открытии
    if (!popOn) { popOn = true; setTimeout(popNext, 1300); }
  }
  function popNext() {
    const x = popQ.shift(), box = $('stk');
    if (!x) { popOn = false; box.hidden = true; return; }
    const cv = $('stk-cv'), dpr = Math.min(window.devicePixelRatio || 1, 3), c = cv.getContext('2d');
    cv.width = cv.height = Math.round(88 * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    try { x.paint(c); } catch (e) { /* останется подпись */ }
    $('stk-sub').textContent = x.sub; $('stk-name').textContent = x.title;
    box.hidden = false; box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in');
    sfx('pop'); vib(30);
    setTimeout(popNext, 2300);
  }

  /* числа «докручиваются», конфетти и вспышка для победителя */
  let countRaf = 0;
  function countTo(node, from, to, fmt) {
    cancelAnimationFrame(countRaf);
    if (REDUCED || from === to) { node.textContent = fmt(to); return; }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 800);
      const e = 1 - Math.pow(1 - k, 3);
      node.textContent = fmt(Math.round(from + (to - from) * e));
      if (k < 1) countRaf = requestAnimationFrame(step);
    };
    countRaf = requestAnimationFrame(step);
  }
  let confettiTimer = 0;
  function burstConfetti(n) {
    const box = $('confetti');
    if (!box || REDUCED) return;
    const cols = ['#FF4F79', '#FFB627', '#8EDB4F', '#5BC0EB', '#9B5DE5', '#FF7F32', '#2EC4B6'];
    box.textContent = '';
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i');
      const a = Math.random() * Math.PI * 2;
      const d = 90 + Math.random() * 170;
      c.style.setProperty('--x', Math.round(Math.cos(a) * d) + 'px');
      c.style.setProperty('--y', Math.round(Math.sin(a) * d * 0.9 - 40) + 'px');
      c.style.setProperty('--fall', Math.round(120 + Math.random() * 160) + 'px');
      c.style.setProperty('--r', Math.round(Math.random() * 720 - 360) + 'deg');
      c.style.setProperty('--c', cols[i % cols.length]);
      c.style.setProperty('--w', (6 + Math.random() * 8).toFixed(0) + 'px');
      c.style.animationDelay = (Math.random() * 0.12).toFixed(2) + 's';
      if (i % 3 === 0) c.className = 'dot';
      box.appendChild(c);
    }
    clearTimeout(confettiTimer);
    confettiTimer = setTimeout(() => { box.textContent = ''; }, 2600);
  }
  function celebrate(r) {
    const rs = $('result');
    if (!r.own) countTo($('r-total'), Math.max(0, r.total - (r.final ? 0 : r.points)), r.total, (v) => (r.final ? 'Всего ' + v + ' ' + plural(v, 'очко', 'очка', 'очков') : 'Всего: ' + v));
    if (r.mood === 'win') {
      burstConfetti(r.final ? 44 : 30);
      rs.classList.remove('is-flash');
      void rs.offsetWidth;
      rs.classList.add('is-flash');
      vib(r.final ? [60, 50, 60, 50, 140] : [40, 40, 80]);
    }
  }

  let cheerTimer = 0;
  function setResult(r) {
    S.result = r;
    const sad = !!(r && r.mood === 'sad');
    clearInterval(cheerTimer);
    cheerTimer = 0;
    if (r && r.mood === 'win') cheerTimer = setInterval(() => { if (S.result) liveCheer(); else { clearInterval(cheerTimer); cheerTimer = 0; } }, 1800);
    if (sad !== S.sad) { S.sad = sad; syncLive(); }
  }

  function renderPad() {
    $('me-name').textContent = S.profile.name || '';
    $('me-room').textContent = S.code ? 'Код ' + S.code : '';
    const rb = $('b-ready');
    rb.classList.toggle('is-on', S.ready);
    rb.setAttribute('aria-pressed', S.ready ? 'true' : 'false');
    const game = inGame();
    $('b-photo').hidden = !S.photo;
    renderGame(game);
    renderPause();
  }

  /* схема пульта под текущую мини-игру */
  function renderGame(game) {
    const v = $('v-pad');
    const p = S.pad || { layout: 'move', a: '', b: '', title: '', goal: '', phase: '' };
    const layout = game ? p.layout : 'move';
    const res = game ? S.result : null;
    v.dataset.mode = game ? 'game' : 'lobby';
    v.dataset.layout = layout;
    v.dataset.phase = game ? p.phase : '';
    v.classList.toggle('has-result', !!res);

    const rdy = game && layout === 'stick' && p.phase === 'intro';   // в этой игре кнопок нет, но «готов» нажать надо
    $('b-jump').textContent = rdy ? 'Готов' : (game && p.a) || 'Прыжок';
    $('b-push').textContent = (game && p.b) || 'Толчок';
    // длинные слова мельче, чтобы не вылезали за кнопку (css: --n)
    for (const id of ['b-jump', 'b-push']) $(id).style.setProperty('--n', Math.max(6, ...LANG.t($(id).textContent).split(/[\s/]+/).map((w) => w.length)));
    // буква на кнопке: правила говорят «А» и «Б»
    for (const [id, k] of [['b-jump', 'А'], ['b-push', 'Б']]) $(id).dataset.key = game && $(id).textContent.trim().length > 1 ? k : '';

    const gi = $('ginfo');
    gi.hidden = !(game && S.pad && !res && (p.title || p.goal));
    gi.dataset.phase = p.phase;
    $('g-title').textContent = p.title;
    $('g-goal').textContent = p.goal;
    $('g-goal').hidden = !p.goal;
    renderKeys(game && S.pad && !res && p.phase === 'intro' ? p : null);
    $('g-ready').hidden = !(game && S.pad && !res && p.phase === 'intro' && layout !== 'none');
    renderVote(game && !res && layout === 'vote' ? p : null);
    // «смена фазы» — карточка снова пружинит
    const phaseKey = game ? p.phase + '|' + p.title : '';
    if (phaseKey !== S.phaseKey) {
      S.phaseKey = phaseKey;
      gi.classList.remove('is-pop');
      void gi.offsetWidth;
      if (phaseKey) gi.classList.add('is-pop');
    }

    const none = game && !res && layout === 'none';
    $('watch').hidden = !none;
    $('watch-sub').textContent = (S.pad && p.phase === 'results') ? 'Считаем очки…' : (p.phase === 'final' ? 'Подводим итоги…' : 'Тут жать ничего не нужно');
    $('mash-hint').hidden = !(game && !res && layout === 'mash');
    $('mash-hint').textContent = p.hint || 'Жми по очереди!';

    const rs = $('result');
    rs.hidden = !res;
    if (res) {
      rs.dataset.mood = res.mood;
      $('r-big').textContent = res.big;
      $('r-pts').textContent = res.pts;
      $('r-pts').hidden = !res.pts;
      $('r-total').textContent = res.sub;
      $('r-quip').textContent = res.quip || '';
      $('r-photo').hidden = !(res.final && S.photo && S.photoNew);
      $('r-medal').textContent = res.place;
      $('r-medal').dataset.place = res.place > 3 ? 'n' : res.place;
      // анимация появления заново
      const card = $('r-card');
      if (S.layoutKey.indexOf('res:') !== 0 || S.layoutKey !== 'res:' + res.big + res.sub) {
        card.style.animation = 'none';
        void card.offsetWidth;
        card.style.animation = '';
      }
    }

    const key = res ? 'res:' + res.big + res.sub : (game ? layout + '|' + p.phase + '|' + p.title : 'lobby');
    if (key !== S.layoutKey) {
      const prevLayoutOnly = S.layoutKey.split('|')[0];
      const was = S.layoutKey;
      S.layoutKey = key;
      if (was !== '' && (layout !== prevLayoutOnly || game)) {
        // заставка → игра на той же схеме: палец уже на джойстике, не отбираем
        const keep = game && !res && layout === prevLayoutOnly && was.split('|')[2] === p.title;
        if (S.view === 'pad') { if (!keep) releaseInput(); if (!keep || !touching()) switchAnim(); }
      }
    }
  }

  /* голосование: большие карточки игр, тап — голос */
  function renderVote(p) {
    const box = $('vote');
    box.hidden = !p;
    if (!p) { box.textContent = ''; box.dataset.key = ''; return; }
    const key = (p.options || []).map((o) => o.name + o.map).join('|');
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.textContent = '';
      (p.options || []).forEach((o, i) => {
        const b = el('button', 'vote-card');
        b.type = 'button';
        b.style.setProperty('--i', i);
        b.appendChild(el('b', '', o.name));
        if (o.map) b.appendChild(el('span', '', 'Карта: ' + o.map));
        if (o.d3) b.appendChild(el('i', 'd3', '3D'));
        b.addEventListener('click', () => {
          S.myVote = i;
          send({ t: 'vote', i: i });
          try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) {}
          renderVote(S.pad);
        });
        box.appendChild(b);
      });
    }
    [...box.children].forEach((b, i) => {
      b.classList.toggle('is-on', S.myVote === i);
      b.setAttribute('aria-pressed', S.myVote === i ? 'true' : 'false');
    });
  }

  /* подсказка управления на заставке: какая кнопка что делает */
  function renderKeys(p) {
    const box = $('g-keys');
    const key = p ? p.layout + '|' + p.a + '|' + p.b : '';
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.textContent = '';
    box.hidden = !p;
    if (!p) return;
    const chip = (cls, label, text) => {
      const s = el('span', 'k ' + cls);
      s.appendChild(el('b', '', label));
      s.appendChild(document.createTextNode(text));
      return s;
    };
    const L = p.layout;
    if (L === 'move' || L === 'run' || L === 'stick') box.appendChild(chip('k-stick', '◉', 'Води'));
    if (L === 'move' || L === 'run' || L === 'tap' || L === 'mash') box.appendChild(chip('k-a', 'A', p.a || 'Прыжок'));
    if (L === 'move' || L === 'mash') box.appendChild(chip('k-b', 'Б', p.b || 'Толчок'));
    if (L === 'none') box.appendChild(chip('k-watch', '👀', 'Просто смотри'));
    if (L === 'mash') box.classList.add('alt'); else box.classList.remove('alt');
  }

  let switchTimer = 0;
  function switchAnim() {
    if (REDUCED) return;
    const pl = $('play');
    pl.classList.remove('is-switch');
    void pl.offsetWidth;
    pl.classList.add('is-switch');
    clearTimeout(switchTimer);
    switchTimer = setTimeout(() => pl.classList.remove('is-switch'), 700);
    vib(18);
    sfx('blip', { vol: 0.5 });
  }

  function touching() { return ST.pid !== null || !!(held.jump && held.jump.down()) || !!(held.push && held.push.down()); }

  function toggleReady() {
    S.ready = !S.ready;
    send({ t: 'ready', v: S.ready });
    vib(S.ready ? 20 : 10);
    if (S.ready) liveCheer();
    renderPad();
  }

  /* ---------- эмоции ---------- */
  let emoteAt = 0;
  function buildEmotes() {
    const box = $('emotes');
    EMOTES.forEach((e) => {
      const b = el('button', 'bubble', e.text);
      b.type = 'button';
      b.dataset.id = e.id;
      box.appendChild(b);
    });
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('.bubble');
      if (!b) return;
      const now = performance.now();
      if (now - emoteAt > 700) {
        emoteAt = now;
        send({ t: 'emote', id: b.dataset.id });
        vib(12);
        liveCheer();
      }
      closeEmotes();
    });
  }
  function toggleEmotes() {
    const box = $('emotes');
    const open = box.hidden;
    box.hidden = !open;
    $('b-emote').setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function closeEmotes() {
    $('emotes').hidden = true;
    $('b-emote').setAttribute('aria-expanded', 'false');
  }

  /* ---------- ввод: джойстик-капля ---------- */
  // fresh — первое отклонение после касания уходит сразу, без очереди
  const IN = { x: 0, y: 0, sx: 0, sy: 0, last: 0, timer: 0, fresh: true };
  const SEND_EVERY = 20; // не чаще 50 раз в секунду (SPEC)
  // ox/oy — где палец лёг (центр «шайбы»), fx/fy — смещение пальца от центра, ограниченное ходом
  // cx/cy — тот же центр в координатах окна, чтобы не читать размеры на каждое движение
  const ST = { pid: null, ox: 0, oy: 0, cx: 0, cy: 0, fx: 0, fy: 0, bd: 140, ks: 60, travel: 48, moved: false };
  // SV — то, что рисуется: ox/oy — где стоит основание, kx/ky — смещение капли, v — скорость пружины
  const SV = { w: 0, h: 0, dpr: 1, hx: 0, hy: 0, ox: 0, oy: 0, kx: 0, ky: 0, vx: 0, vy: 0, ba: 0, ready: false };
  const stick = $('stick');
  const scv = $('stick-cv');
  const sctx = scv.getContext('2d');

  function r2(v) { return Math.round(v * 100) / 100; }

  function flushStick(force) {
    const x = r2(IN.x);
    const y = r2(IN.y);
    // то же самое подряд не шлём (и отменяем отложенную отправку: слать уже нечего)
    if (x === IN.sx && y === IN.sy) { clearTimeout(IN.timer); IN.timer = 0; return; }
    const now = performance.now();
    if (!force && !IN.fresh && now - IN.last < SEND_EVERY) {
      if (!IN.timer) IN.timer = setTimeout(() => { IN.timer = 0; flushStick(true); }, SEND_EVERY - (now - IN.last));
      return;
    }
    clearTimeout(IN.timer);
    IN.timer = 0;
    IN.sx = x; IN.sy = y; IN.last = now;
    if (x || y) IN.fresh = false;
    send({ t: 'in', x: x, y: y });
  }
  function setStick(x, y) { IN.x = x; IN.y = y; flushStick(false); }
  function releaseStickSend() {
    clearTimeout(IN.timer);
    IN.timer = 0;
    IN.x = 0; IN.y = 0; IN.sx = 0; IN.sy = 0;
    IN.fresh = true;
    IN.last = performance.now();
    send({ t: 'in', x: 0, y: 0 });
  }
  // после переподключения экран мог запомнить старое направление или нажатую кнопку
  function resendInput() {
    IN.sx = r2(IN.x); IN.sy = r2(IN.y);
    send({ t: 'in', x: IN.sx, y: IN.sy });
    ['jump', 'push'].forEach((b) => send({ t: 'btn', b: b, d: !!(held[b] && held[b].down()) }));
  }

  function layoutStick() {
    const r = stick.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const plate = Math.round(Math.max(110, Math.min(r.width * 0.86, r.height * 0.92, 210)));
    stick.style.setProperty('--plate', plate + 'px');
    ST.bd = Math.round(clamp(plate * 0.86, 104, 176));
    ST.ks = Math.round(clamp(ST.bd * 0.42, 46, 70));
    ST.travel = ST.bd / 2 - ST.ks * 0.3;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cw = Math.round(r.width * dpr);
    const ch = Math.round(r.height * dpr);
    if (scv.width !== cw || scv.height !== ch) { scv.width = cw; scv.height = ch; }
    const first = !SV.ready;
    SV.dpr = dpr; SV.w = r.width; SV.h = r.height;
    SV.hx = r.width / 2; SV.hy = r.height / 2;
    ST.rl = r.left; ST.rt = r.top;
    if (first || ST.pid === null) { SV.ox = SV.hx; SV.oy = SV.hy; }
    else { SV.ox = ST.ox = ST.cx - r.left; SV.oy = ST.oy = ST.cy - r.top; }   // поле сдвинулось, а палец на месте
    SV.ready = true;
  }

  function moveStick(e) {
    let dx = e.clientX - ST.cx;
    let dy = e.clientY - ST.cy;
    let len = Math.hypot(dx, dy);
    // палец ушёл далеко — тарелка едет за ним: развернуться можно сразу, не возвращаясь к середине
    const over = len - ST.travel * 1.2;
    if (over > 0) {
      const half = ST.bd / 2;
      const ox = clamp(ST.ox + dx / len * over, Math.min(half, SV.w / 2), Math.max(half, SV.w - half));
      const oy = clamp(ST.oy + dy / len * over, Math.min(half, SV.h / 2), Math.max(half, SV.h - half));
      SV.kx -= ox - ST.ox; SV.ky -= oy - ST.oy;
      SV.ox = ST.ox = ox; SV.oy = ST.oy = oy;
      ST.cx = ST.rl + ox; ST.cy = ST.rt + oy;
      dx = e.clientX - ST.cx; dy = e.clientY - ST.cy; len = Math.hypot(dx, dy);
    }
    if (len > ST.travel) { dx = dx / len * ST.travel; dy = dy / len * ST.travel; }
    ST.fx = dx; ST.fy = dy;
    const m = Math.min(1, len / ST.travel);
    // гистерезис: дрожащий на краю мёртвой зоны палец не мигает «стоп / иду»
    const DEAD = ST.moved ? 0.07 : 0.1;
    ST.moved = m >= DEAD;
    if (m < DEAD) { setStick(0, 0); return; }
    const mag = clamp((m - 0.07) / 0.81, 0, 1);   // полный ход чуть раньше края: не нужно тянуть палец до упора
    const k = len ? mag / m : 0;
    setStick(clamp(dx / ST.travel * k, -1, 1), clamp(dy / ST.travel * k, -1, 1));
  }

  function endStick() {
    if (ST.pid === null) return;
    ST.pid = null;
    ST.fx = 0; ST.fy = 0;
    stick.classList.remove('is-active');
    releaseStickSend();
  }

  function bindStick() {
    stick.addEventListener('pointerdown', (e) => {
      if (skipPointer(e) || ST.pid !== null) return;
      e.preventDefault();
      startStick(e.pointerId, e);
    });
    // pointerrawupdate (Chrome/Android) приходит сразу, pointermove ждёт следующего кадра
    stick.addEventListener('onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove', (e) => { if (e.pointerId === ST.pid) moveStick(e); });
    const up = (e) => { if (e.pointerId === ST.pid) endStick(); };
    stick.addEventListener('pointerup', up);
    stick.addEventListener('pointercancel', up);
    stick.addEventListener('lostpointercapture', up);
  }

  // e — событие или касание: нужны только clientX/clientY
  function startStick(id, e) {
    ST.pid = id;
    try { if (typeof id === 'number') stick.setPointerCapture(id); } catch (err) { /* не критично */ }
    const r = stick.getBoundingClientRect();
    const half = ST.bd / 2;
    ST.ox = Math.min(Math.max(e.clientX - r.left, half), Math.max(half, r.width - half));
    ST.oy = Math.min(Math.max(e.clientY - r.top, half), Math.max(half, r.height - half));
    // капля остаётся где была и тянется к пальцу
    SV.kx += SV.ox - ST.ox;
    SV.ky += SV.oy - ST.oy;
    SV.ox = ST.ox; SV.oy = ST.oy;
    ST.rl = r.left; ST.rt = r.top;
    ST.cx = r.left + ST.ox; ST.cy = r.top + ST.oy;
    ST.moved = false;
    IN.fresh = true;
    stick.classList.add('is-active');
    if (!stick.classList.contains('hint-off')) {
      stick.classList.add('hint-off');
      lsSet(HINT_KEY, '1');
    }
    moveStick(e);
  }

  /* Всё поле пульта рабочее: касание достаётся тому, что ближе, — джойстику или кнопке. Мимо попасть нельзя. */
  function zoneAt(x, y) {
    if (noControls() || S.pause || S.result) return '';
    const r = stick.getBoundingClientRect();
    const d = { stick: r.width ? Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) : 1e9, jump: held.jump.dist(x, y), push: held.push.dist(x, y) };
    const z = Object.keys(d).sort((a, b) => d[a] - d[b])[0];
    return d[z] < 1e9 ? z : '';
  }

  /* ---------- касания на айфоне ---------- */
  function bindTouch() {
    const own = new Map();   // палец → что он держит
    let lockAt = -1e9;
    const id = (t) => 't' + t.identifier;
    function begin(t, z) {
      for (const [k, v] of own) if (v === z) own.delete(k);   // новый палец важнее старого
      own.set(id(t), z);
      if (z === 'stick') startStick(id(t), t);
      else { if (held[z].down()) held[z].release(); held[z].take(id(t)); }
    }
    function finish(k) {
      const z = own.get(k);
      if (!z) return;
      own.delete(k);
      if (z === 'stick') { if (ST.pid === k) endStick(); } else held[z].release(k);
    }
    $('play').addEventListener('touchstart', (e) => {
      let mine = false;
      for (const t of e.changedTouches) {
        const el0 = t.target;
        if (el0.closest('#emotes, #vote, #result, #pausebox, #watch, #padfoot')) continue;   // там обычные кнопки
        const z = zoneAt(t.clientX, t.clientY);
        if (!z) continue;
        mine = true;
        begin(t, z);
      }
      if (mine && e.cancelable) e.preventDefault();   // без лупы, выделения, двойного тапа и свайпа «назад»
      if (!wake && performance.now() - lockAt > 10000) { lockAt = performance.now(); lockOn(); }
    }, { passive: false });
    $('v-pad').addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        const z = own.get(id(t));
        if (z === 'stick') moveStick(t);
        else if (z && $('v-pad').dataset.layout !== 'mash') {
          const o = z === 'jump' ? 'push' : 'jump';
          if (!held[o].down() && held[o].over(t.clientX, t.clientY)) { finish(id(t)); begin(t, o); }
        }
      }
    }, { passive: true });
    const end = (e) => {
      for (const t of e.changedTouches) finish(id(t));
      const live = new Set([...e.touches].map(id));   // событие про какой-то палец потерялось — не держим за него
      for (const k of [...own.keys()]) if (!live.has(k)) finish(k);
    };
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', end, { passive: true });
    // свайп от края экрана в Safari листает назад и выкидывает из игры
    $('v-pad').addEventListener('touchstart', (e) => {
      const x = e.changedTouches[0].clientX;
      if ((x < 24 || x > window.innerWidth - 24) && e.cancelable && !e.target.closest('button')) e.preventDefault();
    }, { passive: false });
  }

  function ell(ctx, x, y, rx, ry, ang) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(1, rx), Math.max(1, ry), ang, 0, Math.PI * 2);
  }

  // пружинка капли + рисование: основание (тарелочка под пальцем) и капля с «шеей»
  let stickAcc = 0;
  function drawStick(dt, t) {
    if (!SV.ready || !SV.w) return;
    const v = $('v-pad').dataset;
    if (S.result || S.pause || v.layout === 'tap' || v.layout === 'mash' || v.layout === 'none' || v.layout === 'vote') return;
    const act = ST.pid !== null;
    // палец не на джойстике и капля успокоилась — «дыхания» на 20 кадрах/с достаточно
    stickAcc += dt;
    if (!act && !IN.x && !IN.y && SV.ba < 0.03 && Math.abs(SV.kx) + Math.abs(SV.ky) < 2 && stickAcc < 0.046) return;
    dt = Math.min(stickAcc, 0.05);
    stickAcc = 0;
    let tx = 0;
    let ty = 0;
    if (act) { tx = ST.fx; ty = ST.fy; }
    else if (IN.x || IN.y) { tx = IN.x * ST.travel; ty = IN.y * ST.travel; } // клавиатура

    if (!act) {
      const k = Math.min(1, dt * 12);
      const nx = SV.ox + (SV.hx - SV.ox) * k;
      const ny = SV.oy + (SV.hy - SV.oy) * k;
      // капля едет домой вместе с основанием
      SV.kx += SV.ox - nx;
      SV.ky += SV.oy - ny;
      SV.ox = nx; SV.oy = ny;
    }
    const K = act ? 650 : 330;
    const C = act ? 34 : 10;
    const n = 2;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      SV.vx += (-K * (SV.kx - tx) - C * SV.vx) * h;
      SV.vy += (-K * (SV.ky - ty) - C * SV.vy) * h;
      SV.kx += SV.vx * h;
      SV.ky += SV.vy * h;
    }
    let dd = Math.hypot(SV.kx, SV.ky);
    const lim = Math.max(ST.travel * 1.3, 60);
    if (dd > lim && act) { SV.kx *= lim / dd; SV.ky *= lim / dd; dd = lim; }
    SV.ba += ((act ? 1 : 0) - SV.ba) * Math.min(1, dt * 14);

    const ctx = sctx;
    ctx.setTransform(SV.dpr, 0, 0, SV.dpr, 0, 0);
    ctx.clearRect(0, 0, SV.w, SV.h);
    const PLUM = '#2B1A3D';

    // основание под пальцем
    if (SV.ba > 0.03) {
      const R = ST.bd / 2;
      ctx.globalAlpha = SV.ba;
      ctx.fillStyle = PLUM;
      ell(ctx, SV.ox, SV.oy + 6, R, R, 0); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = PLUM;
      ctx.lineWidth = 3;
      ell(ctx, SV.ox, SV.oy, R, R, 0); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#B9D7F0';
      ctx.setLineDash([8, 7]);
      ell(ctx, SV.ox, SV.oy, R * 0.8, R * 0.8, 0); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // капля
    const rk = ST.ks / 2;
    const m = Math.min(1, dd / ST.travel);
    const breath = (!act && dd < 2) ? 1 + 0.035 * Math.sin(t * 2.4) : 1;
    const R = rk * breath * (1 - 0.05 * m);
    const rx = R * (1 + 0.14 * m);
    const ry = R * (1 - 0.1 * m);
    const neck = R * 0.5 * (1 - 0.3 * m);
    const anchor = R * 0.6;
    const ang = Math.atan2(SV.ky, SV.kx);
    const px = SV.ox;
    const py = SV.oy;
    const kx = px + SV.kx;
    const ky = py + SV.ky;

    function shapes(pad, color, dy) {
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      if (dd > 3) {
        ctx.lineWidth = neck * 2 + pad * 2;
        ctx.beginPath();
        ctx.moveTo(px, py + dy);
        ctx.lineTo(kx, ky + dy);
        ctx.stroke();
      }
      ell(ctx, px, py + dy, anchor + pad, anchor + pad, 0); ctx.fill();
      ell(ctx, kx, ky + dy, rx + pad, ry + pad, ang); ctx.fill();
    }
    shapes(3, PLUM, 5);         // жёсткая тень
    shapes(3, PLUM, 0);         // обводка
    shapes(0, flavorColor(S.look), 0); // заливка
    ctx.fillStyle = '#FFFFFF';
    ell(ctx, kx - R * 0.3, ky - R * 0.38, R * 0.3, R * 0.17, -0.45); ctx.fill();
  }

  /* ---------- ввод: кнопки ---------- */
  const held = {};
  function bindBtn(btn, name, onDown, buzz) {
    let pid = null;
    function press(id) {
      if (pid !== null) return;
      pid = id;
      btn.classList.remove('is-spring');
      btn.classList.add('is-pressed');
      send({ t: 'btn', b: name, d: true });
      vib(buzz);
      try { onDown(); } catch (e) { /* реакция желе не важна для управления */ }
    }
    function release(id) {
      if (pid === null || (id !== undefined && id !== pid)) return;
      pid = null;
      btn.classList.remove('is-pressed');
      if (!REDUCED) {
        btn.classList.remove('is-spring');
        void btn.offsetWidth;
        btn.classList.add('is-spring');
      }
      send({ t: 'btn', b: name, d: false });
    }
    btn.addEventListener('animationend', () => btn.classList.remove('is-spring'));
    btn.addEventListener('pointerdown', (e) => {
      if (skipPointer(e)) return;
      e.preventDefault();
      if (pid !== null) return;
      take(e.pointerId);
    });
    // палец перекатился на соседнюю кнопку — нажимается она (кроме игр «жми по очереди»)
    btn.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid || $('v-pad').dataset.layout === 'mash') return;
      const other = held[name === 'jump' ? 'push' : 'jump'];
      if (!other || other.down() || !other.over(e.clientX, e.clientY)) return;
      release(e.pointerId);
      other.take(e.pointerId);
    });
    btn.addEventListener('pointerup', (e) => release(e.pointerId));
    btn.addEventListener('pointercancel', (e) => release(e.pointerId));
    btn.addEventListener('lostpointercapture', (e) => release(e.pointerId));
    function take(id) {
      if (pid !== null) return;
      try { if (typeof id === 'number') btn.setPointerCapture(id); } catch (err) { /* не критично */ }
      press(id);
    }
    const box = () => btn.getBoundingClientRect();
    held[name] = {
      press: () => press('key'), release: () => release(), down: () => pid !== null, take: take,
      over: (x, y) => { const r = box(); return r.width > 0 && x > r.left && x < r.right && y > r.top && y < r.bottom; },
      dist: (x, y) => { const r = box(); return r.width ? Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) : 1e9; }
    };
  }

  function releaseInput() {
    endStick();
    if (held.jump) held.jump.release();
    if (held.push) held.push.release();
    KEYS.clear();
  }

  /* ---------- клавиатура (для проверки на компьютере) ---------- */
  const KEYS = new Set();
  const KEY_DIR = {
    ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd'
  };
  const KEY_BTN = { Space: 'jump', KeyJ: 'jump', KeyZ: 'jump', ShiftLeft: 'push', ShiftRight: 'push', KeyK: 'push', KeyX: 'push' };
  function keysToStick() {
    if (ST.pid !== null) return;
    let x = 0; let y = 0;
    if (KEYS.has('l')) x -= 1;
    if (KEYS.has('r')) x += 1;
    if (KEYS.has('u')) y -= 1;
    if (KEYS.has('d')) y += 1;
    const len = Math.hypot(x, y) || 1;
    if (!x && !y) { releaseStickSend(); return; }
    setStick(x / len, y / len);
  }
  function keyActive(e) {
    if (S.view !== 'pad') return false;
    const t = e.target;
    return !(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'));
  }
  function noControls() { return inGame() && (S.result || (S.pad && S.pad.layout === 'none')); }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeEmotes(); return; }
    if (!keyActive(e) || e.repeat || noControls()) return;
    const d = KEY_DIR[e.code];
    const b = KEY_BTN[e.code];
    if (d) { e.preventDefault(); KEYS.add(d); keysToStick(); }
    else if (b && held[b]) { e.preventDefault(); held[b].press(); }
  });
  document.addEventListener('keyup', (e) => {
    const d = KEY_DIR[e.code];
    const b = KEY_BTN[e.code];
    if (d) { KEYS.delete(d); if (S.view === 'pad') keysToStick(); }
    else if (b && held[b]) { held[b].release(); }
  });

  /* ---------- запуск ---------- */
  function init() {
    if (!window.NET) {
      S.profile = { name: '' };
      S.look = {};
    } else {
      S.profile = window.NET.loadProfile() || {};
      S.look = validLook(S.profile.look || defaultLook());
    }
    if (lsGet(HINT_KEY)) stick.classList.add('hint-off');

    // первое касание — разбудить звук
    const unlock = (e) => {
      try { if (window.SFX) window.SFX.unlock(); } catch (e) { /* без звука */ }
      if (e.type === 'pointerdown') return;   // Safari разрешает звук только когда палец отпущен
      ['pointerdown', 'touchend', 'pointerup', 'keydown'].forEach((n) => document.removeEventListener(n, unlock, true));
    };
    document.addEventListener('touchend', unlock, true);
    document.addEventListener('pointerup', unlock, true);
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);

    // никаких контекстных меню, выделения и перетаскивания; запрет жестов зума
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('dragstart', (e) => e.preventDefault());
    document.addEventListener('selectstart', (e) => { if (!(e.target && e.target.tagName === 'INPUT')) e.preventDefault(); });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault()));
    $('v-pad').addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

    // вход
    const q = new URLSearchParams(location.search).get('r');
    $('in-room').value = cleanCode(q || '');
    $('in-name').value = (S.profile.name || '').slice(0, 14);
    $('in-room').addEventListener('input', (e) => {
      const v = cleanCode(e.target.value);
      if (v !== e.target.value) e.target.value = v;
      $('login-err').textContent = '';
      if (v.length === 4 && !$('in-name').value) $('in-name').focus();
    });
    $('in-name').addEventListener('input', () => { $('login-err').textContent = ''; });
    $('login').addEventListener('submit', submitLogin);
    if (!window.NET) loginError('Не загрузился модуль связи — обнови страницу');

    // сообщения / переподключение
    $('retry').addEventListener('click', () => {
      if (S.code && window.NET) connect(S.code);
      else loginError('');
    });
    const leave = () => {
      roomForget();
      closeClient();
      S.pad = null; S.pause = null; S.screen = '';
      setResult(null);
      $('in-room').value = '';
      loginError('', 'in-room');
    };
    $('msg-other').addEventListener('click', leave);
    $('w-exit').addEventListener('click', leave);

    // гардероб
    $('w-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('.cat');
      if (!b || b.dataset.cat === S.cat) return;
      const cats = catList();
      const from = cats.findIndex((c) => c.id === S.cat);
      const to = cats.findIndex((c) => c.id === b.dataset.cat);
      S.cat = b.dataset.cat;
      renderGrid(REDUCED ? 0 : (to > from ? 1 : -1));
      sfx('blip');
      vib(6);
      try { b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (err) { /* ничего */ }
    });
    $('w-grid').addEventListener('click', (e) => {
      const b = e.target.closest('.cell');
      if (b) setPart(S.cat, b.dataset.id);
    });
    $('w-rand').addEventListener('click', startSpin);
    $('w-done').addEventListener('click', () => {
      lsSet(DONE_KEY, '1');
      sfx('select');
      showView('pad');
    });
    $('w-canvas').addEventListener('pointerdown', pokePreview);
    if (window.ResizeObserver) {
      new ResizeObserver(() => { if (S.view === 'ward') fitPreview(); }).observe($('w-prev'));
      new ResizeObserver(() => { if (S.view === 'pad') layoutStick(); }).observe(stick);
      new ResizeObserver(() => { if (S.view === 'pad') fitLive(); }).observe($('me-frame'));
    } else {
      window.addEventListener('resize', () => {
        if (S.view === 'ward') fitPreview();
        if (S.view === 'pad') { layoutStick(); fitLive(); }
      });
    }

    // пульт
    $('b-ward').addEventListener('click', () => {
      releaseInput();
      if ($('b-ward').classList.contains('has-new')) { S.cat = 'stickers'; S.wardBuilt = false; }   // есть новая наклейка — сразу к альбому
      showView('ward');
      const on = document.querySelector('.cat.is-on');
      if (on) try { on.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (err) { /* ничего */ }
    });
    $('b-ready').addEventListener('click', toggleReady);
    $('b-emote').addEventListener('click', toggleEmotes);
    S.photo = window.PHOTO ? PHOTO.last() : null;
    for (const id of ['r-photo', 'b-photo']) $(id).addEventListener('click', showPhoto);
    $('snap-save').addEventListener('click', savePhoto);
    $('snap-close').addEventListener('click', () => { hidePhoto(); sfx('back'); });
    window.addEventListener('zh-lang', () => { if (!$('snap').hidden) makePhoto(); });
    $('me-frame').addEventListener('pointerdown', pokeLive);
    buildEmotes();
    bindStick();
    bindBtn($('b-jump'), 'jump', liveJump, 14);
    bindBtn($('b-push'), 'push', livePush, 22);
    if (BY_TOUCH) bindTouch();
    layoutStick();
    // промахнулся — срабатывает ближайшее
    $('play').addEventListener('pointerdown', (e) => {
      if (skipPointer(e) || (e.target !== $('play') && e.target !== $('btns'))) return;
      const z = zoneAt(e.clientX, e.clientY);
      if (!z) return;
      e.preventDefault();
      if (z !== 'stick') held[z].take(e.pointerId);
      else if (ST.pid === null) startStick(e.pointerId, e);
    });
    // для левшей: джойстик справа, кнопки слева
    const hand = (on) => { $('v-pad').classList.toggle('is-lefty', on); $('b-hand').setAttribute('aria-pressed', on ? 'true' : 'false'); layoutStick(); };
    hand(lsGet(HAND_KEY) === '1');
    addEventListener('zh-lang', () => renderPad());
    setLang(lsGet('zheleyki-lang') || lsGet('zheleyki-lang-host') || (/^kk/i.test(navigator.language || '') ? 'kk' : 'ru'));
    if (S.profile.name) LANG.name(S.profile.name);
    document.querySelectorAll('.b-lang').forEach((b) => b.addEventListener('click', () => { const l = LANG.lang === 'kk' ? 'ru' : 'kk'; lsSet('zheleyki-lang', l); setLang(l); }));
    $('b-hand').addEventListener('click', () => {
      const on = !$('v-pad').classList.contains('is-lefty');
      releaseInput(); lsSet(HAND_KEY, on ? '1' : '0'); hand(on); switchAnim();
    });

    // отпускать всё, когда экран уходит из фокуса
    const wakeLink = () => {
      if (S.cl && S.joined) { if (S.cl.wake) S.cl.wake(); }
      else if (S.view === 'msg' && $('v-msg').dataset.state === 'lost' && roomGet()) connect(S.code);
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { releaseInput(); return; }
      if (S.view === 'pad' || S.view === 'ward') lockOn();
      wakeLink();
    });
    window.addEventListener('blur', releaseInput);
    window.addEventListener('pagehide', releaseInput);
    window.addEventListener('pageshow', (e) => { if (e.persisted) wakeLink(); });
    window.addEventListener('online', wakeLink);
    if (window.visualViewport) ['resize', 'scroll'].forEach((n) => window.visualViewport.addEventListener(n, unshift));
    // поворот телефона: кнопки уезжают из-под пальца — отпускаем
    if (window.matchMedia) {
      const turn = window.matchMedia('(orientation: portrait)');
      if (turn.addEventListener) turn.addEventListener('change', releaseInput);
      else if (turn.addListener) turn.addListener(releaseInput);
    }
    // страховка: пальцев на стекле не осталось — ничего не может быть нажато
    const lifted = (e) => { if (!e.touches.length) releaseInput(); };
    document.addEventListener('touchend', lifted, { passive: true });
    document.addEventListener('touchcancel', lifted, { passive: true });

    // кнопка «Случайно» и прочие магниты в гардеробе тоже пружинят
    ['w-rand', 'w-done'].forEach((id) => {
      const b = $(id);
      b.addEventListener('animationend', () => b.classList.remove('is-spring'));
      b.addEventListener('pointerup', () => {
        if (REDUCED) return;
        b.classList.remove('is-spring');
        void b.offsetWidth;
        b.classList.add('is-spring');
      });
    });

    requestAnimationFrame(loop);
    autoJoin(q);
  }

  /* перезагрузили страницу или браузер выгрузил вкладку — возвращаемся в ту же комнату сами */
  function autoJoin(q) {
    const room = roomGet();
    if (!room || !window.NET) return;
    const code = cleanCode(room.code);
    if (q && cleanCode(q) !== code) return; // пришли по ссылке в другую комнату
    if (room.pid) S.profile.pid = room.pid; // тот же игрок, даже если localStorage недоступен
    if (room.name) S.profile.name = room.name;
    S.profile.look = S.look;
    window.NET.saveProfile(S.profile);
    S.auto = true;
    connect(code);
  }

  init();

  /* отладка без телефона: __padShow() открывает пульт, __padMsg({t:'pad',…}) имитирует сообщение от экрана */
  window.__padShow = function () { if (!S.profile.name) S.profile.name = 'Тест'; S.code = S.code || 'TEST'; showView('pad'); };
  window.__padMsg = function (m) { onMessage(m); };
})();
