/* ЖЕЛЕЙКИ — пульт (телефон).
   Экраны: вход, гардероб, пульт (джойстик, кнопки, эмоции, «Готов»), настройки партии для главного.
   Использует: NET, WARDROBE, Jelly, JELLY, SFX (по SPEC.md). Любой модуль может отсутствовать —
   пульт тогда деградирует, но кнопки и джойстик продолжают работать. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const DONE_KEY = 'zheleyki-wardrobe-done';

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

  const SETTING_GROUPS = [
    { key: 'rounds', label: 'Сколько раундов', opts: [[3, '3'], [5, '5'], [7, '7']] },
    { key: 'bots', label: 'Боты', opts: [['auto', 'Авто'], [0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7']] },
    { key: 'botLevel', label: 'Сложность ботов', opts: [['easy', 'Лёгкие'], ['normal', 'Обычные'], ['hard', 'Сложные']] },
    { key: 'shake', label: 'Тряска экрана', opts: [[true, 'Вкл'], [false, 'Выкл']] },
    { key: 'sfx', label: 'Громкость', range: true },
    { key: 'music', label: 'Музыка', opts: [[true, 'Вкл'], [false, 'Выкл']] }
  ];

  const S = {
    profile: null,
    look: null,
    cl: null,
    connId: 0,
    code: '',
    joined: false,
    joinTimer: 0,
    view: 'login',
    vip: false,
    screen: '',
    ready: false,
    settings: { rounds: 5, bots: 'auto', botLevel: 'normal', shake: true, sfx: 0.7, music: true },
    cat: '',
    wardBuilt: false
  };

  const VIEWS = { login: 'v-login', msg: 'v-msg', ward: 'v-ward', pad: 'v-pad' };

  /* ---------- мелочи ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* нет хранилища */ } }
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
    if (v !== 'pad') closeSheet(true);
    S.view = v;
    Object.keys(VIEWS).forEach((k) => $(VIEWS[k]).classList.toggle('is-on', k === v));
    if (v === 'ward') { buildWardrobe(); fitPreview(); }
    if (v === 'pad') { renderPad(); layoutStick(); }
    if (v === 'ward' || v === 'pad') lockOn(); else lockOff();
  }

  function showMsg(text, retry) {
    $('msg-text').textContent = text;
    $('retry').hidden = !retry;
    $('msg-other').hidden = !retry;
    $('blob').classList.toggle('is-idle', !!retry);
    showView('msg');
    if (retry) $('retry').focus({ preventScroll: true });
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

  function showConn(text) {
    const c = $('conn');
    if (text) { c.textContent = text; c.hidden = false; } else { c.hidden = true; }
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
    showMsg('Стучимся в комнату ' + code + '…', false);
    const id = ++S.connId;
    const alive = (fn) => function () { if (id === S.connId) return fn.apply(null, arguments); };
    S.joinTimer = setTimeout(() => {
      if (id === S.connId && !S.joined && S.view === 'msg') showMsg('Комната долго не отвечает. Проверь код и интернет.', true);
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
      showMsg('Не получилось подключиться. Проверь интернет.', true);
    }
  }

  function onWelcome(msg) {
    clearTimeout(S.joinTimer);
    S.joined = true;
    showConn('');
    if (msg && msg.name && msg.name !== S.profile.name) {
      S.profile.name = msg.name;
      window.NET.saveProfile(S.profile);
    }
    if (S.view === 'msg' || S.view === 'login') {
      showView(lsGet(DONE_KEY) ? 'pad' : 'ward');
    } else {
      renderPad();
    }
  }

  function onStatus(text, kind) {
    if (kind === 'lost' || (kind === 'connecting' && S.joined)) {
      if (S.joined) showConn('Связь пропала. Пробую вернуться…');
    } else if (kind === 'ok') {
      showConn('');
    } else if (!S.joined && S.view === 'msg' && text) {
      $('msg-text').textContent = text;
    }
  }

  function onClose(reason) {
    clearTimeout(S.joinTimer);
    S.joined = false;
    S.cl = null;
    releaseInput();
    showConn('');
    if (reason === 'not-found') {
      loginError('Комнаты ' + S.code + ' нет — проверь код на экране', 'in-room');
    } else if (reason === 'full') {
      loginError('Комната полная', 'in-room');
    } else if (reason === 'kicked') {
      loginError('Тебя убрали из комнаты', 'in-room');
    } else {
      showMsg('Связь потеряна', true);
    }
  }

  function onMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'screen': applyScreen(msg); break;
      case 'buzz': vib(clamp(Number(msg.ms) || 100, 10, 1000)); break;
      case 'toast': if (msg.text) toast(msg.text); break;
      default: break;
    }
  }

  function applyScreen(msg) {
    if ('s' in msg) S.screen = msg.s;
    if ('vip' in msg) S.vip = !!msg.vip;
    if ('ready' in msg) S.ready = !!msg.ready;
    if (msg.settings && typeof msg.settings === 'object') Object.assign(S.settings, msg.settings);
    renderPad();
    renderSheet();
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
    S.profile.name = name;
    S.profile.look = S.look;
    window.NET.saveProfile(S.profile);
    connect(code);
  }

  /* ---------- гардероб ---------- */
  const W = { cv: null, ctx: null, dpr: 1, w: 0, h: 0, cx: 0, cy: 0, r: 40, jelly: null, nextPoke: 0, broken: false };

  function itemsFor(cat) {
    const wd = window.WARDROBE;
    if (!wd) return [];
    if (cat === 'flavor') return wd.flavors || [];
    return (wd.items && wd.items[cat]) || [];
  }

  function buildWardrobe() {
    if (S.wardBuilt) return;
    S.wardBuilt = true;
    const cats = (window.WARDROBE && window.WARDROBE.categories) || [];
    if (!S.cat && cats.length) S.cat = cats[0].id;
    const tabs = $('w-tabs');
    tabs.textContent = '';
    cats.forEach((c) => {
      const b = el('button', 'cat', c.name);
      b.type = 'button';
      b.dataset.cat = c.id;
      tabs.appendChild(b);
    });
    renderGrid();
  }

  function renderTabs() {
    $('w-tabs').querySelectorAll('.cat').forEach((b) => {
      const on = b.dataset.cat === S.cat;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function renderGrid() {
    renderTabs();
    const grid = $('w-grid');
    grid.textContent = '';
    grid.scrollTop = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    itemsFor(S.cat).forEach((it) => {
      const b = el('button', 'cell');
      b.type = 'button';
      b.dataset.id = it.id;
      const cv = document.createElement('canvas');
      cv.width = Math.round(64 * dpr);
      cv.height = Math.round(64 * dpr);
      b.appendChild(cv);
      b.appendChild(el('span', null, it.name || it.id));
      grid.appendChild(b);
    });
    refreshGrid();
  }

  function refreshGrid() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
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
    sfx('cloth');
    vib(10);
    refreshGrid();
    $('stick').style.setProperty('--knob', flavorColor(S.look));
    drawMiniPortrait(performance.now() / 1000);
  }

  function setPart(cat, id) {
    if (S.look[cat] === id) {
      if (W.jelly) { try { W.jelly.poke(0, -1, 0.4); } catch (e) { /* ничего */ } }
      sfx('wobble');
      return;
    }
    const next = Object.assign({}, S.look);
    next[cat] = id;
    applyLook(next);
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

  function drawPlate(ctx) {
    const px = W.cx;
    const py = W.cy + W.r * 0.95;
    const rx = W.r * 1.85;
    const ry = W.r * 0.5;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#2B1A3D';
    ctx.fillStyle = '#2B1A3D';
    ctx.beginPath();
    ctx.ellipse(px + 0, py + 7, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#B9D7F0';
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.ellipse(px, py, rx * 0.72, ry * 0.68, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawWardrobe(dt, t) {
    if (!W.ctx || !W.w) return;
    const ctx = W.ctx;
    ctx.setTransform(W.dpr, 0, 0, W.dpr, 0, 0);
    ctx.clearRect(0, 0, W.w, W.h);
    drawPlate(ctx);
    if (W.jelly && !W.broken) {
      try {
        W.jelly.update(dt, { x: W.cx, y: W.cy, vx: 0, vy: 0, grounded: true, facing: 1 });
        if (t > W.nextPoke) {
          const a = Math.random() * Math.PI * 2;
          W.jelly.poke(Math.cos(a), Math.sin(a), 0.16);
          W.nextPoke = t + 2 + Math.random() * 2.5;
        }
        W.jelly.draw(ctx, { name: '', alpha: 1, emote: null, ready: false, scale: 1 });
        return;
      } catch (e) { console.error(e); W.broken = true; }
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
    const rect = W.cv.getBoundingClientRect();
    let nx = e.clientX - rect.left - W.cx;
    let ny = e.clientY - rect.top - W.cy;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;
    if (W.jelly) { try { W.jelly.poke(nx, ny, 0.85); } catch (err) { W.broken = true; } }
    sfx('wobble');
    vib(8);
  }

  /* ---------- портрет в шапке пульта ---------- */
  const miniCv = $('me-portrait');
  const miniCtx = miniCv.getContext('2d');
  const miniDpr = Math.min(window.devicePixelRatio || 1, 3);
  miniCv.width = Math.round(56 * miniDpr);
  miniCv.height = Math.round(56 * miniDpr);

  function drawMiniPortrait(t) {
    miniCtx.setTransform(miniDpr, 0, 0, miniDpr, 0, 0);
    miniCtx.clearRect(0, 0, 56, 56);
    try {
      if (window.JELLY && window.JELLY.drawPortrait) {
        window.JELLY.drawPortrait(miniCtx, S.look, 28, 32, 44, t);
        return;
      }
    } catch (e) { /* запасной портрет */ }
    miniCtx.lineWidth = 3;
    miniCtx.strokeStyle = '#2B1A3D';
    miniCtx.fillStyle = flavorColor(S.look);
    miniCtx.beginPath();
    miniCtx.arc(28, 31, 18, 0, Math.PI * 2);
    miniCtx.fill();
    miniCtx.stroke();
  }

  /* ---------- главный цикл рисования ---------- */
  let lastTs = 0;
  let miniAcc = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
    lastTs = ts;
    if (S.view === 'ward') {
      drawWardrobe(dt, ts / 1000);
    } else if (S.view === 'pad') {
      miniAcc += dt;
      if (miniAcc > 0.08) { miniAcc = 0; drawMiniPortrait(ts / 1000); }
    }
  }

  /* ---------- пульт: интерфейс ---------- */
  function renderPad() {
    $('me-name').textContent = S.profile.name || '';
    $('me-room').textContent = S.code ? 'Комната ' + S.code : '';
    const rb = $('b-ready');
    rb.classList.toggle('is-on', S.ready);
    rb.setAttribute('aria-pressed', S.ready ? 'true' : 'false');
    const lobby = S.screen === 'lobby';
    const hint = S.vip && !!S.screen && !lobby;
    const vipLobby = S.vip && lobby;
    $('vip-hint').hidden = !hint;
    $('vip-lobby').hidden = !vipLobby;
    $('vipbar').hidden = !(hint || vipLobby);
    if (!vipLobby) closeSheet(true);
    $('stick').style.setProperty('--knob', flavorColor(S.look));
    drawMiniPortrait(performance.now() / 1000);
  }

  function toggleReady() {
    S.ready = !S.ready;
    send({ t: 'ready', v: S.ready });
    vib(S.ready ? 20 : 10);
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

  /* ---------- настройки партии (главный) ---------- */
  let sheetOpener = null;
  let volTimer = 0;
  function buildSheet() {
    const body = $('sheet-body');
    body.textContent = '';
    SETTING_GROUPS.forEach((g) => {
      const wrap = el('div', 'group');
      wrap.appendChild(el('span', 'lbl', g.label));
      if (g.range) {
        const row = el('div', 'vol');
        const inp = document.createElement('input');
        inp.type = 'range';
        inp.min = '0';
        inp.max = '100';
        inp.step = '5';
        inp.id = 'set-sfx';
        inp.setAttribute('aria-label', g.label);
        const out = document.createElement('output');
        out.id = 'set-sfx-out';
        inp.addEventListener('input', () => {
          const v = Number(inp.value) / 100;
          S.settings.sfx = v;
          out.textContent = inp.value + '%';
          clearTimeout(volTimer);
          volTimer = setTimeout(() => sendSetting('sfx', v), 150);
        });
        inp.addEventListener('change', () => {
          clearTimeout(volTimer);
          sendSetting('sfx', Number(inp.value) / 100);
        });
        row.appendChild(inp);
        row.appendChild(out);
        wrap.appendChild(row);
      } else {
        const opts = el('div', 'opts');
        g.opts.forEach((o) => {
          const b = el('button', 'opt', o[1]);
          b.type = 'button';
          b.dataset.key = g.key;
          b.dataset.val = String(o[0]);
          b.addEventListener('click', () => {
            S.settings[g.key] = o[0];
            sendSetting(g.key, o[0]);
            vib(8);
            renderSheet();
          });
          opts.appendChild(b);
        });
        wrap.appendChild(opts);
      }
      body.appendChild(wrap);
    });
    renderSheet();
  }
  function sendSetting(key, value) { send({ t: 'cmd', c: 'set', key: key, value: value }); }
  function renderSheet() {
    $('sheet-body').querySelectorAll('.opt').forEach((b) => {
      b.setAttribute('aria-pressed', String(S.settings[b.dataset.key]) === b.dataset.val ? 'true' : 'false');
    });
    const inp = $('set-sfx');
    if (inp) {
      const pct = Math.round(clamp(Number(S.settings.sfx), 0, 1) * 100);
      if (Number(inp.value) !== pct && document.activeElement !== inp) inp.value = String(pct);
      $('set-sfx-out').textContent = (document.activeElement === inp ? inp.value : pct) + '%';
    }
  }
  function openSheet() {
    if (!S.vip) return;
    sheetOpener = document.activeElement;
    renderSheet();
    $('sheet').hidden = false;
    const first = $('sheet-body').querySelector('.opt');
    if (first) first.focus({ preventScroll: true });
  }
  function closeSheet(silent) {
    if ($('sheet').hidden) return;
    $('sheet').hidden = true;
    if (!silent && sheetOpener && sheetOpener.focus) { try { sheetOpener.focus({ preventScroll: true }); } catch (e) { /* ничего */ } }
  }

  /* ---------- ввод: джойстик ---------- */
  const IN = { x: 0, y: 0, sx: 0, sy: 0, last: 0, timer: 0 };
  const ST = { pid: null, ox: 0, oy: 0, bd: 140, ks: 60, travel: 48 };
  const stick = $('stick');
  const base = $('stick-base');
  const knob = $('stick-knob');

  function r2(v) { return Math.round(v * 100) / 100; }

  function flushStick(force) {
    const now = performance.now();
    if (!force && now - IN.last < 33) {
      if (!IN.timer) IN.timer = setTimeout(() => { IN.timer = 0; flushStick(true); }, 34 - (now - IN.last));
      return;
    }
    clearTimeout(IN.timer);
    IN.timer = 0;
    const x = r2(IN.x);
    const y = r2(IN.y);
    if (x === IN.sx && y === IN.sy) return;
    IN.sx = x; IN.sy = y; IN.last = now;
    send({ t: 'in', x: x, y: y });
  }
  function setStick(x, y) { IN.x = x; IN.y = y; flushStick(false); }
  function releaseStickSend() {
    clearTimeout(IN.timer);
    IN.timer = 0;
    IN.x = 0; IN.y = 0; IN.sx = 0; IN.sy = 0;
    IN.last = performance.now();
    send({ t: 'in', x: 0, y: 0 });
  }

  function layoutStick() {
    const r = stick.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const plate = Math.round(Math.max(110, Math.min(r.width * 0.86, r.height * 0.92, 210)));
    stick.style.setProperty('--plate', plate + 'px');
    ST.bd = Math.round(clamp(plate * 0.86, 104, 176));
    ST.ks = Math.round(clamp(ST.bd * 0.42, 46, 70));
    ST.travel = ST.bd / 2 - ST.ks * 0.3;
    base.style.width = base.style.height = ST.bd + 'px';
    knob.style.width = knob.style.height = ST.ks + 'px';
  }

  function moveStick(e) {
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - r.left - ST.ox;
    let dy = e.clientY - r.top - ST.oy;
    const len = Math.hypot(dx, dy);
    if (len > ST.travel) { dx = dx / len * ST.travel; dy = dy / len * ST.travel; }
    knob.style.transform = 'translate(' + (ST.ox + dx - ST.ks / 2) + 'px,' + (ST.oy + dy - ST.ks / 2) + 'px)';
    const m = Math.min(1, len / ST.travel);
    const DEAD = 0.14;
    if (m < DEAD) { setStick(0, 0); return; }
    const mag = (m - DEAD) / (1 - DEAD);
    const k = len ? mag / m : 0;
    setStick(clamp(dx / ST.travel * k, -1, 1), clamp(dy / ST.travel * k, -1, 1));
  }

  function endStick() {
    if (ST.pid === null) return;
    ST.pid = null;
    stick.classList.remove('is-active');
    releaseStickSend();
  }

  function bindStick() {
    stick.addEventListener('pointerdown', (e) => {
      if (ST.pid !== null) return;
      e.preventDefault();
      ST.pid = e.pointerId;
      try { stick.setPointerCapture(e.pointerId); } catch (err) { /* не критично */ }
      const r = stick.getBoundingClientRect();
      const half = ST.bd / 2;
      ST.ox = Math.min(Math.max(e.clientX - r.left, half), Math.max(half, r.width - half));
      ST.oy = Math.min(Math.max(e.clientY - r.top, half), Math.max(half, r.height - half));
      base.style.transform = 'translate(' + (ST.ox - half) + 'px,' + (ST.oy - half) + 'px)';
      stick.classList.add('is-active');
      moveStick(e);
    });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === ST.pid) { e.preventDefault(); moveStick(e); } });
    const up = (e) => { if (e.pointerId === ST.pid) endStick(); };
    stick.addEventListener('pointerup', up);
    stick.addEventListener('pointercancel', up);
    stick.addEventListener('lostpointercapture', up);
  }

  /* ---------- ввод: кнопки ---------- */
  const held = {};
  function bindBtn(el, name) {
    let pid = null;
    function press(id) {
      if (pid !== null) return;
      pid = id;
      el.classList.add('is-pressed');
      vib(14);
      send({ t: 'btn', b: name, d: true });
    }
    function release(id) {
      if (pid === null || (id !== undefined && id !== pid)) return;
      pid = null;
      el.classList.remove('is-pressed');
      send({ t: 'btn', b: name, d: false });
    }
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pid !== null) return;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* не критично */ }
      press(e.pointerId);
    });
    el.addEventListener('pointerup', (e) => release(e.pointerId));
    el.addEventListener('pointercancel', (e) => release(e.pointerId));
    el.addEventListener('lostpointercapture', (e) => release(e.pointerId));
    held[name] = { press: () => press('key'), release: () => release() };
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
    if (S.view !== 'pad' || !$('sheet').hidden) return false;
    const t = e.target;
    return !(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'));
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeSheet(false); closeEmotes(); return; }
    if (!keyActive(e) || e.repeat) return;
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

    // первое касание — разбудить звук
    const unlock = () => {
      try { if (window.SFX) window.SFX.unlock(); } catch (e) { /* без звука */ }
      document.removeEventListener('pointerdown', unlock, true);
      document.removeEventListener('keydown', unlock, true);
    };
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);

    // никаких контекстных меню и выделения; запрет жестов зума
    document.addEventListener('contextmenu', (e) => e.preventDefault());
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
    $('retry').addEventListener('click', () => { if (S.code) connect(S.code); });
    $('msg-other').addEventListener('click', () => { closeClient(); loginError(''); });

    // гардероб
    $('w-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('.cat');
      if (!b || b.dataset.cat === S.cat) return;
      S.cat = b.dataset.cat;
      renderGrid();
      sfx('blip');
      vib(6);
      try { b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (err) { /* ничего */ }
    });
    $('w-grid').addEventListener('click', (e) => {
      const b = e.target.closest('.cell');
      if (b) setPart(S.cat, b.dataset.id);
    });
    $('w-rand').addEventListener('click', () => applyLook(randomLook()));
    $('w-done').addEventListener('click', () => {
      lsSet(DONE_KEY, '1');
      sfx('select');
      showView('pad');
    });
    $('w-canvas').addEventListener('pointerdown', pokePreview);
    if (window.ResizeObserver) {
      new ResizeObserver(() => { if (S.view === 'ward') fitPreview(); }).observe($('w-prev'));
      new ResizeObserver(layoutStick).observe(stick);
    } else {
      window.addEventListener('resize', () => { if (S.view === 'ward') fitPreview(); layoutStick(); });
    }

    // пульт
    $('b-ward').addEventListener('click', () => { releaseInput(); showView('ward'); });
    $('b-ready').addEventListener('click', toggleReady);
    $('b-emote').addEventListener('click', toggleEmotes);
    $('b-start').addEventListener('click', () => { send({ t: 'cmd', c: 'start' }); vib(30); });
    $('b-set').addEventListener('click', openSheet);
    $('sheet-close').addEventListener('click', () => closeSheet(false));
    $('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) closeSheet(false); });
    buildEmotes();
    buildSheet();
    bindStick();
    bindBtn($('b-jump'), 'jump');
    bindBtn($('b-push'), 'push');
    layoutStick();

    // отпускать всё, когда экран уходит из фокуса
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) releaseInput();
      else if (S.view === 'pad' || S.view === 'ward') lockOn();
    });
    window.addEventListener('blur', releaseInput);
    window.addEventListener('pagehide', releaseInput);

    requestAnimationFrame(loop);
  }

  init();
})();
