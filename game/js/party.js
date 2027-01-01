/* ЖЕЛЕЙКИ — партия из мини-игр: реестр игр, общий API для игр, раунды, очки, боты, заставки.
   Игры лежат в js/games/*.js и регистрируются через ZH.registerGame({...}). См. SPEC.md → «Мини-игры». */
(function () {
  'use strict';

  const ZH = window.ZH = window.ZH || {};
  ZH.games = ZH.games || [];
  ZH.registerGame = function (def) {
    if (!def || !def.id || ZH.games.some((g) => g.id === def.id)) return;
    ZH.games.push(def);
  };

  const VW = 1600, VH = 900;
  const INK = '#2B1A3D', PAPER = '#FFF8E7', BUTTER = '#FFE9A8', MINT = '#2EC4B6', CLOTH = '#D7263D', WOOD = '#C98B55';
  const JR = 48;
  const POINTS = [5, 3, 2, 1, 0, 0, 0, 0];
  const TEAM_POINTS = [5, 2, 0], MANY_TEAM_POINTS = [5, 3, 1, 0];   // второй — когда команд три и больше
  const BOT_NAMES = ['Мармеладка', 'Пудинг', 'Зефирка', 'Кисель', 'Суфле', 'Ирис', 'Пастила', 'Щербет', 'Мусс', 'Тянучка'];
  const LEVEL = { easy: 0.35, normal: 0.65, hard: 0.92 };
  let autoLevel = 0.5;          // «подстроятся сами»: растёт, когда люди побеждают, и падает, когда они внизу; живёт между партиями
  const AFK_AFTER = 30;         // столько секунд без единого касания — и за игрока играет бот
  Object.defineProperty(ZH, 'autoLevel', { get: () => autoLevel });
  const ZERO = { x: 0, y: 0, jump: false, jumpPressed: false, push: false };

  // заставка: 15 с на чтение правил + 3 с отсчёт; все нажали «А» — начинаем раньше
  const T = { set: 2.9, setgo: 2.8, intro: 18, readMin: 1.5, vote: 14, voteShow: 2.4, results: 4.2, scores: 3.6, final: 8, award: 1.7 };
  const CUR_IN = 0.5, CUR_HOLD = 0.3, CUR_OUT = 0.65;   // занавес из варенья между экранами
  const TV_IN = 0.55, TV_OUT = 0.5;   // телевизор с повтором: включился — показал — погас
  const JAMS = ['#FF4F79', '#D7263D', '#FF8A3D', '#B455D6', '#2EC4B6', '#4D6BFE'];

  // Короткая игра продолжается «дублями», пока не наиграли столько секунд (настройка «Длина игр»)
  const MIN_PLAY = { short: 35, normal: 70, long: 120 }, MAX_SETS = 7;

  // что играли недавно — на этом компьютере, в том числе в прошлых партиях: эти игры и карты предлагаем последними
  const RECENT_KEY = 'zheleyki-recent';
  let recent = { games: [], maps: {} };
  try { const r = JSON.parse(localStorage.getItem(RECENT_KEY) || 'null'); if (r && Array.isArray(r.games)) recent = { games: r.games, maps: r.maps || {} }; } catch (e) {}
  function remember(id, map) {
    recent.games = [id].concat(recent.games.filter((x) => x !== id)).slice(0, 60);
    if (map) recent.maps[id] = map;
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch (e) {}
  }
  // давно не игранные — вперёд; среди ни разу не игранных порядок случайный
  function freshFirst(games) {
    const age = (g) => { const i = recent.games.indexOf(g.id); return i < 0 ? 999 : i; };
    return shuffle(games).sort((a, b) => Math.min(age(b), games.length) - Math.min(age(a), games.length));
  }
  function freshMaps(g) { const l = shuffle(g.maps || []); return l.sort((a, b) => (a.id === recent.maps[g.id]) - (b.id === recent.maps[g.id])); }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function ease(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function popEase(t) { t = clamp(t, 0, 1); const s = 1.7; return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2); }

  // у каждого за столом свой вкус, иначе двух клубничных не различить. used — Set занятых вкусов.
  // Занятый вкус меняем на самый непохожий на чужие; ботам — случайный из непохожих
  function ownFlavor(look, used, bot) {
    const all = window.WARDROBE && WARDROBE.flavors;
    if (!all || !look) return look;
    if (!bot && !used.has(look.flavor)) { used.add(look.flavor); return look; }
    const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const busy = all.filter((f) => used.has(f.id)).map((f) => rgb(f.color));
    const far = (f) => { const c = rgb(f.color); return Math.min(999, ...busy.map((b) => Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]))); };
    const free = all.filter((f) => !used.has(f.id)).sort((a, b) => far(b) - far(a));
    if (!free.length) return look;
    const f = bot ? pick(free.slice(0, busy.length ? 3 : free.length)) : free[0];
    used.add(f.id);
    return Object.assign({}, look, { flavor: f.id });
  }

  function flavorColor(look) {
    try { return WARDROBE.flavorColor(look.flavor); } catch (e) { return '#FF4F79'; }
  }

  /* ---------------- рисовалки (общие для игр и заставок) ---------------- */
  const PORTRAITS = new WeakMap();   // облик → размер → картинка
  const draw = {
    rr(ctx, x, y, w, h, r) {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    },
    // карточка: бумага, чернильная обводка, жёсткая тень
    panel(ctx, x, y, w, h, o) {
      o = o || {};
      const r = o.r != null ? o.r : 18;
      if (o.shadow !== false) { ctx.fillStyle = 'rgba(43,26,61,0.9)'; draw.rr(ctx, x + 8, y + 8, w, h, r); ctx.fill(); }
      draw.rr(ctx, x, y, w, h, r);
      ctx.fillStyle = o.fill || PAPER; ctx.fill();
      ctx.lineWidth = o.lw || 4; ctx.strokeStyle = INK; ctx.stroke();
    },
    text(ctx, str, x, y, o) {
      o = o || {};
      const size = o.size || 40;
      ctx.font = (o.font === 'hand' ? '' : '') + size + 'px ' + (o.font === 'hand' ? 'Pangolin, cursive' : '"Dela Gothic One", sans-serif');
      ctx.textAlign = o.align || 'center';
      ctx.textBaseline = o.baseline || 'middle';
      if (o.outline) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = o.outline;
        ctx.strokeStyle = o.outlineColor || INK;
        ctx.strokeText(str, x, y);
      }
      ctx.fillStyle = o.color || INK;
      ctx.fillText(str, x, y);
      ctx.textBaseline = 'alphabetic';
    },
    // стандартный кухонный стол: столешница на высоте y
    table(ctx, y) {
      y = y == null ? 820 : y;
      ctx.fillStyle = WOOD; ctx.fillRect(-400, y, VW + 800, 600);
      ctx.fillStyle = '#8A5A33'; ctx.fillRect(-400, y + 26, VW + 800, 600);
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-400, y); ctx.lineTo(VW + 400, y); ctx.moveTo(-400, y + 26); ctx.lineTo(VW + 400, y + 26); ctx.stroke();
      ctx.strokeStyle = 'rgba(43,26,61,0.18)'; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < 9; i++) { const x = -60 + i * 210; ctx.moveTo(x, y + 9 + (i % 3) * 5); ctx.bezierCurveTo(x + 50, y + 4, x + 90, y + 18, x + 150, y + 11 + (i % 2) * 4); }
      ctx.stroke();
    },
    // жёсткая тень + обведённая плашка (доска, полка и т.п.)
    slab(ctx, x, y, w, h, fill, r) {
      ctx.fillStyle = 'rgba(43,26,61,0.22)'; draw.rr(ctx, x + 8, y + 8, w, h, r || 8); ctx.fill();
      draw.rr(ctx, x, y, w, h, r || 8); ctx.fillStyle = fill || '#E2B07A'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    },
    portrait(ctx, look, cx, cy, size, t) {
      try {
        if (size > 60 || !look || typeof look !== 'object') { JELLY.drawPortrait(ctx, look, cx, cy, size, t || 0); return; }
        // мелкие портреты в счёте — из картинки: сама желейка это ~40 заливок, а их 8–16 штук в каждом кадре.
        // Перерисовываем 8 раз в секунду, чтобы моргали и дышали.
        const k = Math.min(2, Math.max(1, ctx.getTransform().a)), B = size * 2.4, px = Math.ceil(B * k), now = performance.now();
        let bySize = PORTRAITS.get(look);
        if (!bySize) PORTRAITS.set(look, bySize = new Map());
        let s = bySize.get(size);
        if (!s) { bySize.set(size, s = { c: document.createElement('canvas'), at: -1e9, every: 110 + Math.random() * 30 }); s.x = s.c.getContext('2d'); }
        if (now - s.at > s.every || s.c.width !== px) {
          if (s.c.width !== px) s.c.width = s.c.height = px;
          s.x.setTransform(1, 0, 0, 1, 0, 0); s.x.clearRect(0, 0, px, px);
          s.x.setTransform(px / B, 0, 0, px / B, 0, 0);
          JELLY.drawPortrait(s.x, look, B / 2, B * 0.58, size, t || 0);
          s.at = now;
        }
        ctx.drawImage(s.c, cx - B / 2, cy - B * 0.58, B, B);
      } catch (e) {
        ctx.beginPath(); ctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2); ctx.fillStyle = flavorColor(look); ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      }
    },
    // маленький пиктограмма пульта для заставки
    pad(ctx, layout, x, y, s) {
      s = s || 1;
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      draw.panel(ctx, -70, -110, 140, 220, { r: 22, fill: '#FFF', lw: 4, shadow: true });
      ctx.fillStyle = '#C98B55'; draw.rr(ctx, -56, -70, 112, 166, 12); ctx.fill();
      const stick = () => { ctx.beginPath(); ctx.arc(-26, 50, 20, 0, Math.PI * 2); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); };
      const btn = (bx, by, w, h, c) => { draw.rr(ctx, bx, by, w, h, 8); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); };
      if (layout === 'move') { stick(); btn(10, -6, 38, 40, '#FF4F79'); btn(10, 42, 38, 46, '#FFB627'); }
      else if (layout === 'run') { stick(); btn(10, 10, 38, 70, '#FFB627'); }
      else if (layout === 'stick') { ctx.beginPath(); ctx.arc(0, 14, 30, 0, Math.PI * 2); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); }
      else if (layout === 'tap') { btn(-44, -56, 88, 140, '#FFB627'); }
      else if (layout === 'mash') { btn(-50, -40, 46, 120, '#FF4F79'); btn(4, -40, 46, 120, '#FFB627'); }
      ctx.restore();
    },
  };
  ZH.draw = draw;

  /* ---------------- Партия ---------------- */
  /*
    hooks: {
      sfx(name, opts), buzz(pid, ms), shake(n),
      pad(spec)              // всем людям: {layout, a, b, title, phase}
      sendTo(pid, msg)       // одному человеку
      onEnd()                // партия закончилась (после пьедестала)
    }
  */
  function Party(hooks) {
    this.h = hooks || {};
    this.active = false;
    this.players = [];
    this.phase = 'off';
    this.t = 0;
    this.round = 0;
    this.rounds = 3;
    this.queue = [];
    this.def = null;
    this.game = null;
    this.G = null;
    this.ranking = null;
    this.time = 0;
  }
  ZH.Party = Party;

  /* humans: [{pid,name,look}] ; opts: {rounds, bots:'auto'|n, botLevel, games:[ids]|null, shake} */
  Party.prototype.start = function (humans, opts) {
    opts = opts || {};
    const can3d = !!(window.STAGE3D && STAGE3D.ok);
    const all = ZH.games.filter((g) => (!opts.games || opts.games.includes(g.id)) &&
      (g.dim !== '3d' || g.flat || can3d) && (!opts.dims || opts.dims.includes(g.dim || '2d')));
    // убранные в книге игры не предлагаем — если после этого есть из чего выбирать
    const kept = opts.games && !opts.cup || !Array.isArray(opts.skip) ? all : all.filter((g) => !opts.skip.includes(g.id));
    const games = kept.length >= 3 ? kept : all;
    if (!games.length) return false;
    this.opts = opts;
    this._key = Date.now().toString(36); this._facted = 0;
    const used = new Set();
    this.players = humans.map((h) => this._makeHuman(h, used));
    let nb = opts.bots === 'auto' || opts.bots == null ? Math.max(0, 4 - this.players.length) : (+opts.bots || 0);
    nb = Math.max(0, Math.min(nb, 8 - this.players.length));
    if (this.players.length + nb < 2 && !opts.solo) nb = Math.max(nb, 1);   // одному скучно — хотя бы один бот
    const names = shuffle(BOT_NAMES);
    for (let i = 0; i < nb; i++) {
      const look = ownFlavor(window.WARDROBE ? WARDROBE.randomLook() : {}, used, true);
      if (window.BACKDROP && BACKDROP.season === 'ny' && Math.random() < 0.6) look.hat = pick(['santa', 'antlers', 'tree']);   // боты наряжаются
      this.players.push(this._makePlayer('bot' + i, names[i % names.length], look, true));
    }
    this.setLevel(opts.botLevel);
    this.rounds = opts.games && opts.games.length === 1 ? 1 : (opts.rounds || 5);
    this.pool = games;
    this.played = {}; this.offered = {};
    // игроки сами выбирают игру и карту перед каждым раундом
    this.voting = !!opts.vote && this.rounds > 1 && (games.length > 1 || games.some((g) => g.maps && g.maps.length > 1));
    this.queue = []; this.qMaps = [];
    this._fillQueue(0);
    this.round = 0;
    this._rankOrder = null;
    this.joinQ = [];
    this.active = true;
    this.curtain = null;
    this._advance();
    return true;
  };

  // очередь игр с раунда from: сначала свой список (opts.own: [{g, m}]), пустые места — случайные без повторов
  Party.prototype._fillQueue = function (from) {
    const can3d = !!(window.STAGE3D && STAGE3D.ok), own = Array.isArray(this.opts.own) ? this.opts.own : [];
    this.queue.length = Math.min(this.queue.length, from);
    for (let i = from; i < this.rounds; i++) {
      const w = own[i], g = w && ZH.games.find((d) => d.id === w.g && (d.dim !== '3d' || d.flat || can3d));
      this.queue[i] = g || null; this.qMaps[i] = g ? w.m || null : null;
    }
    const used = new Set(this.queue.filter(Boolean));
    let bag = freshFirst(this.pool).filter((g) => !used.has(g));
    for (let i = from; i < this.rounds; i++) {
      if (this.queue[i]) continue;
      if (!bag.length) bag = freshFirst(this.pool);
      const k = bag.findIndex((g) => g !== this.queue[i - 1] && g !== this.queue[i + 1]);
      this.queue[i] = bag.splice(Math.max(0, k), 1)[0];
    }
  };
  // сменить способ выбора прямо во время партии: 'own' | 'random' | 'vote' — действует со следующего раунда
  Party.prototype.setPick = function (kind, own) {
    if (!this.active || this.cup || this.rounds < 2) return;
    this.opts.vote = kind === 'vote'; this.opts.own = kind === 'own' ? own : null;
    this.voting = this.opts.vote && (this.pool.length > 1 || this.pool.some((g) => g.maps && g.maps.length > 1));
    if (this.phase !== 'vote') this._fillQueue(this.round);
  };
  // что будет в следующем раунде (null — решит голосование или раундов больше нет) и замена на другую игру
  Party.prototype.nextGame = function () { return this.active && !this.cup && !this.voting && this.round < this.rounds ? this.queue[this.round] : null; };
  Party.prototype.swapNext = function () {
    if (!this.nextGame()) return;
    const busy = new Set(this.queue.slice(this.round)); busy.add(this.def);
    const l = freshFirst(this.pool), g = l.find((d) => !busy.has(d)) || l.find((d) => d !== this.def && d !== this.queue[this.round]);
    if (g) { this.queue[this.round] = g; this.qMaps[this.round] = null; }
  };

  Party.prototype._makePlayer = function (id, name, look, bot) {
    return {
      id, name, look, bot, offline: false,
      color: flavorColor(look),
      inp: { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false, aTaps: 0, bTaps: 0 },
      total: 0, shownTotal: 0, lastPoints: 0, place: 0,
      stats: { taps: 0, dist: 0, air: 0, outs: 0, wins: 0, lasts: 0 },
      // в игре:
      score: 0, out: false, outAt: Infinity, body: null, ctrl: null, jelly: null, data: {},
    };
  };

  Party.prototype._makeHuman = function (h, used) {
    const look = ownFlavor(h.look, used), p = this._makePlayer(h.pid, h.name, look, false);
    if (look !== h.look) {
      p.skin = look.flavor;
      const name = (id) => (WARDROBE.flavors.find((f) => f.id === id) || {}).name;
      if (this.h.sendTo) {
        this.h.sendTo(p.id, { t: 'skin', flavor: p.skin });
        this.h.sendTo(p.id, { t: 'toast', text: 'Вкус «' + name(h.look.flavor) + '» занят. В этой партии ты — «' + name(p.skin) + '»' });
      }
    }
    return p;
  };
  Party.prototype.setLevel = function (key) {
    this.autoBots = key === 'auto';
    this.level = this.autoBots ? autoLevel : LEVEL[key] || LEVEL.normal;
  };
  // боты подстраиваются под людей: лучший из людей победил — чуть сильнее, все люди внизу — чуть слабее
  Party.prototype._tuneBots = function () {
    if (!this.autoBots || this._skipping) return;
    const hs = this.players.filter((p) => !p.bot && !p.offline), bots = this.players.filter((p) => p.bot);
    if (!hs.length || !bots.length) return;
    const best = Math.min(...hs.map((p) => p.place)), ahead = bots.filter((p) => p.place < best).length;
    autoLevel = clamp(autoLevel + (ahead === 0 ? 0.09 : ahead >= bots.length / 2 ? -0.11 : 0), 0.2, 0.95);
    this.level = autoLevel;
  };

  Party.prototype._destroyGame = function () {
    if (this.game && this.game.destroy) { try { this.game.destroy(); } catch (e) { console.error(e); } }
    if (window.STAGE3D) STAGE3D.show(false);
  };

  Party.prototype.stop = function () {
    this._destroyGame();
    this.active = false;
    this.phase = 'off';
    this.game = null; this.G = null;
    this._pad({ layout: 'move', phase: 'off' });
  };

  // пауза: закончить текущую мини-игру досрочно (места — как по таймеру)
  Party.prototype.skipRound = function () {
    if (!this.active) return false;
    if (this.phase === 'set' || this.phase === 'setgo') {   // между дублями: хватит того, что уже наиграли
      this.phase = 'play'; this._skipping = 'between';
      this._finishRound(this.set.last);
      this._skipping = false;
      return true;
    }
    if (this.phase === 'play') {
      this._skipping = true;   // попросили закончить — без новых дублей
      try { if (this.game && this.game.timeUp) this.game.timeUp(); } catch (e) { console.error(e); }
      if (this.phase === 'play') this._finishRound(null);
      this._skipping = false;
      return true;
    }
    if (this.phase === 'intro') { this.t = Math.max(this.t, T.intro - CUR_IN); return true; }
    return false;
  };

  // кнопка «Пропустить» на большом экране: сразу к следующему этапу
  Party.prototype.skip = function () {
    if (!this.active || (this.curtain && !this.curtain.out)) return false;
    const ph = this.phase;
    if (ph === 'vote') {
      if (this.voteWin < 0) this._resolveVote();
      else this.voteEnd = Math.min(this.voteEnd, this.t + CUR_IN);
    } else if (ph === 'intro') this.t = Math.max(this.t, T.intro - CUR_IN);
    else if (ph === 'play' || ph === 'set' || ph === 'setgo') return this.skipRound();
    else if (ph === 'replay') this._enter('results');
    else if (ph === 'results') this.t = Math.max(this.t, T.results);
    else if (ph === 'scores') this.t = Math.max(this.t, T.scores - CUR_IN);
    else if (ph === 'awards') this.t = Math.max(this.t, 0.5 + this.awards.length * T.award + 2.2 - CUR_IN);
    else if (ph === 'final') this.t = Math.max(this.t, T.final);
    else return false;
    return true;
  };

  // после паузы: отпустить все кнопки, чтобы ничего не «нажалось» само
  Party.prototype.clearInputs = function () {
    for (const p of this.players) Object.assign(p.inp, { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false });
  };

  Party.prototype.findPlayer = function (id) { return this.players.find((p) => p.id === id); };

  // сообщение с телефона во время партии
  Party.prototype.input = function (pid, msg) {
    const p = this.findPlayer(pid);
    if (!p) return;
    const inp = p.inp;
    if (msg.t === 'btn' ? msg.d : Math.abs(+msg.x || 0) + Math.abs(+msg.y || 0) > 0.2) {
      p.idleT = 0;
      if (p.afk) { p.afk = false; p.offline = false; if (this.h.sendTo) this.h.sendTo(p.id, { t: 'toast', text: 'Снова играешь ты!' }); }
    }
    if (this.phase === 'intro') {   // на экране показ, желейками правят боты: кнопка значит «всё понятно», стик запоминаем до старта
      if (msg.t === 'btn') { if (msg.d) p._rdy = true; }
      else if (msg.t === 'in') p._hold = { x: clamp(+msg.x || 0, -1, 1), y: clamp(+msg.y || 0, -1, 1) };
      return;
    }
    if (msg.t === 'in') { inp.x = clamp(+msg.x || 0, -1, 1); inp.y = clamp(+msg.y || 0, -1, 1); }
    else if (msg.t === 'btn') {
      const d = !!msg.d;
      if (msg.b === 'jump') { if (d && !inp.a) { inp.aPressed = true; inp.aTaps++; } inp.a = d; }
      if (msg.b === 'push') { if (d && !inp.b) { inp.bPressed = true; inp.bTaps++; } inp.b = d; }
    }
  };

  // зашёл посреди партии: со следующего раунда садится на место самого слабого бота (с его очками).
  // who — живой объект { pid, name, look }: имя и вид берём в момент посадки, человек мог успеть переодеться
  Party.prototype.join = function (who) {
    if (!this.active || !who || this.findPlayer(who.pid) || this.round >= this.rounds) return false;
    this.joinQ = this.joinQ.filter((q) => q.pid !== who.pid);
    const bots = this.players.filter((p) => p.bot).length;
    if (this.joinQ.length >= bots + Math.max(0, 8 - this.players.length)) return false;   // мест нет
    this.joinQ.push(who);
    return true;
  };
  Party.prototype._seatJoined = function () {
    if (this.round >= this.rounds) return;
    for (const w of this.joinQ.splice(0)) {
      if (w.online === false) continue;
      const bot = this.players.filter((p) => p.bot).sort((a, b) => a.total - b.total)[0];
      const p = this._makeHuman(w, new Set(this.players.filter((q) => q !== bot).map((q) => q.look.flavor)));
      if (bot) {
        p.total = p.shownTotal = bot.total;
        this.players[this.players.indexOf(bot)] = p;
      } else if (this.players.length < 8) {
        p.total = p.shownTotal = Math.min(...this.players.map((q) => q.total));
        this.players.push(p);
      } else continue;
      this._rankOrder = null;
      this._sfx('pop', { vol: 0.7 });
    }
  };

  Party.prototype.setOnline = function (pid, online) {
    const p = this.findPlayer(pid);
    if (!p) return;
    p.offline = !online;   // ушедшего ведёт бот, чтобы игра не ломалась
    p.afk = false; p.idleT = 0;
    if (!online) Object.assign(p.inp, { x: 0, y: 0, a: false, b: false });
  };

  // что написать на занавесе перед следующим экраном
  Party.prototype._curtainLabel = function (phase) {
    if (phase === 'setgo' && (this.phase === 'intro' || (this.phase === 'setgo' && this.set.no === 1))) return 'Играем!';
    if (phase === 'setgo') return 'Дубль ' + (this.set.no + (this.phase === 'set' ? 1 : 0));
    if (phase === 'awards') return 'Награды!';
    if (phase === 'final') return 'Итоги!';
    return this._roundLabel(this.round + (phase === 'vote' ? 1 : 0));
  };
  // подписи и сообщения, которые турнир (js/cup.js) заменяет своими
  Party.prototype._roundLabel = function (n) { return 'Раунд ' + n + ' из ' + this.rounds; };
  Party.prototype._scoreText = function (p) { return p.total + ' очк.'; };
  Party.prototype._resultMsg = function (p) { return { t: 'result', place: p.place, points: p.lastPoints, total: p.total, of: this.players.length, f: this._facts(p) }; };
  // что было в раунде — телефону для альбома наклеек (js/stickers.js); за того, кто отошёл, играл бот — ему ничего
  Party.prototype._facts = function (p, final) {
    const key = this._key + (final ? '-end' : '-' + (this._facted = this._facted || 0));
    if (final) return { k: key, cup: !!this.cup };
    if (p.afk || p.offline) return undefined;
    const d = this.def || {}, all = this.cup ? this.cup.all || this.players : this.players;
    const g = this.ranking || [], tail = g.length > 1 ? g[g.length - 1] : [];
    return { k: key, g: d.id, gn: (ZH.games || []).length, d3: d.dim === '3d', team: !!d.team, tw: this.twist || '', h: all.filter((q) => !q.bot && !q.offline).length, last: this.players.length > 2 && !d.team && tail.includes(p) };
  };

  // закрыть экран вареньем перед сменой: when — сколько секунд осталось до конца фазы
  Party.prototype._curtainIn = function (left, nextPhase) {
    if (left > CUR_IN || (this.curtain && !this.curtain.out)) return;
    const label = nextPhase === 'intro' ? this._roundLabel(this.round + 1) : this._curtainLabel(nextPhase);
    // одиночная игра из книги: сразу итоги, без надписи про раунды
    const nextDef = nextPhase === 'intro' ? this.queue[this.round] : null;
    const sub = nextDef ? nextDef.name : nextPhase === 'vote' ? 'Выбираем игру' : nextPhase === 'setgo' ? this.def.name + (this.phase === 'intro' ? '' : ', ещё раз') : '';
    this.curtain = { color: pick(JAMS), label, sub, out: false, t: CUR_IN - left };
    this._sfx('slurp', { vol: 0.55 });
  };

  Party.prototype._pad = function (spec) { if (this.h.pad) this.h.pad(spec); };
  Party.prototype._sfx = function (n, o) { if (this.h.sfx) this.h.sfx(n, o); };

  // следующий шаг после очков: голосование, раунд или награды
  Party.prototype._advance = function () {
    if (this.joinQ.length) { this._destroyGame(); this.game = null; this._seatJoined(); }
    if (this.round < this.rounds && this.voting) this._openVote();
    else this._nextRound();
  };

  /* ---------------- голосование за игру и карту ---------------- */
  Party.prototype._openVote = function () {
    this._destroyGame();
    const last = this.def;
    // меньше сыгранные — вперёд, последнюю игру не предлагаем, если есть из чего выбрать
    const was = (m, g) => m[g.id] || 0;
    let cands = freshFirst(this.pool).sort((a, b) => (was(this.played, a) - was(this.played, b)) || (was(this.offered, a) - was(this.offered, b)));
    if (cands.length > 3 && last) cands = cands.filter((g) => g !== last);
    const opts = [];
    for (const g of cands) {
      if (opts.length >= 3) break;
      opts.push({ def: g, map: freshMaps(g)[0] || null });
      this.offered[g.id] = was(this.offered, g) + 1;
    }
    // игр мало — добираем другими картами тех же игр
    for (const g of cands) {
      if (opts.length >= 3 || !g.maps) break;
      for (const m of shuffle(g.maps)) {
        if (opts.length >= 3) break;
        if (!opts.some((o) => o.def === g && o.map === m)) opts.push({ def: g, map: m });
      }
    }
    this.voteOpts = opts;
    this.votes = new Map();
    this.voteWin = -1;
    this.voteEnd = 0;
    const mid = Math.floor((opts.length - 1) / 2);
    for (const p of this.players) { p._vc = mid; p._vx = 0; p._vt = rand(1.6, 6.5); }
    this.def = null;
    this.game = null; this.G = null;
    this._enter('vote');
  };

  // голос с телефона (кнопка) — или с джойстика/клавиатуры через input
  Party.prototype.vote = function (pid, i) {
    const p = this.findPlayer(pid);
    if (!p || this.phase !== 'vote' || this.voteWin >= 0) return;
    i = i | 0;
    if (i < 0 || i >= this.voteOpts.length) return;
    const was = this.votes.get(p.id);
    this.votes.set(p.id, i);
    p._vc = i;
    if (was !== i) this._sfx('pop', { vol: 0.5, pitch: 1 + i * 0.12 });
  };

  Party.prototype._resolveVote = function () {
    const n = this.voteOpts.length, count = new Array(n).fill(0);
    for (const i of this.votes.values()) count[i]++;
    const max = Math.max(...count);
    const top = count.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0);
    this.voteWin = pick(top);
    this.voteTie = top.length > 1 && max > 0;
    this.voteEnd = this.t + T.voteShow;
    const o = this.voteOpts[this.voteWin];
    this.queue[this.round] = o.def;
    this._mapPick = o.map ? o.map.id : null;
    this._sfx('coin', { vol: 0.7 });
    this._pad({ layout: 'none', title: o.def.name, goal: o.map ? 'Карта: ' + o.map.name : '', phase: 'results' });
  };

  Party.prototype._nextRound = function () {
    if (this.round >= this.rounds) {
      this.awards = this.rounds >= 2 ? pickAwards(this.players) : [];
      this._enter(this.awards.length ? 'awards' : 'final');
      return;
    }
    this._destroyGame();
    this.def = this.queue[this.round];
    const listed = this.qMaps[this.round];
    this.round++;
    this.played[this.def.id] = (this.played[this.def.id] || 0) + 1;
    const maps = this.def.maps || [];
    const want = this._mapPick || (this.opts && this.opts.map) || listed;
    this._map = maps.find((m) => m.id === want) ? want : (maps.length ? freshMaps(this.def)[0].id : null);
    this._mapPick = null;
    remember(this.def.id, this._map);
    this._pickTwist();
    this.set = { no: 1, time: 0, maps: [this._map], pts: new Map(this.players.map((p) => [p.id, 0])), gain: null };
    if (window.REPLAY) { REPLAY.on = this.opts.replay !== false; REPLAY.reset(); }
    // правила читают под живой показ: та же игра, та же карта, а за всех играют боты
    this._demo = { over: false, again: 0, stats: this.players.map((p) => [p, Object.assign({}, p.stats)]) };
    this._create();
    this.G.frozen = false;
    this._enter('intro');
  };
  // показ кончился: всё, что в нём случилось, забываем и ставим игру заново
  Party.prototype._startReal = function () {
    for (const [p, s] of this._demo.stats) if (this.players.includes(p)) p.stats = s;
    this._demo = null;
    this._destroyGame();
    if (window.REPLAY) REPLAY.fresh();
    this.clearInputs();
    this._create();
    for (const p of this.players) if (p._hold) { p.inp.x = p._hold.x; p.inp.y = p._hold.y; p._hold = null; }
    this._enter('setgo');
  };

  // чистый заход мини-игры: участники как новенькие, сама игра создаётся заново
  Party.prototype._create = function () {
    for (const p of this.players) Object.assign(p, { score: 0, out: false, outAt: Infinity, body: null, ctrl: null, jelly: null, data: {}, stun: 0 });
    this.G = makeAPI(this);
    try { this.game = this.def.create(this.G) || {}; } catch (e) { console.error(e); this.game = {}; }
    try { if (this.game.start) this.game.start(); } catch (e) { console.error(e); }
  };

  /* ---------------- дубли: короткая игра не заканчивается сразу ----------------
     Заход кончился быстро — считаем, кто кого обошёл, и играем ещё раз (на другой карте, если она есть), пока не
     наберётся MIN_PLAY секунд. Место в раунде — по сумме за все дубли. Командные игры сами держат длину. */
  Party.prototype._takeSet = function (groups) {
    const S = this.set, d = this.def;
    if (!S || d.team || d.sets === false || this._skipping === 'between') return false;
    S.time += this.G ? this.G.time : 0;
    S.gain = new Map();
    let below = this.players.length;
    for (const g of groups) { below -= g.length; for (const p of g) { S.gain.set(p.id, below); S.pts.set(p.id, (S.pts.get(p.id) || 0) + below); } }
    S.last = groups;
    if (window.REPLAY) REPLAY.end();
    if (this._skipping || S.no >= MAX_SETS || S.time >= (MIN_PLAY[this.opts.length] || MIN_PLAY.normal)) return false;
    this._enter('set');
    return true;
  };
  // итог по всем дублям; при равной сумме выше тот, кто был выше в последнем
  Party.prototype._setsTotal = function (groups) {
    const S = this.set;
    if (!S || S.no < 2) return groups;
    const lastAt = new Map();
    groups.forEach((g, i) => g.forEach((p) => lastAt.set(p, i)));
    const key = (p) => (S.pts.get(p.id) || 0) * 100 - lastAt.get(p);
    const out = [];
    for (const p of this.players.slice().sort((a, b) => key(b) - key(a))) {
      const g = out[out.length - 1];
      if (g && key(g[0]) === key(p)) g.push(p); else out.push([p]);
    }
    return out;
  };
  Party.prototype._nextSet = function () {
    const S = this.set, maps = this.def.maps || [];
    this._destroyGame();
    S.no++;
    if (maps.length) {
      const fresh = maps.filter((m) => !S.maps.includes(m.id));
      this._map = (this.opts.map && maps.length ? this._map : pick(fresh.length ? fresh : maps).id);
      S.maps.push(this._map);
    }
    if (window.REPLAY) REPLAY.fresh();
    this._create();
    this._enter('setgo');
  };

  Party.prototype._enter = function (phase) {
    this.phase = phase;
    this.t = 0;
    if (phase === 'intro' || phase === 'vote' || phase === 'awards' || phase === 'final' || phase === 'setgo') {
      if (!this.curtain) {
        const single = phase === 'intro' && this.rounds === 1;
        const sub = !single && phase === 'intro' && this.def ? this.def.name : phase === 'vote' ? 'Выбираем игру' : '';
        this.curtain = { color: pick(JAMS), label: single ? (this.def && this.def.name) : this._curtainLabel(phase), sub };
      }
      this.curtain.out = true;   // занавес уже закрыл экран — теперь стекает вниз
      this.curtain.t = 0;
    }
    const d = this.def || {};
    const pad = d.pad || { layout: 'move' };
    if (phase === 'vote') {
      this._pad({
        layout: 'vote', phase: 'vote', title: 'Во что играем?', goal: 'Нажми на игру, в которую хочешь',
        options: this.voteOpts.map((o) => ({ name: o.def.name, map: o.map ? o.map.name : '', d3: o.def.dim === '3d' })),
      });
      this._sfx('whistle', { vol: 0.5 });
    } else if (phase === 'intro') {
      for (const p of this.players) { p.introReady = p._rdy = false; p._hold = null; }
      this._pad({ layout: pad.layout, a: pad.a, b: pad.b, hint: pad.hint, title: d.name, goal: d.goal, phase: 'intro' });
      this._sfx('select', { vol: 0.7 });
    } else if (phase === 'play') {
      this._pad({ layout: pad.layout, a: pad.a, b: pad.b, hint: pad.hint, title: d.name, goal: d.goal, phase: 'play' });
      this._sfx('go', { vol: 0.7 });
    } else if (phase === 'set') {
      this._pad({ layout: 'none', title: d.name, phase: 'results' });
      this._sfx('fanfare', { vol: 0.45 });
    } else if (phase === 'setgo') {
      this._pad({ layout: pad.layout, a: pad.a, b: pad.b, hint: pad.hint, title: d.name, goal: d.goal, phase: 'play' });
    } else if (phase === 'replay') {
      this._pad({ layout: 'none', title: 'Момент раунда', phase: 'results' });
      this._sfx('whoosh', { vol: 0.5, pitch: 0.6 });
    } else if (phase === 'results') {
      this._rowsShown = 0;
      this._pad({ layout: 'none', title: d.name, phase: 'results' });
      this._sfx('fanfare', { vol: 0.6 });
      for (const p of this.players) {
        if (p.bot || !this.h.sendTo) continue;
        this.h.sendTo(p.id, this._resultMsg(p));
      }
    } else if (phase === 'scores') {
      this._sfx('blip', { vol: 0.5 });
      // рейтинг: банки стоят по местам и переезжают со старых мест на новые
      const prev = this._rankOrder || this.players;
      const byOld = prev.filter((p) => this.players.includes(p));
      for (const p of this.players) if (!byOld.includes(p)) byOld.push(p);
      const from = byOld.slice().sort((a, b) => (b.total - b.lastPoints) - (a.total - a.lastPoints));
      const to = from.slice().sort((a, b) => b.total - a.total);
      from.forEach((p, i) => { p._rFrom = i; });
      let place = 1;
      to.forEach((p, i) => { p._rTo = i; if (i > 0 && p.total < to[i - 1].total) place = i + 1; p.rankPlace = place; });
      this._rankOrder = to;
    } else if (phase === 'awards') {
      this._pad({ layout: 'none', title: 'Награды вечеринки', phase: 'results' });
      this._sfx('whistle', { vol: 0.5 });
      this._awardShown = 0;
    } else if (phase === 'final') {
      this._pad({ layout: 'none', title: 'Итоги', phase: 'final' });
      this._sfx('fanfare', { vol: 0.8 });
      const order = this.players.slice().sort((a, b) => (b.total - a.total) || (b.stats.wins - a.stats.wins));
      this.finalOrder = order;
      let place = 1;
      order.forEach((p, i) => {
        if (i > 0 && p.total < order[i - 1].total) place = i + 1;
        p.finalPlace = place;
        if (!p.bot && this.h.sendTo) this.h.sendTo(p.id, { t: 'result', final: true, place, total: p.total, of: order.length, f: this._facts(p, true) });
      });
      this._photo();
      this.finalFx = window.FX ? FX.create() : null;
    }
  };

  // фото вечеринки (js/photo.js): телефоны рисуют его сами, отсюда — кто где стоял
  Party.prototype._photo = function () {
    const c = this.cup, aw = c ? (c.topFan ? [{ a: 'Лучший болельщик', n: c.topFan.name }] : []) : (this.awards || []).map((a) => ({ a: a.title, n: a.p.name }));
    const msg = { t: 'photo', cup: !!c, r: this.rounds, aw, who: this.finalOrder.map((p) => ({ n: p.name, l: p.look, p: p.finalPlace })) };
    this.snapped = false;
    for (const p of this.players) if (!p.bot && this.h.sendTo && this.h.sendTo(p.id, msg)) this.snapped = true;
  };

  // конец раунда: order — массив игроков или групп (ничьи) от лучшего к худшему
  Party.prototype._finishRound = function (order) {
    if (this.phase !== 'play') return;
    let groups = normalizeOrder(order, this.players);
    if (!this._sudden) {
      if (this._takeSet(groups)) return;
      groups = this._setsTotal(groups);
    }
    if (this.cup && this._cupTie(groups)) return;
    // командные игры: очки за место команды, а не за число людей в ней (победители 5, проигравшие 2, ничья — по 3)
    const team = !!(this.def && this.def.team);
    let place = 1;
    groups.forEach((g, gi) => {
      for (const p of g) {
        p.place = team ? gi + 1 : place;
        p.lastPoints = team ? (groups.length === 1 ? 3 : ((groups.length > 2 ? MANY_TEAM_POINTS : TEAM_POINTS)[gi] || 0)) : (POINTS[place - 1] || 0);
        p.total += p.lastPoints;
      }
      place += g.length;
    });
    this._tuneBots();
    this._applyTwist();
    this.ranking = groups;
    this._facted++;
    const lastPlace = groups.length > 1 ? groups[groups.length - 1] : [];
    for (const p of this.players) {
      if (p.out) p.stats.outs++;
      if (p.place === 1) p.stats.wins++;
      if (this.players.length > 2 && lastPlace.includes(p)) p.stats.lasts++;
    }
    if (window.REPLAY) REPLAY.end();
    const moment = window.REPLAY && !this._skipping && REPLAY.has() ? REPLAY.info() : null;
    if (moment) { this._moment = { len: REPLAY.length(), who: moment.who, text: momentText(moment) }; this._enter('replay'); } else this._enter('results');
  };

  // подпись к повтору: без «упал/упала» — мы не знаем, кто играет
  function momentText(m) {
    const n = m.who && m.who.name;
    if (!n) return pick(['Вот это было!', 'Ещё разок!', 'Кухня в восторге!']);
    if (m.kind === 'out') return pick([n + ' — плюх!', 'Пока-пока, ' + n + '!', 'Минус ' + n + '…', n + ' летит!']);
    if (m.kind === 'score') return pick(['Браво, ' + n + '!', n + ' в ударе!', 'Чистая работа, ' + n + '!']);
    return pick(['Вот это да, ' + n + '!', 'Смотрите, ' + n + '!', n + ' в самой гуще!']);   // толчок или удача — не знаем, поэтому нейтрально
  }

  /* ---------------- сюрприз раунда: меняет только очки, поэтому годится для любой игры ---------------- */
  const TWISTS = {
    gold: { name: 'Золотой раунд', note: 'очки ×2 всем', color: '#FFD23F' },
    chase: { name: 'Догоняшки', note: 'отстающим очки ×2', color: '#8EDB4F' },
    crown: { name: 'Охота на корону', note: 'обгони лидера и получи +2', color: '#FF8FA8' },
  };
  // последний раунд — всегда золотой, до конца есть за что бороться; в середине сюрприз бывает примерно через раз
  Party.prototype._pickTwist = function () {
    const was = this.twist;
    this.twist = null; this.twistFor = [];
    if (this.rounds < 3 || (this.opts && this.opts.twists === false) || this.players.length < 2) return;
    if (this.round === this.rounds) { this.twist = 'gold'; return; }
    if (this.round < 3 || was || Math.random() < 0.45) return;
    const totals = this.players.map((p) => p.total), top = Math.max(...totals), low = Math.min(...totals);
    if (top === low) return;
    const kind = Math.random() < 0.5 ? 'chase' : 'crown';
    this.twistFor = this.players.filter((p) => p.total === (kind === 'chase' ? low : top));
    if (this.twistFor.length > Math.max(1, this.players.length / 2)) { this.twistFor = []; return; }
    this.twist = kind;
  };
  Party.prototype._applyTwist = function () {
    const lead = this.twist === 'crown' ? Math.min(...this.twistFor.map((p) => p.place)) : 0;
    for (const p of this.players) {
      p.bonus = this.twist === 'gold' ? p.lastPoints
        : this.twist === 'chase' && this.twistFor.includes(p) ? p.lastPoints
        : this.twist === 'crown' && !this.twistFor.includes(p) && p.place < lead ? 2 : 0;
      p.lastPoints += p.bonus; p.total += p.bonus;
    }
  };
  Party.prototype._drawTwist = function (ctx, x, y, t) {
    const T0 = TWISTS[this.twist], k = popEase((t - 0.7) / 0.4);
    if (!T0 || k <= 0) return;
    const who = this.twistFor.slice(0, 4), text = T0.name + ': ' + T0.note;
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(0.012 + Math.sin(this.time * 3) * 0.006);
    ctx.font = '28px "Dela Gothic One", sans-serif';
    const pw = who.length ? who.length * 46 + 8 : 0, w = ctx.measureText(text).width + 56 + pw;
    draw.panel(ctx, -w / 2, -29, w, 58, { r: 18, fill: T0.color, lw: 4 });
    draw.text(ctx, text, -w / 2 + 28, 2, { size: 28, align: 'left' });
    who.forEach((p, i) => draw.portrait(ctx, p.look, w / 2 - pw + i * 46 + 14, 0, 42, this.time + i));
    ctx.restore();
  };

  function normalizeOrder(order, players) {
    let groups;
    if (!order) {
      // по очкам, потом кто дольше продержался
      const sorted = players.slice().sort((a, b) => (b.score - a.score) || (b.outAt - a.outAt));
      groups = [];
      for (const p of sorted) {
        const last = groups[groups.length - 1];
        if (last && last[0].score === p.score && last[0].outAt === p.outAt) last.push(p); else groups.push([p]);
      }
    } else {
      groups = order.map((g) => (Array.isArray(g) ? g : [g])).filter((g) => g.length);
      const seen = new Set(groups.flat());
      const rest = players.filter((p) => !seen.has(p));
      if (rest.length) groups.push(rest);
    }
    return groups;
  }

  Party.prototype.update = function (dt) {
    if (!this.active) return;
    this.t += dt;
    this.time += dt;
    const G = this.G;
    // отложил телефон — за него играет бот, пока не тронет пульт
    if (this.phase === 'play' && this.opts.afk !== false) {
      for (const p of this.players) {
        if (p.bot || p.offline || p.out) continue;
        const i = p.inp;
        p.idleT = i.a || i.b || Math.abs(i.x) + Math.abs(i.y) > 0.2 ? 0 : (p.idleT || 0) + dt;
        if (p.idleT > AFK_AFTER) {
          p.afk = true; p.offline = true;
          if (this.h.sendTo) this.h.sendTo(p.id, { t: 'toast', text: 'Ты тут? Пока за тебя играет бот. Тронь пульт — и вернёшься' });
        }
      }
    }
    if (this.phase === 'vote') {
      if (this.voteWin < 0) {
        for (const p of this.players) {
          if (p.bot || p.offline) {
            if (!this.votes.has(p.id) && this.t >= p._vt) this.vote(p.id, (Math.random() * this.voteOpts.length) | 0);
            continue;
          }
          // один шаг на одно отклонение стика; дрожание у порога не листает
          const x = p.inp.x, n = this.voteOpts.length;
          if (p._vx && Math.abs(x) < 0.35) p._vx = 0;
          if (!p._vx && Math.abs(x) >= 0.7 && Math.abs(x) > Math.abs(p.inp.y) * 1.4) {
            p._vx = x > 0 ? 1 : -1;
            p._vc = clamp(p._vc + p._vx, 0, n - 1);
            this._sfx('blip', { vol: 0.3 });
          }
          if (p.inp.aPressed && this.t > 0.6) this.vote(p.id, p._vc);
        }
        const all = this.players.every((p) => this.votes.has(p.id));
        if ((all && this.t > 1.2) || this.t >= T.vote) this._resolveVote();
      } else {
        this._curtainIn(this.voteEnd - this.t, 'intro');
        if (this.t >= this.voteEnd) this._nextRound();
      }
    } else if (this.phase === 'intro') {
      this._tickDemo(dt);
      // прочитал правила — жми «А»; все готовы — сразу начинаем
      if (this.t > T.readMin && T.intro - this.t > CUR_IN) {
        for (const p of this.players) {
          if (!p.bot && !p.offline && !p.introReady && p._rdy) { p.introReady = true; this._sfx('pop', { vol: 0.5 }); }
          p._rdy = false;
        }
        const hs = this.players.filter((p) => !p.bot && !p.offline);
        if (hs.length && hs.every((p) => p.introReady)) this.t = T.intro - CUR_IN;
      }
      this._curtainIn(T.intro - this.t, 'setgo');
      if (this.t >= T.intro) this._startReal();
    } else if (this.phase === 'play') {
      G._tick(dt, true);
      for (const p of this.players) {
        if (p.inp.aPressed || p.inp.bPressed) p.stats.taps++;
        const b = p.body;
        if (b && !p.out) {
          const sp = Math.hypot(b.vx || 0, b.vy || 0);
          if (sp < 4000) p.stats.dist += sp * dt;
          if (b.grounded === false && !G.w?.topDown) p.stats.air += dt;
        }
      }
      if (G.left <= 0 && this.phase === 'play') {
        try { if (this.game.timeUp) this.game.timeUp(); } catch (e) { console.error(e); }
        if (this.phase === 'play') this._finishRound(null);
      }
    } else if (this.phase === 'set') {
      if (G) { G.frozen = true; G._tick(dt, false); }
      this._curtainIn(T.set - this.t, 'setgo');
      if (this.t >= T.set) this._nextSet();
    } else if (this.phase === 'setgo') {
      if (G) { G.frozen = true; G._tick(dt, false); }
      if (this.t >= T.setgo) { this.G.frozen = false; this._enter('play'); }
    } else if (this.phase === 'replay') {
      if (this.t >= TV_IN + this._moment.len + TV_OUT) this._enter('results');
    } else if (this.phase === 'results') {
      if (G) { G.frozen = true; G._tick(dt, false); }
      const nRows = (this.ranking || []).flat().length;
      const shown = clamp(Math.floor((this.t - 0.35) / 0.14) + 1, 0, nRows);
      if (shown > (this._rowsShown || 0)) { this._sfx('pop', { vol: 0.35, pitch: 1.4 - shown * 0.06 }); }
      this._rowsShown = shown;
      if (this.t >= T.results) this._enter('scores');
    } else if (this.phase === 'scores') {
      for (const p of this.players) p.shownTotal += (p.total - p.shownTotal) * Math.min(1, dt * 4);
      const nextPh = this.round < this.rounds ? (this.voting ? 'vote' : 'intro') : (this.rounds >= 2 ? 'awards' : 'final');
      this._curtainIn(T.scores - this.t, nextPh);
      if (this.t >= T.scores) { for (const p of this.players) p.shownTotal = p.total; this._advance(); }
    } else if (this.phase === 'awards') {
      const n = this.awards.length;
      const shown = Math.min(n, Math.floor((this.t - 0.5) / T.award) + 1);
      if (this.t > 0.5 && shown > this._awardShown) { this._awardShown = shown; this._sfx('coin', { vol: 0.7, pitch: 1 + shown * 0.08 }); }
      this._curtainIn(0.5 + n * T.award + 2.2 - this.t, 'final');
      if (this.t >= 0.5 + n * T.award + 2.2) this._enter('final');
    } else if (this.phase === 'final') {
      if (this.snapped && this.t >= 3.6 && this.t - dt < 3.6) { this._sfx('tick', { vol: 0.8 }); setTimeout(() => this._sfx('clunk', { vol: 0.35 }), 70); }
      if (this.finalFx) {
        if (this.t < 5 && Math.random() < dt * 6) this.finalFx.burst('confetti', rand(200, 1400), -20, { n: 20, power: 1 });
        this.finalFx.update(dt);
      }
      if (this.t >= T.final) { this.stop(); if (this.h.onEnd) this.h.onEnd(); }
    }
    if (this.cup) this._updateCup(dt);
    if (this.curtain) {
      this.curtain.t += dt;
      if (this.curtain.out && this.curtain.t > CUR_HOLD + CUR_OUT) this.curtain = null;
    }
    // нажатия «за кадр» сбрасываем
    for (const p of this.players) { p.inp.aPressed = false; p.inp.bPressed = false; }
  };

  Party.prototype._tickDemo = function (dt) {
    const D = this._demo, G = this.G;
    if (!D || !G) return;
    // пока экран закрыт вареньем, проматываем раскачку: показ открывается уже в деле
    const n = this.t < CUR_HOLD + 0.35 ? 4 : 1;
    for (let i = 0; i < n; i++) {
      if (!D.over && G.left <= 0) D.over = true;
      G.frozen = D.over;
      this._demoing = true;
      try { this.G._tick(dt, !D.over); } finally { this._demoing = false; }
      for (const p of this.players) { p.inp.aPressed = false; p.inp.bPressed = false; }
    }
    // показ доиграли раньше, чем дочитали: плоскую игру пускаем снова, 3D замирает на победителе
    if (D.over && (D.again += dt) > 1.8 && !G.three && T.intro - this.t > 3) { D.over = false; D.again = 0; this._destroyGame(); this.clearInputs(); this._create(); this.G.frozen = false; }
  };

  Party.prototype.draw = function (ctx) {
    if (!this.active) return;
    const ph = this.phase, demo = ph === 'intro';
    const inGame = (ph === 'intro' || ph === 'play' || ph === 'results' || ph === 'set' || ph === 'setgo' || ph === 'sudden') && this.game;
    const is3d = !!(inGame && this.def && this.def.dim === '3d' && this.G && this.G._scene);
    if (window.STAGE3D) {
      STAGE3D.show(is3d);
      STAGE3D.window = is3d && demo ? DEMO : null;
      if (is3d) STAGE3D.render(this.G._scene, this.G._camera);
    }
    if (demo) {
      ctx.save(); ctx.translate(DEMO.x, DEMO.y); ctx.scale(DEMO.w / VW, DEMO.w / VW);
      ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.clip();
      if (!is3d) { const b = demoBack(); if (b) ctx.drawImage(b, 0, 0, VW, VH); }
    }
    if (inGame) {
      if (window.BACKDROP) BACKDROP.gameGarland(ctx, performance.now() / 1000);   // под счётом и табличками
      try { if (this.game.draw) this.game.draw(ctx); else if (!is3d) this.G.drawJellies(ctx); } catch (e) { console.error(e); }
      if (this.G && this.G.fx) this.G.fx.draw(ctx);
      if (this.G) this.G._drawPopups(ctx);
      if (demo) this._drawStatus(ctx);
      if (ph === 'play' && window.REPLAY) REPLAY.grab(Math.min(0.1, Math.max(0, this.t - (this._grabT > this.t ? 0 : this._grabT || 0))), ctx, is3d ? STAGE3D.canvas : null);
    }
    if (demo) ctx.restore();
    this._grabT = ph === 'play' ? this.t : 0;
    if (ph === 'play') this._drawHud(ctx);
    if (ph === 'vote') this._drawVote(ctx);
    // счёт, цифры отсчёта и плёнку повтора готовим под шторкой, а не на первом кадре игры
    if (ph === 'setgo' && this.t < 0.08 && this.curtain) {
      this._drawHud(ctx);
      if (window.REPLAY && REPLAY.prepare) REPLAY.prepare(ctx, is3d ? STAGE3D.canvas : null);
    }
    if (ph === 'intro') this._drawIntro(ctx);
    if (ph === 'set') this._drawSet(ctx);
    if (ph === 'setgo') this._drawSetGo(ctx);
    if (ph === 'replay') this._drawReplay(ctx);
    if (ph === 'results') this._drawResults(ctx);
    if (ph === 'scores') this._drawScores(ctx);
    if (ph === 'awards') this._drawAwards(ctx);
    if (ph === 'final') this._drawFinal(ctx);
    if (this.cup) this._drawCup(ctx);
    if (this.curtain) this._drawCurtain(ctx);
  };

  /* ---------------- занавес из варенья ---------------- */
  Party.prototype._drawCurtain = function (ctx) {
    const c = this.curtain;
    let top, bot;
    if (!c.out) {
      const p = ease(clamp(c.t / CUR_IN, 0, 1));
      top = -700; bot = -80 + p * (VH + 260);
    } else {
      const p = ease(clamp((c.t - CUR_HOLD) / CUR_OUT, 0, 1));
      top = -60 + p * (VH + 260); bot = VH + 700;
    }
    const tm = this.time;
    const wave = (x, ph) => Math.sin(x * 0.011 + tm * 5 + ph) * 14 + Math.sin(x * 0.027 - tm * 3 + ph) * 7;
    ctx.save();
    // тело занавеса с волнистыми краями и каплями снизу
    ctx.beginPath();
    ctx.moveTo(-420, top);
    for (let x = -420; x <= VW + 420; x += 40) ctx.lineTo(x, top + wave(x, 1));
    ctx.lineTo(VW + 420, bot);
    for (let x = VW + 420; x >= -420; x -= 40) ctx.lineTo(x, bot + wave(x, 2));
    ctx.closePath();
    ctx.fillStyle = c.color; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
    // капли, которые тянутся с нижнего края
    if (bot < VH + 100) {
      for (let i = 0; i < 9; i++) {
        const x = 80 + i * 180 + Math.sin(i * 7.3) * 40;
        const len = 30 + (Math.sin(i * 3.1 + tm * 2) * 0.5 + 0.5) * 70;
        const y = bot + wave(x, 2) - 6;
        ctx.beginPath();
        ctx.moveTo(x - 18, y);
        ctx.quadraticCurveTo(x - 16, y + len * 0.7, x, y + len);
        ctx.quadraticCurveTo(x + 16, y + len * 0.7, x + 18, y);
        ctx.closePath();
        ctx.fillStyle = c.color; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(x - 5, y + len * 0.55, 4, 8, -0.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
      }
      // перекрыть стыки капель с краем
      ctx.beginPath();
      for (let x = -420; x <= VW + 420; x += 40) ctx.lineTo(x, bot + wave(x, 2) - 4);
      ctx.lineTo(VW + 420, bot - 40); ctx.lineTo(-420, bot - 40); ctx.closePath();
      ctx.fillStyle = c.color; ctx.fill();
    }
    // блики-полоски, как на глянцевом варенье
    ctx.globalAlpha = 0.22; ctx.fillStyle = '#FFF';
    for (let i = 0; i < 4; i++) {
      const x = 140 + i * 400, y0 = Math.max(top + 40, -100), y1 = Math.min(bot - 40, VH + 100);
      if (y1 > y0) { draw.rr(ctx, x, y0, 22, y1 - y0, 11); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    // надпись видна только на варенье
    if (c.label) {
      ctx.beginPath(); ctx.rect(-420, top + 20, VW + 840, Math.max(0, bot - top - 40)); ctx.clip();
      const k = c.out ? 1 : popEase((c.t - CUR_IN * 0.4) / 0.35);
      if (k > 0) {
        ctx.translate(VW / 2, VH / 2 - (c.sub ? 30 : 0)); ctx.scale(k, k); ctx.rotate(-0.03);
        draw.text(ctx, c.label, 0, 0, { size: 96, color: '#FFF8E7', outline: 16 });
        if (c.sub) draw.text(ctx, c.sub, 0, 92, { size: 46, font: 'hand', color: '#FFF8E7', outline: 10 });
      }
    }
    ctx.restore();
  };

  /* ---------------- шуточные награды ---------------- */
  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    const w = m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
    return n + ' ' + w;
  }

  const AWARDS = [
    { id: 'taps', title: 'Кнопкодав', color: '#FF4F79', min: 30, pick: 'max', note: (s) => plural(s.taps, 'нажатие', 'нажатия', 'нажатий') + ' за вечер' },
    { id: 'dist', title: 'Непоседа', color: '#4D6BFE', min: 1500, pick: 'max', note: (s) => Math.round(s.dist / 100) + ' м пробежки по скатерти' },
    { id: 'air', title: 'Летучее желе', color: '#2EC4B6', min: 4, pick: 'max', note: (s) => Math.round(s.air) + ' с в полёте' },
    { id: 'outs', title: 'Ныряльщик в варенье', color: '#D7263D', min: 2, pick: 'max', note: (s) => plural(s.outs, 'раз', 'раза', 'раз') + ' за край поля' },
    { id: 'wins', title: 'Король раундов', color: '#FFD23F', min: 2, pick: 'max', note: (s) => plural(s.wins, 'победа', 'победы', 'побед') + ' в раундах' },
    { id: 'lasts', title: 'Утешительная вишенка', color: '#8EDB4F', min: 2, pick: 'max', note: (s) => plural(s.lasts, 'раз', 'раза', 'раз') + ' последний, но с улыбкой' },
    { id: 'taps', key: 'calm', title: 'Дзен-желе', color: '#B48BE0', min: 0, pick: 'min', note: (s) => 'всего ' + plural(s.taps, 'нажатие', 'нажатия', 'нажатий') + '. Само спокойствие' },
  ];

  function pickAwards(players) {
    const used = new Set();
    const out = [];
    for (const a of shuffle(AWARDS)) {
      if (out.length >= Math.min(3, players.length)) break;
      const cand = players.filter((p) => !used.has(p));
      if (!cand.length) break;
      const val = (p) => p.stats[a.id];
      const best = a.pick === 'max' ? Math.max(...cand.map(val)) : Math.min(...cand.map(val));
      if (a.pick === 'max' && best < a.min) continue;
      const top = cand.filter((p) => val(p) === best);
      if (a.pick === 'min' && (top.length > 1 || best > 0.5 * Math.max(...players.map(val)))) continue;   // «самый спокойный» — один и заметно спокойнее всех
      const human = top.find((p) => !p.bot);
      const who = human || top[0];
      used.add(who);
      out.push({ title: a.title, color: a.color, note: a.note(who.stats), p: who });
    }
    return out;
  }

  Party.prototype._drawAwards = function (ctx) {
    const list = this.awards || [];
    ctx.fillStyle = 'rgba(43,26,61,0.2)'; ctx.fillRect(-400, -400, VW + 800, VH + 800);
    draw.table(ctx, 820);
    const k0 = popEase(this.t / 0.4);
    ctx.save(); ctx.translate(VW / 2, 130); ctx.scale(k0, k0);
    draw.text(ctx, 'Награды вечеринки', 0, 0, { size: 60, color: '#FFE14D', outline: 12 });
    ctx.restore();
    const n = list.length, cw = 400, gap = 56;
    const x0 = VW / 2 - (n * cw + (n - 1) * gap) / 2;
    list.forEach((a, i) => {
      const k = popEase((this.t - 0.5 - i * T.award) / 0.45);
      if (k <= 0) return;
      const cx = x0 + i * (cw + gap) + cw / 2, cy = 500;
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(k, k); ctx.rotate((i % 2 ? 1 : -1) * 0.025);
      draw.panel(ctx, -cw / 2, -230, cw, 470, { r: 24, fill: PAPER, lw: 5 });
      // лента-медаль
      ctx.fillStyle = a.color;
      draw.rr(ctx, -cw / 2 + 18, -214, cw - 36, 70, 14); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      let ts = 34;
      ctx.font = ts + 'px "Dela Gothic One", sans-serif';
      const tw = ctx.measureText(a.title).width + 16;
      if (tw > cw - 56) ts = Math.max(20, Math.floor(ts * (cw - 56) / tw));
      draw.text(ctx, a.title, 0, -168, { size: ts, color: '#FFF', outline: 8 });
      const bob = Math.sin(this.time * 4 + i) * 6;
      draw.portrait(ctx, a.p.look, 0, -20 + bob, 170, this.time + i);
      draw.text(ctx, a.p.name, 0, 120, { size: 40, font: 'hand' });
      wrapCenter(ctx, a.note, 0, 168, cw - 50, 32, { size: 26, font: 'hand', color: '#5D4E6D' });
      ctx.restore();
    });
  };

  // перевод до переноса строк, иначе кусочки не узнать (js/lang.js)
  const tr = (s) => (window.LANG ? LANG.t(String(s)) : String(s)), kept = (s) => (window.LANG ? LANG.keep(s) : s), hold = (v) => { if (window.LANG) LANG.off = v; };
  function wrapCenter(ctx, str, x, y, maxW, lh, o) {
    ctx.font = (o.size || 30) + 'px ' + (o.font === 'hand' ? 'Pangolin, cursive' : '"Dela Gothic One", sans-serif');
    const words = tr(str).split(' ');
    hold(true);
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    lines.forEach((l, i) => draw.text(ctx, l, x, y + i * lh, Object.assign({ align: 'center' }, o)));
    hold(false);
  }

  /* ---------------- HUD и заставки ---------------- */
  Party.prototype._drawHud = function (ctx) {
    const G = this.G, d = this.def;
    // таймер — полоска варенья
    if (!d.noTimer && d.time) {
      const w = 560, h = 44, x = VW / 2 - w / 2 + 40, y = 16;
      const sec = Math.ceil(G.left), hurry = G.left <= 10;
      draw.panel(ctx, x, y, w, h, { r: 22, fill: '#FFF', lw: 4, shadow: true });
      const k = clamp(G.left / d.time, 0, 1);
      if (k > 0.01) { draw.rr(ctx, x + 5, y + 5, (w - 10) * k, h - 10, 17); ctx.fillStyle = hurry ? CLOTH : '#FF6F91'; ctx.fill(); }
      draw.text(ctx, 'осталось ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'), x + w / 2, y + h / 2 + 1, { size: 26, color: '#FFF', outline: 6, font: 'hand' });
      // секундомер слева — крупная цифра, в конце пульсирует
      const cx = x - 46, cy = y + h / 2;
      const pulse = hurry ? 1 + Math.max(0, 0.18 - (sec - G.left) * 0.4) : 1;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(pulse, pulse);
      ctx.fillStyle = INK; draw.rr(ctx, -9, -44, 18, 12, 4); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fillStyle = hurry ? '#FFE14D' : '#FFF'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.closePath();
      ctx.fillStyle = hurry ? 'rgba(215,38,61,0.25)' : 'rgba(255,111,145,0.25)'; ctx.fill();
      draw.text(ctx, String(sec), 0, 2, { size: sec >= 100 ? 26 : 32, color: hurry ? CLOTH : INK });
      ctx.restore();
      if (hurry && sec !== this._hurrySec && sec > 0) { this._hurrySec = sec; this._sfx('tick', { vol: 0.35, pitch: 1.3 }); }
    }
    // раунд
    const rl = this._roundLabel(this.round) + (this.set && this.set.no > 1 ? ', дубль ' + this.set.no : '');
    ctx.font = '22px Pangolin, cursive';
    draw.panel(ctx, 16, 18, ctx.measureText(rl).width + 32, 40, { r: 12, fill: '#FFF8E7', lw: 3, shadow: false });
    draw.text(ctx, rl, 32, 39, { size: 22, align: 'left', font: 'hand' });
    this._drawStatus(ctx);
    // очки игроков снизу, если игра на очки
    if (d.showScores) {
      const n = this.players.length, cw = Math.min(180, 1136 / n);
      const x0 = 1016 - (cw * n) / 2;   // правее кнопок «Пауза» и «Пропустить»
      this.players.forEach((p, i) => {
        const x = x0 + i * cw;
        draw.panel(ctx, x + 6, VH - 62, cw - 12, 50, { r: 12, fill: '#FFF', lw: 3, shadow: false });
        draw.portrait(ctx, p.look, x + 34, VH - 37, 36, this.time);
        draw.text(ctx, String(p.score), x + cw - (cw > 160 ? 30 : 22), VH - 36, { size: 28, align: 'right' });
      });
    }
  };
  Party.prototype._drawStatus = function (ctx) {
    const G = this.G;
    if (G && G.statusText) {
      ctx.font = '30px Pangolin, cursive';
      const tw = ctx.measureText(G.statusText).width + 48;
      draw.panel(ctx, VW / 2 - tw / 2, 74, tw, 50, { r: 12, fill: BUTTER, lw: 3 });
      draw.text(ctx, G.statusText, VW / 2, 100, { size: 30, font: 'hand' });
    }
  };

  /* ---------------- перед игрой: показ в телевизоре, под ним правила ---------------- */
  const DEMO = { x: 360, y: 46, w: 880, h: 495 };
  let backPic = null, backKey = '', clothPat = null;
  function demoBack() {   // стена кухни за плоской игрой — та же, что на большом экране, только в размер окна
    const B = window.BACKDROP;
    if (!B || !B.render) return null;
    const key = String(B.season);
    if (backKey !== key) { backKey = key; try { backPic = B.render(VW, VH, 0.62); } catch (e) { backPic = null; } }
    return backPic;
  }
  function cloth(ctx) {
    if (clothPat) return clothPat;
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const q = c.getContext('2d');
    q.fillStyle = '#FFF1D6'; q.fillRect(0, 0, 96, 96);
    q.fillStyle = 'rgba(255,111,145,0.2)'; q.fillRect(0, 0, 48, 96); q.fillRect(0, 0, 96, 48);
    return (clothPat = ctx.createPattern(c, 'repeat'));
  }
  // строки текста, ужатого до ширины и числа строк
  function fitLines(ctx, str, maxW, maxH, size, min, lhK) {
    const all = tr(str || '').split(' · ');
    hold(true);
    for (let s = size; ; s--) {
      ctx.font = s + 'px Pangolin, cursive';
      const lines = [];
      for (const part of all) {   // каждая кнопка — с новой строки
        let line = '';
        for (const w of part.split(' ')) {
          const test = line ? line + ' ' + w : w;
          if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
        }
        if (line) lines.push(line);
      }
      if (lines.length * s * lhK <= maxH || s <= min) hold(false);
      if (lines.length * s * lhK <= maxH || s <= min) return { lines, size: s, lh: s * lhK };
    }
  }
  function drawLines(ctx, f, x, y, color) { f.lines.forEach((l, i) => draw.text(ctx, kept(l), x, y + f.lh * (i + 0.5), { size: f.size, font: 'hand', align: 'left', color })); }

  Party.prototype._drawIntro = function (ctx) {
    const d = this.def, t = Math.max(0, this.t - 0.55), D = DEMO;   // карточка выпрыгивает, когда варенье стекло
    // скатерть с вырезом под экран
    ctx.beginPath(); ctx.rect(-500, -500, VW + 1000, VH + 1000); ctx.roundRect ? ctx.roundRect(D.x, D.y, D.w, D.h, 26) : ctx.rect(D.x, D.y, D.w, D.h);
    ctx.fillStyle = cloth(ctx); ctx.fill('evenodd');
    // телевизор: рамка поверх края картинки
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      const wag = Math.sin(this.time * 2 + s) * 3;
      ctx.beginPath(); ctx.moveTo(VW / 2 + s * 24, 24); ctx.lineTo(VW / 2 + s * 100, -36 + wag);
      ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = '#CFC7DA'; ctx.stroke();
    }
    draw.rr(ctx, D.x - 13, D.y - 13, D.w + 26, D.h + 26, 38); ctx.lineWidth = 34; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 24; ctx.strokeStyle = '#FF8A5C'; ctx.stroke();
    draw.rr(ctx, D.x, D.y, D.w, D.h, 26); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.font = '22px "Dela Gothic One", sans-serif';
    const tagW = ctx.measureText('Как играют').width;
    draw.panel(ctx, D.x + 18, 6, tagW + 62, 44, { r: 13, lw: 3.5, shadow: false });
    if ((this.time * 1.4 % 1) < 0.6) { ctx.beginPath(); ctx.arc(D.x + 42, 28, 8, 0, Math.PI * 2); ctx.fillStyle = CLOTH; ctx.fill(); }
    draw.text(ctx, 'Как играют', D.x + 64 + tagW / 2, 29, { size: 22 });

    // слева — какой раунд и карта, справа — пульт
    const note = (x, y, w, h, rot, delay, fn) => {
      const k = popEase((t - delay) / 0.4); if (k <= 0) return;
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(rot); draw.panel(ctx, -w / 2, -h / 2, w, h, { r: 18, fill: PAPER, lw: 4 }); fn(w, h); ctx.restore();
    };
    const map = d.maps && this.G && d.maps.find((m) => m.id === this.G.map), rows = [[this._roundLabel(this.round), INK]];
    if (map) rows.push(['Карта: ' + map.name, CLOTH]);
    if (d.team) rows.push(['Игра командами', '#1E9E8F']);
    note(172, 150, 292, 44 + rows.length * 46, -0.03, 0.1, (w, h) => rows.forEach((r, i) => {
      const f = fitLines(ctx, r[0], 4000, 99, 28, 28, 1);
      ctx.font = '28px Pangolin, cursive';
      const s = Math.min(28, 28 * (w - 36) / Math.max(1, ctx.measureText(f.lines[0]).width));
      draw.text(ctx, r[0], 0, -h / 2 + 45 + i * 46, { size: s, font: 'hand', color: r[1] });
    }));
    if (d.dim === '3d') note(120, 330, 104, 70, 0.06, 0.2, () => draw.text(ctx, '3D', 0, 2, { size: 38, color: '#1E9E8F' }));
    const pk = popEase((t - 0.2) / 0.4);
    if (pk > 0) { ctx.save(); ctx.translate(1430, 210); ctx.rotate(0.05 + Math.sin(this.time * 2) * 0.02); draw.pad(ctx, (d.pad && d.pad.layout) || 'move', 0, 0, 1.45 * pk); ctx.restore(); }

    // карточка с правилами: слева цель, справа кнопки
    const k = popEase(t / 0.45), CY = 690, CH = 224;
    ctx.save(); ctx.translate(VW / 2, CY); ctx.scale(k, k);
    draw.panel(ctx, -720, -CH / 2, 1440, CH, { r: 26, fill: PAPER, lw: 5 });
    ctx.strokeStyle = 'rgba(77,107,254,0.2)'; ctx.lineWidth = 3; ctx.setLineDash([4, 12]); ctx.beginPath(); ctx.moveTo(124, -CH / 2 + 26); ctx.lineTo(124, CH / 2 - 26); ctx.stroke(); ctx.setLineDash([]);
    let ns = 50;
    ctx.font = ns + 'px "Dela Gothic One", sans-serif';
    const nw = ctx.measureText(d.name).width;
    if (nw > 770) ns = Math.floor(ns * 770 / nw);
    draw.text(ctx, d.name, -686, -CH / 2 + 46, { size: ns, align: 'left' });
    drawLines(ctx, fitLines(ctx, d.goal, 780, 128, 34, 22, 1.18), -686, -CH / 2 + 82);
    drawLines(ctx, fitLines(ctx, d.controls, 530, CH - 40, 32, 17, 1.18), 154, -CH / 2 + 22, '#5D4E6D');
    ctx.restore();
    if (this.twist) this._drawTwist(ctx, VW / 2, 562, t);
    // кто прочитал правила
    const left = T.intro - this.t, a = clamp((t - 0.6) / 0.4, 0, 1);
    if (left > CUR_IN && a > 0) {
      const hs = this.players.filter((p) => !p.bot && !p.offline), n = hs.length, x0 = 452, w = 1108;   // правее кнопок «Пауза» и «Пропустить»
      ctx.globalAlpha = a;
      draw.panel(ctx, x0, 822, w, 66, { r: 20, fill: BUTTER, lw: 4, shadow: false });
      draw.text(ctx, 'Всё понятно? Жми «А»! Старт через ' + Math.ceil(left - CUR_IN) + ' с', x0 + 26, 856, { size: 28, font: 'hand', align: 'left' });
      const gap = Math.min(62, 470 / Math.max(1, n));
      hs.forEach((p, i) => {
        const x = x0 + w - 40 - (n - 1 - i) * gap, y = 854;
        ctx.globalAlpha = a * (p.introReady ? 1 : 0.4);
        draw.portrait(ctx, p.look, x, y, 48, this.time + i);
        if (p.introReady) {
          ctx.beginPath(); ctx.arc(x + 17, y + 14, 12, 0, Math.PI * 2); ctx.fillStyle = MINT; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x + 11, y + 14); ctx.lineTo(x + 16, y + 19); ctx.lineTo(x + 24, y + 9); ctx.lineWidth = 4; ctx.strokeStyle = '#FFF'; ctx.stroke();
        }
      });
      ctx.globalAlpha = 1;
    }
  };


  /* ---------------- картинки игр: img/games/<id>[-<карта>].webp ----------------
     thumb(id, map) → готовая картинка или null (ещё грузится либо её нет). */
  const THUMBS = new Map();
  function thumb(id, map) {
    if (typeof Image === 'undefined') return null;   // прогон без браузера
    const key = map ? id + '-' + map : id;
    let t = THUMBS.get(key);
    if (!t) {
      THUMBS.set(key, t = { img: new Image(), ok: false });
      t.img.onload = () => { t.ok = true; };
      t.img.src = 'img/games/' + key + '.webp?v=' + THUMB_V;
    }
    return t.ok ? t.img : map ? thumb(id) : null;
  }
  const THUMB_V = ((document.currentScript && document.currentScript.src.match(/v=(\d+)/)) || [0, '0'])[1];

  Party.prototype._drawVote = function (ctx) {
    const opts = this.voteOpts || [], n = opts.length, t = this.t;
    ctx.fillStyle = 'rgba(43,26,61,0.45)'; ctx.fillRect(-400, -400, VW + 800, VH + 800);
    const done = this.voteWin >= 0;
    draw.text(ctx, done ? 'Играем!' : 'Во что играем дальше?', VW / 2, 92, { size: 58, color: '#FFE14D', outline: 12 });
    draw.text(ctx, 'Раунд ' + (this.round + 1) + ' из ' + this.rounds, VW / 2, 148, { size: 28, font: 'hand', color: '#FFF', outline: 6 });
    const cw = 430, chh = 470, gap = 40;
    const x0 = VW / 2 - (n * cw + (n - 1) * gap) / 2;
    const cy = 200;
    opts.forEach((o, i) => {
      const d = o.def, x = x0 + i * (cw + gap);
      const appear = popEase((t - 0.5 - i * 0.12) / 0.4);
      if (appear <= 0) return;
      const win = done && i === this.voteWin, lose = done && !win;
      ctx.save();
      ctx.translate(x + cw / 2, cy + chh / 2);
      const sc = appear * (win ? 1 + 0.06 * ease((t - (this.voteEnd - T.voteShow)) / 0.3) : 1);
      ctx.scale(sc, sc); ctx.rotate((i - (n - 1) / 2) * 0.012);
      ctx.globalAlpha = lose ? 0.35 : 1;
      draw.panel(ctx, -cw / 2, -chh / 2, cw, chh, { r: 24, fill: win ? BUTTER : PAPER, lw: win ? 6 : 4 });
      const pic = thumb(d.id, o.map && o.map.id), ph = Math.round((cw - 28) * 9 / 16);
      if (pic) {
        ctx.save(); draw.rr(ctx, -cw / 2 + 14, -chh / 2 + 14, cw - 28, ph, 14); ctx.clip();
        const z = win ? 1.06 : 1;   // выбранная карточка чуть «наезжает»
        ctx.drawImage(pic, -(cw - 28) / 2 * z, -chh / 2 + 14 + ph / 2 - ph / 2 * z, (cw - 28) * z, ph * z);
        ctx.restore();
        draw.rr(ctx, -cw / 2 + 14, -chh / 2 + 14, cw - 28, ph, 14); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      }
      // номер-магнит
      ctx.beginPath(); ctx.arc(-cw / 2 + 34, -chh / 2 + 34, 22, 0, Math.PI * 2); ctx.fillStyle = JAMS[i % JAMS.length]; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      draw.text(ctx, String(i + 1), -cw / 2 + 34, -chh / 2 + 36, { size: 22, color: '#FFF', outline: 5 });
      if (d.dim === '3d') {
        ctx.fillStyle = MINT; draw.rr(ctx, cw / 2 - 74, -chh / 2 + 18, 56, 32, 10); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
        draw.text(ctx, '3D', cw / 2 - 46, -chh / 2 + 35, { size: 19, color: '#FFF' });
      }
      let ns = 36;
      ctx.font = ns + 'px "Dela Gothic One", sans-serif';
      const nw = ctx.measureText(d.name).width;
      if (nw > cw - 60) ns = Math.max(22, Math.floor(ns * (cw - 60) / nw));
      draw.text(ctx, d.name, 0, -chh / 2 + (pic ? ph + 46 : 96), { size: pic ? Math.min(ns, 32) : ns });
      if (o.map) draw.text(ctx, 'Карта: ' + o.map.name, 0, -chh / 2 + (pic ? ph + 82 : 140), { size: pic ? 23 : 26, font: 'hand', color: CLOTH });
      if (!pic) draw.pad(ctx, (d.pad && d.pad.layout) || 'move', 0, o.map ? 4 : -10, o.map ? 0.68 : 0.8);
      ctx.save();
      ctx.translate(-cw / 2 + 28, 0);
      draw.wrap(ctx, d.goal || '', 0, pic ? -chh / 2 + ph + (o.map ? 116 : 90) : 96, cw - 56, pic ? 26 : 30, { size: pic ? 22 : 24, font: 'hand', color: '#5D4E6D' });
      ctx.restore();
      if (win) drawCrown(ctx, 0, -chh / 2 - 6, 1.2);
      ctx.restore();
      // голоса — портреты под карточкой
      const voters = this.players.filter((p) => this.votes.get(p.id) === i);
      const vg = Math.min(60, (cw - 20) / Math.max(1, voters.length));
      voters.forEach((p, j) => {
        const px = x + cw / 2 + (j - (voters.length - 1) / 2) * vg;
        draw.portrait(ctx, p.look, px, cy + chh + 46, 58, this.time + j);
      });
      // кто сейчас «смотрит» на эту карточку джойстиком (ещё не проголосовал)
      if (!done) {
        const hover = this.players.filter((p) => !p.bot && !p.offline && !this.votes.has(p.id) && p._vc === i);
        hover.forEach((p, j) => {
          const px = x + cw / 2 + (j - (hover.length - 1) / 2) * 44;
          ctx.globalAlpha = 0.7;
          draw.portrait(ctx, p.look, px, cy - 26 + Math.sin(this.time * 6 + j) * 4, 40, this.time);
          ctx.globalAlpha = 1;
        });
      }
    });
    // время на голосование
    if (!done) {
      const k = clamp(1 - t / T.vote, 0, 1), w = 520, x = VW / 2 - w / 2, y = VH - 64;
      draw.panel(ctx, x, y, w, 34, { r: 17, fill: '#FFF', lw: 3 });
      if (k > 0.01) { draw.rr(ctx, x + 4, y + 4, (w - 8) * k, 26, 13); ctx.fillStyle = '#FF6F91'; ctx.fill(); }
      draw.text(ctx, 'Жми на телефоне, или ← → и «А». Осталось ' + Math.ceil(T.vote - t) + ' с', VW / 2, y - 22, { size: 24, font: 'hand', color: '#FFF', outline: 5 });
    } else if (this.voteTie) {
      draw.text(ctx, 'Голоса разделились — выбрал жребий', VW / 2, VH - 50, { size: 28, font: 'hand', color: '#FFF', outline: 6 });
    }
  };

  function wrapText(ctx, str, x, y, maxW, lh, o) {
    ctx.font = (o.size || 30) + 'px ' + (o.font === 'hand' ? 'Pangolin, cursive' : '"Dela Gothic One", sans-serif');
    const words = tr(str).split(' ');
    hold(true);
    let line = '', yy = y;
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { draw.text(ctx, line, x, yy, Object.assign({ align: 'left' }, o)); line = w; yy += lh; }
      else line = test;
    }
    if (line) draw.text(ctx, line, x, yy, Object.assign({ align: 'left' }, o));
    hold(false);
    return yy;
  }
  draw.wrap = wrapText;

  // между дублями: полоска с суммой и прибавкой каждого
  Party.prototype._drawSet = function (ctx) {
    const S = this.set, rows = this.players.slice().sort((a, b) => S.pts.get(b.id) - S.pts.get(a.id)), n = rows.length;
    const k = popEase(this.t / 0.4), cw = Math.min(180, 1360 / n), w = Math.max(560, n * cw + 60);
    ctx.fillStyle = 'rgba(43,26,61,0.28)'; ctx.fillRect(-400, -400, VW + 800, VH + 800);
    ctx.save(); ctx.translate(VW / 2, VH / 2); ctx.scale(k, k); ctx.rotate(-0.008);
    draw.panel(ctx, -w / 2, -150, w, 300, { r: 26, fill: PAPER, lw: 5 });
    const best = S.last[0] || [];
    draw.text(ctx, best.length === 1 ? best[0].name + ' берёт дубль ' + S.no + '!' : 'Дубль ' + S.no + ': ничья!', 0, -108, { size: 34 });
    rows.forEach((p, i) => {
      const x = (i - (n - 1) / 2) * cw, a = popEase((this.t - 0.25 - i * 0.05) / 0.3), win = best.includes(p);
      if (a <= 0) return;
      ctx.save(); ctx.translate(x, 0); ctx.scale(a, a);
      if (win) { ctx.fillStyle = '#FFE9A8'; draw.rr(ctx, -cw / 2 + 6, -72, cw - 12, 200, 16); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); }
      draw.portrait(ctx, p.look, 0, -24 + (win ? -Math.abs(Math.sin(this.time * 6)) * 6 : 0), 74, this.time + i);
      draw.text(ctx, p.name.length > 10 && cw < 175 ? p.name.slice(0, 9) + '…' : p.name, 0, 34, { size: 22, font: 'hand' });
      const g = S.gain.get(p.id), roll = clamp((this.t - 0.9) / 0.6, 0, 1), to = S.pts.get(p.id);
      draw.text(ctx, String(Math.round(to - g * (1 - roll))), 0, 74, { size: 34 });
      if (g) draw.text(ctx, '+' + g, 0, 108, { size: 20, font: 'hand', color: '#1E9E8F' });
      ctx.restore();
    });
    ctx.restore();
  };
  Party.prototype._drawSetGo = function (ctx) {
    const t = this.t - CUR_HOLD - CUR_OUT * 0.6, left = T.setgo - this.t;
    if (t <= 0) return;
    const k = popEase(t / 0.3) * (left < 0.25 ? 1 + (0.25 - left) * 2 : 1);
    ctx.save(); ctx.globalAlpha = clamp(left / 0.2, 0, 1); ctx.translate(VW / 2, 300); ctx.scale(k, k); ctx.rotate(-0.03);
    draw.text(ctx, left < 0.9 ? 'Поехали!' : 'Приготовились…', 0, 0, { size: 84, color: '#FFE14D', outline: 16 });
    ctx.restore();
  };

  /* ---------------- повтор момента: кухонный телевизор на столе, желейки смотрят ---------------- */
  Party.prototype._drawReplay = function (ctx) {
    const M = this._moment, t = this.t, on = clamp((t - TV_IN * 0.6) / 0.25, 0, 1), left = TV_IN + M.len + TV_OUT - t;
    const off = clamp((TV_OUT - left) / 0.3, 0, 1);
    const sw = 1000, sh = sw * 9 / 16, bx = VW / 2 - sw / 2, by = 118;
    draw.table(ctx, 760);
    ctx.save();
    const k = popEase(t / 0.45);
    ctx.translate(VW / 2, 760); ctx.scale(0.86 + 0.14 * k, k); ctx.translate(-VW / 2, -760);
    // усы антенны
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(VW / 2, 70); ctx.lineTo(VW / 2 + s * 120, -22 + Math.sin(t * 9 + s) * 3);
      ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = '#CFC7DA'; ctx.stroke();
    }
    // корпус и ножки
    ctx.fillStyle = INK; ctx.fillRect(bx + 60, 730, 60, 36); ctx.fillRect(bx + sw - 120, 730, 60, 36);
    draw.panel(ctx, bx - 46, by - 52, sw + 212, sh + 104, { r: 46, fill: '#FF8A5C', lw: 6 });
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; draw.rr(ctx, bx - 20, by - 42, sw + 160, 13, 7); ctx.fill();
    // ручки и динамик
    const px = bx + sw + 92;
    for (const [y, a] of [[by + 78, t * 0.6], [by + 198, -0.7]]) {
      ctx.beginPath(); ctx.arc(px, y, 40, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px + Math.cos(a) * 28, y + Math.sin(a) * 28); ctx.lineWidth = 8; ctx.stroke();
    }
    ctx.lineWidth = 7; ctx.beginPath();
    for (let i = 0; i < 6; i++) { ctx.moveTo(px - 36, by + 316 + i * 28); ctx.lineTo(px + 36, by + 316 + i * 28); }
    ctx.stroke();
    // экран
    ctx.save();
    draw.rr(ctx, bx, by, sw, sh, 34); ctx.fillStyle = INK; ctx.fill(); ctx.clip();
    if (on > 0 && off < 1) {
      const h = sh * Math.max(0.012, on * (1 - off));       // включается и гаснет полоской, как старый кинескоп
      const slow = REPLAY.frame(ctx, clamp(t - TV_IN, 0, M.len), bx, by + sh / 2 - h / 2, sw, h);
      if (on < 1 || off > 0) { ctx.globalAlpha = Math.max(1 - on, off) * 0.8; ctx.fillStyle = '#FFF'; ctx.fillRect(bx, by + sh / 2 - h / 2, sw, h); ctx.globalAlpha = 1; }
      if (slow) { ctx.lineWidth = 16; ctx.strokeStyle = '#FFD23F'; draw.rr(ctx, bx, by, sw, sh, 34); ctx.stroke(); }
      if (on === 1 && !off) {
        draw.panel(ctx, bx + 26, by + 24, 190, 50, { r: 14, lw: 4, shadow: false });
        if ((t * 2.2 % 1) < 0.6) { ctx.beginPath(); ctx.arc(bx + 54, by + 49, 10, 0, Math.PI * 2); ctx.fillStyle = CLOTH; ctx.fill(); }
        draw.text(ctx, 'Повтор', bx + 134, by + 50, { size: 27 });
      }
    }
    ctx.restore();
    draw.rr(ctx, bx, by, sw, sh, 34); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
    // подпись
    const c = popEase((t - TV_IN - 0.25) / 0.35);
    if (c > 0) {
      ctx.save(); ctx.translate(VW / 2 - 20, by + sh + 32); ctx.scale(c, c); ctx.rotate(-0.012);
      ctx.font = '40px "Dela Gothic One", sans-serif';
      const w = Math.min(1100, ctx.measureText(M.text).width + 70);
      draw.panel(ctx, -w / 2, -36, w, 72, { r: 18, fill: '#FFE14D', lw: 5 });
      draw.text(ctx, M.text, 0, 2, { size: 40 });
      ctx.restore();
    }
    // зрители
    const crowd = this.cup ? this.cup.all : this.players, n = crowd.length, gap = Math.min(150, 1080 / n);   // слева внизу кнопки «Пауза» и «Пропустить»
    crowd.forEach((p, i) => {
      const hero = p === M.who, x = 1010 + (i - (n - 1) / 2) * gap;
      draw.portrait(ctx, p.look, x, 852 - Math.abs(Math.sin(t * (hero ? 9 : 3.2) + i * 1.7)) * (hero ? 26 : 5), 86, t + i);
    });
  };

  Party.prototype._drawResults = function (ctx) {
    const groups = this.ranking || [];
    const rows = groups.flat();
    const t = this.t;
    ctx.fillStyle = 'rgba(43,26,61,0.3)'; ctx.fillRect(-400, -400, VW + 800, VH + 800);
    const n = rows.length;
    const rh = n > 6 ? 70 : 82;
    const h = 120 + n * rh;
    const y0 = VH / 2 - h / 2;
    const W2 = 420;
    ctx.save();
    const k = popEase(t / 0.4);
    ctx.translate(VW / 2, VH / 2); ctx.scale(k, k); ctx.rotate(-0.008); ctx.translate(-VW / 2, -VH / 2);
    draw.panel(ctx, VW / 2 - W2, y0, W2 * 2, h, { r: 26, lw: 5 });
    // линейки карточки рецепта
    ctx.strokeStyle = 'rgba(77,107,254,0.16)'; ctx.lineWidth = 2;
    for (let y = y0 + 110; y < y0 + h - 10; y += rh) { ctx.beginPath(); ctx.moveTo(VW / 2 - W2 + 10, y); ctx.lineTo(VW / 2 + W2 - 10, y); ctx.stroke(); }
    draw.text(ctx, (this.cup ? 'Итоги матча' : 'Итоги раунда') + (this.twist ? ' — ' + TWISTS[this.twist].name.toLowerCase() : ''), VW / 2, y0 + 34, { size: 24, font: 'hand', color: '#5D4E6D' });
    draw.text(ctx, this.def.name, VW / 2, y0 + 74, { size: 40 });
    rows.forEach((p, i) => {
      const y = y0 + 110 + i * rh + rh / 2;
      const appear = popEase((t - 0.35 - i * 0.14) / 0.35);
      if (appear <= 0) return;
      ctx.save();
      ctx.translate((1 - Math.min(1, appear)) * 260, 0);
      ctx.globalAlpha = clamp(appear, 0, 1);
      if (p.place === 1) {
        // победителю — золотая полоса
        ctx.fillStyle = '#FFE9A8'; draw.rr(ctx, VW / 2 - W2 + 18, y - rh / 2 + 6, W2 * 2 - 36, rh - 12, 16); ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      }
      const mx = VW / 2 - W2 + 70;
      const medal = p.place === 1 ? '#FFD23F' : p.place === 2 ? '#D9DCE6' : p.place === 3 ? '#E0A46B' : '#FFFFFF';
      ctx.beginPath(); ctx.arc(mx, y, 25, 0, Math.PI * 2); ctx.fillStyle = medal; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      draw.text(ctx, String(p.place), mx, y + 2, { size: 24 });
      const bob = p.place === 1 ? Math.abs(Math.sin(this.time * 6)) * -8 : 0;
      draw.portrait(ctx, p.look, mx + 78, y - 2 + bob, rh - 14, this.time + i);
      if (p.place === 1) drawCrown(ctx, mx + 78, y - rh / 2 + 4 + bob, 0.8);
      const nx = mx + 130;
      draw.text(ctx, p.name, nx, y + 2, { size: 34, font: 'hand', align: 'left' });
      if (p.bot) {
        ctx.font = '34px Pangolin, cursive';
        const w = ctx.measureText(p.name).width;
        ctx.fillStyle = 'rgba(43,26,61,0.1)'; draw.rr(ctx, nx + w + 12, y - 13, 50, 26, 13); ctx.fill();
        draw.text(ctx, 'бот', nx + w + 37, y + 1, { size: 17, font: 'hand', color: '#5D4E6D' });
      }
      if (p.lastPoints) {
        const px = VW / 2 + W2 - 80;
        ctx.save(); ctx.translate(px, y); ctx.rotate(-0.06);
        ctx.fillStyle = MINT; draw.rr(ctx, -46, -22, 92, 44, 22); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
        draw.text(ctx, '+' + p.lastPoints, 0, 2, { size: 28, color: '#FFF', outline: 6 });
        if (p.bonus) {
          ctx.fillStyle = TWISTS[this.twist].color; draw.rr(ctx, 26, -36, 44, 28, 12); ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke();
          draw.text(ctx, this.twist === 'crown' ? '+2' : '×2', 48, -21, { size: 18 });
        }
        ctx.restore();
      } else {
        if (!this.cup) draw.text(ctx, '0', VW / 2 + W2 - 80, y + 2, { size: 26, color: 'rgba(43,26,61,0.35)' });
      }
      ctx.restore();
    });
    ctx.restore();
  };

  // корона над победителем
  function drawCrown(ctx, x, y, k) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(0.12);
    ctx.beginPath();
    ctx.moveTo(-26, 10); ctx.lineTo(-30, -16); ctx.lineTo(-14, -2); ctx.lineTo(0, -22); ctx.lineTo(14, -2); ctx.lineTo(30, -16); ctx.lineTo(26, 10); ctx.closePath();
    ctx.fillStyle = '#FFD23F'; ctx.fill(); ctx.lineWidth = 3.5; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#FF4F79'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  draw.crown = drawCrown;

  // банки с вареньем: уровень = очки
  Party.prototype._drawScores = function (ctx) {
    const ps = this.players, n = ps.length;
    ctx.fillStyle = 'rgba(43,26,61,0.25)'; ctx.fillRect(-400, -400, VW + 800, VH + 800);
    draw.panel(ctx, 120, 90, VW - 240, VH - 180, { r: 28 });
    draw.text(ctx, this.round >= this.rounds ? 'Последний раунд сыгран' : 'После раунда ' + this.round + ' из ' + this.rounds, VW / 2, 150, { size: 40 });
    const max = Math.max(5, ...ps.map((p) => p.total));
    const leadTotal = Math.max(...ps.map((p) => p.total));
    const jw = Math.min(130, 1200 / n - 30), gap = Math.min(170, 1240 / n);
    const x0 = VW / 2 - (gap * (n - 1)) / 2;
    const jy = 690, jh = 380;
    const mv = ease((this.t - 0.9) / 0.8);
    ps.forEach((p, i) => {
      const x = x0 + ((p._rFrom != null ? p._rFrom : i) + (((p._rTo != null ? p._rTo : i) - (p._rFrom != null ? p._rFrom : i)) * mv)) * gap;
      const lvl = clamp(p.shownTotal / max, 0, 1);
      // банка
      draw.rr(ctx, x - jw / 2, jy - jh, jw, jh, [16, 16, 12, 12]); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
      if (lvl > 0.005) {
        const fh = (jh - 10) * lvl;
        draw.rr(ctx, x - jw / 2 + 5, jy - 5 - fh, jw - 10, fh, 9); ctx.fillStyle = p.color; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; draw.rr(ctx, x - jw / 2 + 12, jy - fh, 10, Math.max(0, fh - 16), 5); ctx.fill();
      }
      draw.rr(ctx, x - jw / 2, jy - jh, jw, jh, [16, 16, 12, 12]); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      draw.rr(ctx, x - jw / 2 - 6, jy - jh - 18, jw + 12, 22, 6); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
      const ps2 = Math.min(96, jw * 0.85);
      const lead = leadTotal > 0 && p.total === leadTotal;
      const hop = lead ? Math.abs(Math.sin(this.time * 5 + i)) * -10 : 0;
      draw.portrait(ctx, p.look, x, jy - jh - 18 - ps2 / 2 + hop, ps2, this.time + i);
      if (lead) drawCrown(ctx, x, jy - jh - 22 - ps2 + hop, 0.9);
      draw.text(ctx, String(Math.round(p.shownTotal)), x, jy + 40, { size: 36 });
      draw.text(ctx, p.name, x, jy + 82, { size: 22, font: 'hand' });
      // место в рейтинге — медаль на банке
      if (p.rankPlace && mv > 0.5) {
        const medal = p.rankPlace === 1 ? '#FFD23F' : p.rankPlace === 2 ? '#D9DCE6' : p.rankPlace === 3 ? '#E0A46B' : '#FFFFFF';
        const my = jy - 30;
        ctx.beginPath(); ctx.arc(x, my, 22, 0, Math.PI * 2); ctx.fillStyle = medal; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
        draw.text(ctx, String(p.rankPlace), x, my + 2, { size: 22 });
      }
      // «+очки» плывут по поверхности варенья
      if (p.lastPoints && this.t < 2.6) {
        const fh = (jh - 10) * lvl;
        const a = clamp((2.6 - this.t) / 0.5, 0, 1);
        ctx.globalAlpha = a;
        draw.text(ctx, '+' + p.lastPoints, x, Math.max(jy - jh + 40, jy - 5 - fh - 24), { size: 30, color: '#FFF', outline: 7 });
        ctx.globalAlpha = 1;
      }
    });
  };

  // пьедестал-торт
  Party.prototype._drawFinal = function (ctx) {
    const order = this.finalOrder || [];
    ctx.fillStyle = 'rgba(43,26,61,0.2)'; ctx.fillRect(-400, -400, VW + 800, VH + 800);
    draw.table(ctx, 820);
    const spots = [{ x: VW / 2, h: 300, c: '#FF6F91' }, { x: VW / 2 - 360, h: 210, c: '#FFD23F' }, { x: VW / 2 + 360, h: 150, c: '#8EDB4F' }];
    // ничьи: все с одинаковым местом стоят рядом на одном ярусе
    [1, 2, 3].forEach((place, i) => {
      const group = order.filter((p) => p.finalPlace === place).slice(0, 4);
      if (!group.length) return;
      const s = spots[i];
      const appear = ease((this.t - (2 - i) * 0.5) / 0.5);
      if (appear <= 0) return;
      const h = s.h * appear;
      const step = group.length > 1 ? 150 : 0;
      const w = Math.max(280, group.length * 150 + 40);
      // ярус торта
      draw.slab(ctx, s.x - w / 2, 820 - h, w, h, s.c, 18);
      ctx.fillStyle = '#FFF'; draw.rr(ctx, s.x - w / 2, 820 - h, w, 26, [18, 18, 8, 8]); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      draw.text(ctx, String(place), s.x, 820 - h / 2 + 10, { size: 70, color: '#FFF', outline: 10 });
      group.forEach((p, j) => {
        const x = s.x + (j - (group.length - 1) / 2) * step;
        const bob = Math.sin(this.time * 4 + i + j) * 6;
        const sz = group.length > 2 ? 120 : 150;
        draw.portrait(ctx, p.look, x, 820 - h - sz / 2 - 5 + bob, sz, this.time + i + j);
        const ny = 820 - h - sz - 30 - (j % 2) * (group.length > 2 ? 40 : 0);
        draw.text(ctx, p.name, x, ny, { size: group.length > 1 ? 28 : 34, font: 'hand' });
        draw.text(ctx, this._scoreText(p), x, ny - 34, { size: 22, color: '#5D4E6D' });
      });
    });
    // остальные места — строкой магнитов внизу
    const rest = order.filter((p) => p.finalPlace > 3);
    if (rest.length) {
      const a = ease((this.t - 2.4) / 0.5);
      if (a > 0) {
        ctx.globalAlpha = a;
        const cw2 = Math.min(220, 1130 / rest.length);
        rest.forEach((p, i) => {
          const x = 1010 + (i - (rest.length - 1) / 2) * cw2;   // слева — кнопки
          draw.panel(ctx, x - cw2 / 2 + 8, 834, cw2 - 16, 56, { r: 14, fill: PAPER, lw: 3, shadow: false });
          draw.text(ctx, String(p.finalPlace), x - cw2 / 2 + 30, 863, { size: 22, color: '#5D4E6D' });
          draw.portrait(ctx, p.look, x - cw2 / 2 + 70, 862, 40, this.time + i);
          draw.text(ctx, p.name + ' — ' + p.total, x - cw2 / 2 + 96, 863, { size: 20, font: 'hand', align: 'left' });
        });
        ctx.globalAlpha = 1;
      }
    }
    if (order[0]) {
      const k = popEase((this.t - 1.6) / 0.5);
      if (k > 0) {
        ctx.save(); ctx.translate(VW / 2, 120); ctx.scale(k, k);
        draw.text(ctx, 'Победа: ' + order.filter((p) => p.finalPlace === 1).map((p) => p.name).join(' и '), 0, 0, { size: 64, color: '#FFE14D', outline: 12 });
        ctx.restore();
      }
    }
    if (this.finalFx) this.finalFx.draw(ctx);
    // вспышка: снимок уже на телефонах
    const s = this.t - 3.6;
    if (this.snapped && s > 0) {
      const k = popEase((s - 0.35) / 0.45);
      if (k > 0) {
        ctx.save(); ctx.translate(190, 250); ctx.scale(k, k); ctx.rotate(-0.05);
        draw.panel(ctx, -145, -72, 290, 144, { r: 12, fill: '#FFFDF7', lw: 4 });
        draw.text(ctx, 'Фото готово!', 0, -26, { size: 30 });
        draw.text(ctx, 'Оно на твоём телефоне', 0, 24, { size: 25, font: 'hand', color: '#5D4E6D' });
        ctx.restore();
      }
      if (s < 0.45) { ctx.fillStyle = 'rgba(255,255,255,' + (0.85 * (1 - s / 0.45)).toFixed(3) + ')'; ctx.fillRect(-400, -400, VW + 800, VH + 800); }
    }
  };

  /* ---------------- API для мини-игры ---------------- */
  function makeAPI(party) {
    const def = party.def;
    // «накал» для повтора лучшего момента (js/replay.js)
    const warm = (n, p, kind) => { if (window.REPLAY && !G.frozen && party.phase === 'play') REPLAY.heat(n, p, kind, G.time / (def.time || 60)); };
    const G = {
      VW, VH, INK, PAPER, BUTTER, MINT, CLOTH, WOOD, JR,
      players: party.players,
      level: party.level,           // 0..1 — сила ботов
      map: party._map || null,      // id выбранной карты (def.maps), null — у игры нет карт
      // во сколько раз расширить арену: до 4 игроков — 1, 5–6 — 1.25, 7–8 — 1.45 (SPEC.md, «Размер карты»)
      roomy: party.players.length > 6 ? 1.45 : party.players.length > 4 ? 1.25 : 1,
      time: 0,                      // секунд с начала игры (фаза play)
      left: def.time || 60,
      frozen: true,                 // во время заставки/итогов управление выключено
      w: null,
      fx: window.FX ? FX.create() : null,
      statusText: '',
      draw,
      rand, pick, clamp, shuffle, ease,
      _popups: [],
      _shake: 0,
      _scene: null, _camera: null,
      // 3D-игры: своя сцена и камера, партия рисует их сама (SPEC.md, «3D-игры»)
      three: def.dim === '3d' && !def.flat && window.STAGE3D && STAGE3D.ok ? {
        THREE: window.THREE,
        stage: window.STAGE3D,
        view(scene, camera) { G._scene = scene; G._camera = camera; },
        project(v) { return STAGE3D.project(v, G._camera); },
      } : null,

      demo: !!party._demo,          // true — это показ перед раундом: играют боты, людям ничего не сообщаем
      sfx(name, o) { party._sfx(name, party._demo ? Object.assign({}, o, { vol: (o && o.vol != null ? o.vol : 1) * 0.25 }) : o); },
      buzz(p, ms) { if (party._demo) return; if (p && ms >= 80) warm(ms / 22, p, 'hit'); if (p && !p.bot && party.h.buzz) party.h.buzz(p.id, ms || 40); },
      shake(n) { if (party._demo) return; warm(n * 1.2); if (party.h.shake) party.h.shake(n); },
      status(text) { G.statusText = text || ''; },
      burst(kind, x, y, o) { if (kind === 'confetti') warm(6); if (G.fx) try { G.fx.burst(kind, x, y, o || {}); } catch (e) {} },
      popup(text, x, y, color) { G._popups.push({ text, x, y, color: color || '#1E9E8F', t: 0 }); },
      alive() { return G.players.filter((p) => !p.out); },
      humans() { return G.players.filter((p) => !p.bot); },

      // мир-платформер (или topDown) с готовыми реакциями на столкновения
      world(o) {
        o = Object.assign({ width: VW, height: VH, gravity: 2600, topDown: false, walls: true }, o || {});
        const w = new PHYS.World(o);
        G.w = w;
        if (G.fx) G.fx.floorY = o.floorY != null ? o.floorY : 820;
        w.on('land', (body, speed) => {
          const p = body.tag;
          if (!p || !p.jelly) return;
          p.jelly.squash(Math.min(1, speed / 1400));
          if (speed > 1100) { G.sfx('splat', { vol: 0.45 }); G.burst('dust', body.x, body.y + body.r, { n: 8, power: 0.8 }); }
          else if (speed > 450) G.sfx('bump', { vol: 0.2, pitch: 1.2 });
        });
        w.on('hit', (a, b, imp, nx, ny) => {
          const pa = a.tag, pb = b.tag;
          const k = Math.min(1, imp / 900);
          if (pa && pa.jelly) pa.jelly.poke(-nx, -ny, k);
          if (pb && pb.jelly) pb.jelly.poke(nx, ny, k);
          if (imp > 350) { G.sfx('bump', { vol: Math.min(0.7, imp / 1400) }); G.buzz(pa, 40); G.buzz(pb, 40); }
          if (imp > 700) { G.burst('stars', (a.x + b.x) / 2, (a.y + b.y) / 2, { n: 5, power: Math.min(1, imp / 1500) }); G.shake(Math.min(10, imp / 200)); }
          if (G.onHit) G.onHit(pa, pb, imp);
        });
        w.on('bounce', (body) => { G.sfx('boing', { vol: 0.5, pitch: 0.7 }); if (body.tag && body.tag.jelly) body.tag.jelly.squash(0.7); });
        return w;
      },

      // поставить желе игрока в мир; ctrl — параметры PHYS.Controller
      spawn(p, x, y, ctrl, o) {
        o = o || {};
        const w = G.w;
        if (p.body && w) w.removeBody(p.body);
        const r = o.r || JR;
        p.body = w.addBody({ x, y, r, mass: o.mass || 1, restitution: o.restitution != null ? o.restitution : 0.2, tag: p });
        p.body.px = x; p.body.py = y;
        p.ctrl = ctrl === false ? null : new PHYS.Controller(p.body, w, Object.assign({
          runSpeed: 560, accel: 4400, airAccel: 2600, jumpSpeed: 1220, coyote: 0.1, buffer: 0.12, pushSpeed: 950, pushCooldown: 0.7,
        }, ctrl || {}));
        if (p.ctrl) {
          p.ctrl.onJump = () => G.sfx('boing', { vol: 0.35, pitch: 0.9 + Math.random() * 0.2 });
          p.ctrl.onPush = () => G.sfx('whoosh', { vol: 0.45 });
        }
        if (!p.jelly || p.jelly.r !== r) p.jelly = new Jelly(p.look, { r });
        if (p.jelly.spawn && o.spawnAnim !== false) p.jelly.spawn();
        p.jelly.update(0, { x, y, vx: 0, vy: 0, grounded: false, facing: 1 });
        return p;
      },
      despawn(p) { if (p.body && G.w) G.w.removeBody(p.body); p.body = null; p.ctrl = null; },

      // ввод игрока как для PHYS.Controller (с учётом заморозки/выбывания/оглушения)
      ctrlInput(p) {
        if (G.frozen || p.out || p.stun > 0) return ZERO;
        const i = p.inp;
        return { x: i.x, y: i.y, jump: i.a, jumpPressed: i.aPressed, push: i.bPressed };
      },

      // шаг: контроллеры → физика → желе. Вызывать из game.update(dt) (или не вызывать, если физика не нужна)
      step(dt) {
        const w = G.w;
        for (const p of G.players) {
          if (p.stun > 0) p.stun -= dt;
          if (p.ctrl && p.body) p.ctrl.update(dt, G.ctrlInput(p));
        }
        if (w) w.step(dt);
        G.updateJellies(dt);
      },
      updateJellies(dt) {
        const w = G.w;
        for (const p of G.players) {
          if (!p.jelly) continue;
          if (p.body) {
            const q = w ? w.lerp(p.body) : p.body;
            p.jelly.update(dt, { x: q.x, y: q.y, vx: p.body.vx, vy: p.body.vy, grounded: p.body.grounded, facing: p.ctrl ? p.ctrl.facing : (p.body.vx < 0 ? -1 : 1) });
          }
        }
      },
      // желе без физики: поставить в точку (для игр с собственным движением)
      place(p, x, y, o) {
        o = o || {};
        if (!p.jelly || (o.r && p.jelly.r !== o.r)) { p.jelly = new Jelly(p.look, { r: o.r || JR }); if (p.jelly.spawn && o.spawnAnim !== false) p.jelly.spawn(); }
        const last = p.data._pl || { x, y };
        const dt = o.dt || 1 / 60;
        p.jelly.update(dt, { x, y, vx: (x - last.x) / dt, vy: (y - last.y) / dt, grounded: o.grounded !== false, facing: o.facing || (x < last.x ? -1 : 1) });
        p.data._pl = { x, y };
      },

      drawJelly(ctx, p, o) {
        if (!p.jelly) return;
        o = o || {};
        try {
          p.jelly.draw(ctx, { name: o.name === false ? '' : (o.name || p.name), alpha: o.alpha != null ? o.alpha : (p.out ? 0.35 : 1), emote: o.emote || null, ready: false, scale: o.scale || 1, tags: o.tags });
        } catch (e) {}
      },
      drawJellies(ctx, o) {
        // выбывших рисуем первыми и бледно; имена — поверх всех желеек и без наложений
        const list = G.players.filter((p) => p.jelly).sort((a, b) => (b.out - a.out)), tags = [];
        for (const p of list) if (!(o && o.skipOut && p.out)) G.drawJelly(ctx, p, Object.assign({}, o, { tags }));
        if (Jelly.drawTags) Jelly.drawTags(ctx, tags);
      },

      // выбыл (порядок выбывания идёт в итог)
      eliminate(p, o) {
        if (!p || p.out) return;
        p.out = true;
        warm(16, p, 'out');
        p.outAt = G.time + party._outSeq++ * 1e-6;
        o = o || {};
        if (o.fx !== false && p.body) G.burst('drops', p.body.x, p.body.y, { color: p.color, n: 14, power: 0.9 });
        G.sfx('splat', { vol: 0.6, pitch: 0.8 });
        G.buzz(p, 200);
        if (p.ctrl) p.ctrl = null;
        if (o.remove !== false && p.body && G.w) { G.w.removeBody(p.body); p.body = null; }
        if (G.onEliminate) G.onEliminate(p);
        // остался один (или никого) — раунд окончен автоматически, если игра на выбывание
        if (def.lastStanding !== false && def.elimination) {
          const alive = G.alive();
          if (alive.length <= 1 && G.players.length > 1) G.finish();
          else if (alive.length === 0) G.finish();
        }
      },
      addScore(p, n, x, y) {
        p.score += n;
        if (n >= 2) warm(Math.min(9, 2 + n), p, 'score');
        if (x != null) G.popup((n > 0 ? '+' : '') + n, x, y, n > 0 ? '#1E9E8F' : CLOTH);
      },
      // закончить раунд. order — от лучшего к худшему (элемент — игрок или массив-ничья). Без order — по очкам и выбыванию
      finish(order) { if (party._demo) { party._demo.over = true; return; } party._finishRound(order || null); },

      _tick(dt, playing) {
        if (playing) {
          G.time += dt;
          G.left = Math.max(0, (def.time || 60) - G.time);
          // боты и ушедшие игроки
          for (const p of G.players) {
            if ((p.bot || p.offline || party._demoing) && !p.out) {
              const was = { a: p.inp.a, b: p.inp.b };
              try { if (party.game.bot) party.game.bot(p, dt); } catch (e) { console.error(e); }
              // джойстик бота доезжает до нового места, а не прыгает: боты двигаются мягко, как люди
              const w = p._stick || (p._stick = { x: 0, y: 0, tx: 0, ty: 0 }), ease = 1 - Math.exp(-dt * 22);
              if (p.inp.x !== w.x) w.tx = p.inp.x || 0;
              if (p.inp.y !== w.y) w.ty = p.inp.y || 0;
              w.x = Math.abs(w.tx - w.x) < 0.03 ? w.tx : w.x + (w.tx - w.x) * ease;
              w.y = Math.abs(w.ty - w.y) < 0.03 ? w.ty : w.y + (w.ty - w.y) * ease;
              p.inp.x = w.x; p.inp.y = w.y;
              if (p.inp.a && !was.a) { p.inp.aPressed = true; p.inp.aTaps++; }
              if (p.inp.b && !was.b) { p.inp.bPressed = true; p.inp.bTaps++; }
            }
          }
          try { if (party.game.update) party.game.update(dt); else G.step(dt); } catch (e) { console.error(e); }
        } else {
          try { if (party.game.idle) party.game.idle(dt); else G.step(dt); } catch (e) { console.error(e); }
        }
        if (G.fx) G.fx.update(dt);
        for (const q of G._popups) q.t += dt;
        G._popups = G._popups.filter((q) => q.t < 1.1);
      },
      _drawPopups(ctx) {
        for (const q of G._popups) {
          ctx.globalAlpha = 1 - Math.max(0, q.t - 0.7) / 0.4;
          draw.text(ctx, q.text, q.x, q.y - q.t * 60, { size: 34, color: q.color, outline: 7, outlineColor: '#FFF' });
          ctx.globalAlpha = 1;
        }
      },
    };
    party._outSeq = 0;
    return G;
  }
  // для турнира (js/cup.js)
  ZH.kit = { draw, T, INK, PAPER, CLOTH, clamp, rand, pick, shuffle, ease, popEase, drawCrown, thumb, freshFirst, freshMaps, ownFlavor };
})();
