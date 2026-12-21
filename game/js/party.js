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
  const BOT_NAMES = ['Мармеладка', 'Пудинг', 'Зефирка', 'Кисель', 'Суфле', 'Ирис', 'Пастила', 'Щербет', 'Мусс', 'Тянучка'];
  const LEVEL = { easy: 0.35, normal: 0.65, hard: 0.92 };
  const ZERO = { x: 0, y: 0, jump: false, jumpPressed: false, push: false };

  const T = { intro: 4.2, results: 4.2, scores: 3.6, final: 8, award: 1.7 };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function ease(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function popEase(t) { t = clamp(t, 0, 1); const s = 1.7; return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2); }

  function flavorColor(look) {
    try { return WARDROBE.flavorColor(look.flavor); } catch (e) { return '#FF4F79'; }
  }

  /* ---------------- рисовалки (общие для игр и заставок) ---------------- */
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
      try { JELLY.drawPortrait(ctx, look, cx, cy, size, t || 0); } catch (e) {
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
      else if (layout === 'mash') { btn(-50, -40, 46, 120, '#FF4F79'); btn(4, -40, 46, 120, '#2EC4B6'); }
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
    const games = ZH.games.filter((g) => !opts.games || opts.games.includes(g.id));
    if (!games.length) return false;
    this.opts = opts;
    this.players = humans.map((h) => this._makePlayer(h.pid, h.name, h.look, false));
    let nb = opts.bots === 'auto' || opts.bots == null ? Math.max(0, 4 - this.players.length) : (+opts.bots || 0);
    nb = Math.max(0, Math.min(nb, 8 - this.players.length));
    if (this.players.length + nb < 2 && !opts.solo) nb = Math.max(nb, 1);   // одному скучно — хотя бы один бот
    const names = shuffle(BOT_NAMES);
    for (let i = 0; i < nb; i++) {
      const look = window.WARDROBE ? WARDROBE.randomLook() : {};
      this.players.push(this._makePlayer('bot' + i, names[i % names.length], look, true));
    }
    this.level = LEVEL[opts.botLevel] || LEVEL.normal;
    this.rounds = opts.games && opts.games.length === 1 ? 1 : (opts.rounds || 3);
    // очередь игр без повторов, пока есть из чего выбирать
    this.queue = [];
    while (this.queue.length < this.rounds) this.queue.push(...shuffle(games));
    this.queue.length = this.rounds;
    this.round = 0;
    this.active = true;
    this._nextRound();
    return true;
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

  Party.prototype.stop = function () {
    this.active = false;
    this.phase = 'off';
    this.game = null; this.G = null;
    this._pad({ layout: 'move', phase: 'off' });
  };

  Party.prototype.findPlayer = function (id) { return this.players.find((p) => p.id === id); };

  // сообщение с телефона во время партии
  Party.prototype.input = function (pid, msg) {
    const p = this.findPlayer(pid);
    if (!p) return;
    const inp = p.inp;
    if (msg.t === 'in') { inp.x = clamp(+msg.x || 0, -1, 1); inp.y = clamp(+msg.y || 0, -1, 1); }
    else if (msg.t === 'btn') {
      const d = !!msg.d;
      if (msg.b === 'jump') { if (d && !inp.a) { inp.aPressed = true; inp.aTaps++; } inp.a = d; }
      if (msg.b === 'push') { if (d && !inp.b) { inp.bPressed = true; inp.bTaps++; } inp.b = d; }
    }
  };

  Party.prototype.setOnline = function (pid, online) {
    const p = this.findPlayer(pid);
    if (!p) return;
    p.offline = !online;   // ушедшего ведёт бот, чтобы игра не ломалась
    if (!online) Object.assign(p.inp, { x: 0, y: 0, a: false, b: false });
  };

  Party.prototype._pad = function (spec) { if (this.h.pad) this.h.pad(spec); };
  Party.prototype._sfx = function (n, o) { if (this.h.sfx) this.h.sfx(n, o); };

  Party.prototype._nextRound = function () {
    if (this.round >= this.rounds) {
      this.awards = this.rounds >= 2 ? pickAwards(this.players) : [];
      this._enter(this.awards.length ? 'awards' : 'final');
      return;
    }
    this.def = this.queue[this.round];
    this.round++;
    for (const p of this.players) Object.assign(p, { score: 0, out: false, outAt: Infinity, body: null, ctrl: null, jelly: null, data: {}, stun: 0 });
    this.G = makeAPI(this);
    try { this.game = this.def.create(this.G) || {}; } catch (e) { console.error(e); this.game = {}; }
    try { if (this.game.start) this.game.start(); } catch (e) { console.error(e); }
    this._enter('intro');
  };

  Party.prototype._enter = function (phase) {
    this.phase = phase;
    this.t = 0;
    const d = this.def || {};
    const pad = d.pad || { layout: 'move' };
    if (phase === 'intro') {
      this._pad({ layout: pad.layout, a: pad.a, b: pad.b, title: d.name, goal: d.goal, phase: 'intro' });
      this._sfx('select', { vol: 0.7 });
    } else if (phase === 'play') {
      this._pad({ layout: pad.layout, a: pad.a, b: pad.b, title: d.name, goal: d.goal, phase: 'play' });
      this._sfx('go', { vol: 0.7 });
    } else if (phase === 'results') {
      this._pad({ layout: 'none', title: d.name, phase: 'results' });
      this._sfx('fanfare', { vol: 0.6 });
      for (const p of this.players) {
        if (p.bot || !this.h.sendTo) continue;
        this.h.sendTo(p.id, { t: 'result', place: p.place, points: p.lastPoints, total: p.total, of: this.players.length });
      }
    } else if (phase === 'scores') {
      this._sfx('blip', { vol: 0.5 });
    } else if (phase === 'awards') {
      this._pad({ layout: 'none', title: 'Награды вечеринки', phase: 'results' });
      this._sfx('whistle', { vol: 0.5 });
      this._awardShown = 0;
    } else if (phase === 'final') {
      this._pad({ layout: 'none', title: 'Итоги', phase: 'final' });
      this._sfx('fanfare', { vol: 0.8 });
      const order = this.players.slice().sort((a, b) => b.total - a.total);
      this.finalOrder = order;
      let place = 1;
      order.forEach((p, i) => {
        if (i > 0 && p.total < order[i - 1].total) place = i + 1;
        p.finalPlace = place;
        if (!p.bot && this.h.sendTo) this.h.sendTo(p.id, { t: 'result', final: true, place, total: p.total, of: order.length });
      });
      this.finalFx = window.FX ? FX.create() : null;
    }
  };

  // конец раунда: order — массив игроков или групп (ничьи) от лучшего к худшему
  Party.prototype._finishRound = function (order) {
    if (this.phase !== 'play') return;
    const groups = normalizeOrder(order, this.players);
    let place = 1;
    for (const g of groups) {
      for (const p of g) {
        p.place = place;
        p.lastPoints = POINTS[place - 1] || 0;
        p.total += p.lastPoints;
      }
      place += g.length;
    }
    this.ranking = groups;
    const lastPlace = groups.length > 1 ? groups[groups.length - 1] : [];
    for (const p of this.players) {
      if (p.out) p.stats.outs++;
      if (p.place === 1) p.stats.wins++;
      if (this.players.length > 2 && lastPlace.includes(p)) p.stats.lasts++;
    }
    this._enter('results');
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
    if (this.phase === 'intro') {
      if (G) { G.frozen = true; G._tick(dt, false); }
      const c = Math.ceil(T.intro - 1 - this.t);
      if (c !== this._lastCount && c >= 1 && c <= 3) { this._sfx('tick', { vol: 0.6, pitch: 1 + (3 - c) * 0.1 }); this._lastCount = c; }
      if (this.t >= T.intro) { this._lastCount = null; G.frozen = false; this._enter('play'); }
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
    } else if (this.phase === 'results') {
      if (G) { G.frozen = true; G._tick(dt, false); }
      if (this.t >= T.results) this._enter('scores');
    } else if (this.phase === 'scores') {
      for (const p of this.players) p.shownTotal += (p.total - p.shownTotal) * Math.min(1, dt * 4);
      if (this.t >= T.scores) { for (const p of this.players) p.shownTotal = p.total; this._nextRound(); }
    } else if (this.phase === 'awards') {
      const n = this.awards.length;
      const shown = Math.min(n, Math.floor((this.t - 0.5) / T.award) + 1);
      if (this.t > 0.5 && shown > this._awardShown) { this._awardShown = shown; this._sfx('coin', { vol: 0.7, pitch: 1 + shown * 0.08 }); }
      if (this.t >= 0.5 + n * T.award + 2.2) this._enter('final');
    } else if (this.phase === 'final') {
      if (this.finalFx) {
        if (this.t < 5 && Math.random() < dt * 6) this.finalFx.burst('confetti', rand(200, 1400), -20, { n: 20, power: 1 });
        this.finalFx.update(dt);
      }
      if (this.t >= T.final) { this.stop(); if (this.h.onEnd) this.h.onEnd(); }
    }
    // нажатия «за кадр» сбрасываем
    for (const p of this.players) { p.inp.aPressed = false; p.inp.bPressed = false; }
  };

  Party.prototype.draw = function (ctx) {
    if (!this.active) return;
    const ph = this.phase;
    if ((ph === 'intro' || ph === 'play' || ph === 'results') && this.game) {
      try { if (this.game.draw) this.game.draw(ctx); else this.G.drawJellies(ctx); } catch (e) { console.error(e); }
      if (this.G && this.G.fx) this.G.fx.draw(ctx);
      if (this.G) this.G._drawPopups(ctx);
    }
    if (ph === 'play') this._drawHud(ctx);
    if (ph === 'intro') this._drawIntro(ctx);
    if (ph === 'results') this._drawResults(ctx);
    if (ph === 'scores') this._drawScores(ctx);
    if (ph === 'awards') this._drawAwards(ctx);
    if (ph === 'final') this._drawFinal(ctx);
  };

  /* ---------------- шуточные награды ---------------- */
  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    const w = m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
    return n + ' ' + w;
  }

  const AWARDS = [
    { id: 'taps', title: 'Кнопкодав', color: '#FF4F79', min: 30, pick: 'max', note: (s) => plural(s.taps, 'нажатие', 'нажатия', 'нажатий') + ' за вечер' },
    { id: 'dist', title: 'Непоседа', color: '#4D6BFE', min: 1500, pick: 'max', note: (s) => 'намотал ' + Math.round(s.dist / 100) + ' м по скатерти' },
    { id: 'air', title: 'Летучее желе', color: '#2EC4B6', min: 4, pick: 'max', note: (s) => 'провёл в полёте ' + Math.round(s.air) + ' с' },
    { id: 'outs', title: 'Ныряльщик в варенье', color: '#D7263D', min: 2, pick: 'max', note: (s) => plural(s.outs, 'раз', 'раза', 'раз') + ' улетал с поля' },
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

  function wrapCenter(ctx, str, x, y, maxW, lh, o) {
    ctx.font = (o.size || 30) + 'px ' + (o.font === 'hand' ? 'Pangolin, cursive' : '"Dela Gothic One", sans-serif');
    const words = String(str).split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    lines.forEach((l, i) => draw.text(ctx, l, x, y + i * lh, Object.assign({ align: 'center' }, o)));
  }

  /* ---------------- HUD и заставки ---------------- */
  Party.prototype._drawHud = function (ctx) {
    const G = this.G, d = this.def;
    // таймер — полоска варенья
    if (!d.noTimer && d.time) {
      const w = 520, x = VW / 2 - w / 2, y = 22;
      draw.panel(ctx, x, y, w, 30, { r: 15, fill: '#FFF', lw: 3, shadow: true });
      const k = clamp(G.left / d.time, 0, 1);
      if (k > 0.01) { draw.rr(ctx, x + 4, y + 4, (w - 8) * k, 22, 11); ctx.fillStyle = G.left < 5 ? CLOTH : '#FF6F91'; ctx.fill(); }
      draw.text(ctx, String(Math.ceil(G.left)), x + w + 34, y + 16, { size: 30 });
    }
    // раунд
    draw.text(ctx, 'Раунд ' + this.round + ' из ' + this.rounds, 30, 38, { size: 22, align: 'left', font: 'hand' });
    if (G.statusText) {
      ctx.font = '30px Pangolin, cursive';
      const tw = ctx.measureText(G.statusText).width + 48;
      draw.panel(ctx, VW / 2 - tw / 2, 66, tw, 50, { r: 12, fill: BUTTER, lw: 3 });
      draw.text(ctx, G.statusText, VW / 2, 92, { size: 30, font: 'hand' });
    }
    // очки игроков снизу, если игра на очки
    if (d.showScores) {
      const n = this.players.length, cw = Math.min(190, 1500 / n);
      const x0 = VW / 2 - (cw * n) / 2;
      this.players.forEach((p, i) => {
        const x = x0 + i * cw;
        draw.panel(ctx, x + 6, VH - 62, cw - 12, 50, { r: 12, fill: '#FFF', lw: 3, shadow: false });
        draw.portrait(ctx, p.look, x + 34, VH - 37, 36, this.time);
        draw.text(ctx, String(p.score), x + cw - 30, VH - 36, { size: 28, align: 'right' });
      });
    }
  };

  Party.prototype._drawIntro = function (ctx) {
    const d = this.def, t = this.t;
    ctx.fillStyle = 'rgba(43,26,61,0.35)';
    ctx.fillRect(-400, -400, VW + 800, VH + 800);
    const k = popEase(t / 0.45);
    ctx.save();
    ctx.translate(VW / 2, VH / 2 - 30);
    ctx.scale(k, k);
    ctx.rotate(-0.015);
    draw.panel(ctx, -480, -220, 960, 440, { r: 26, fill: PAPER, lw: 5 });
    // линейки рецептурной карточки
    ctx.strokeStyle = 'rgba(77,107,254,0.18)'; ctx.lineWidth = 2;
    for (let y = -130; y < 210; y += 44) { ctx.beginPath(); ctx.moveTo(-470, y); ctx.lineTo(470, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(215,38,61,0.35)'; ctx.beginPath(); ctx.moveTo(-400, -215); ctx.lineTo(-400, 215); ctx.stroke();
    draw.text(ctx, 'Раунд ' + this.round + ' из ' + this.rounds, -360, -170, { size: 26, font: 'hand', align: 'left', color: '#5D4E6D' });
    draw.text(ctx, d.name, -360, -112, { size: 64, align: 'left' });
    const gy = wrapText(ctx, d.goal || '', -360, -40, 560, 40, { size: 34, font: 'hand' });
    wrapText(ctx, d.controls || '', -360, Math.max(120, gy + 52), 560, 32, { size: 26, font: 'hand', color: '#5D4E6D' });
    draw.pad(ctx, (d.pad && d.pad.layout) || 'move', 330, 10, 1.15);
    ctx.restore();
    // отсчёт
    const left = T.intro - t;
    if (left < 3.2) {
      const n = Math.ceil(left - 0.2);
      const label = n >= 1 ? String(n) : 'Вперёд!';
      const local = 1 - ((left - 0.2) % 1);
      const s = n >= 1 ? 0.6 + popEase(local * 2.5) * 0.4 : 1;
      ctx.save();
      ctx.translate(VW / 2, VH - 120);
      ctx.scale(s, s);
      draw.text(ctx, label, 0, 0, { size: 110, color: n >= 1 ? '#FFE14D' : MINT, outline: 14 });
      ctx.restore();
    }
  };

  function wrapText(ctx, str, x, y, maxW, lh, o) {
    ctx.font = (o.size || 30) + 'px ' + (o.font === 'hand' ? 'Pangolin, cursive' : '"Dela Gothic One", sans-serif');
    const words = String(str).split(' ');
    let line = '', yy = y;
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { draw.text(ctx, line, x, yy, Object.assign({ align: 'left' }, o)); line = w; yy += lh; }
      else line = test;
    }
    if (line) draw.text(ctx, line, x, yy, Object.assign({ align: 'left' }, o));
    return yy;
  }
  draw.wrap = wrapText;

  Party.prototype._drawResults = function (ctx) {
    const groups = this.ranking || [];
    const rows = groups.flat();
    const t = this.t;
    ctx.fillStyle = 'rgba(43,26,61,0.3)'; ctx.fillRect(-400, -400, VW + 800, VH + 800);
    const h = 70 + rows.length * 72;
    const y0 = VH / 2 - h / 2;
    ctx.save();
    const k = popEase(t / 0.4);
    ctx.translate(VW / 2, VH / 2); ctx.scale(k, k); ctx.translate(-VW / 2, -VH / 2);
    draw.panel(ctx, VW / 2 - 380, y0 - 20, 760, h + 30, { r: 24 });
    draw.text(ctx, this.def.name, VW / 2, y0 + 30, { size: 34 });
    rows.forEach((p, i) => {
      const y = y0 + 98 + i * 72;
      const appear = ease((t - 0.3 - i * 0.12) / 0.3);
      if (appear <= 0) return;
      ctx.globalAlpha = appear;
      const medal = p.place === 1 ? '#FFD23F' : p.place === 2 ? '#D9DCE6' : p.place === 3 ? '#E0A46B' : '#FFFFFF';
      ctx.beginPath(); ctx.arc(VW / 2 - 300, y, 24, 0, Math.PI * 2); ctx.fillStyle = medal; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      draw.text(ctx, String(p.place), VW / 2 - 300, y + 2, { size: 24 });
      draw.portrait(ctx, p.look, VW / 2 - 220, y, 56, this.time);
      draw.text(ctx, p.name + (p.bot ? ' (бот)' : ''), VW / 2 - 175, y, { size: 32, font: 'hand', align: 'left' });
      if (p.lastPoints) draw.text(ctx, '+' + p.lastPoints, VW / 2 + 320, y, { size: 34, align: 'right', color: '#1E9E8F' });
      ctx.globalAlpha = 1;
    });
    ctx.restore();
  };

  // банки с вареньем: уровень = очки
  Party.prototype._drawScores = function (ctx) {
    const ps = this.players, n = ps.length;
    ctx.fillStyle = 'rgba(43,26,61,0.25)'; ctx.fillRect(-400, -400, VW + 800, VH + 800);
    draw.panel(ctx, 120, 90, VW - 240, VH - 180, { r: 28 });
    draw.text(ctx, this.round >= this.rounds ? 'Последний раунд сыгран' : 'После раунда ' + this.round + ' из ' + this.rounds, VW / 2, 150, { size: 40 });
    const max = Math.max(5, ...ps.map((p) => p.total));
    const jw = Math.min(130, 1200 / n - 30), gap = Math.min(170, 1240 / n);
    const x0 = VW / 2 - (gap * (n - 1)) / 2;
    const jy = 690, jh = 380;
    ps.forEach((p, i) => {
      const x = x0 + i * gap;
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
      draw.portrait(ctx, p.look, x, jy - jh - 60, 72, this.time + i);
      draw.text(ctx, String(Math.round(p.shownTotal)), x, jy + 40, { size: 36 });
      draw.text(ctx, p.name, x, jy + 82, { size: 22, font: 'hand' });
      if (p.lastPoints && this.t < 2.2) draw.text(ctx, '+' + p.lastPoints, x, jy - jh - 118 - this.t * 20, { size: 30, color: '#1E9E8F' });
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
        draw.text(ctx, p.total + ' очк.', x, ny - 34, { size: 22, color: '#5D4E6D' });
      });
    });
    if (order[0]) {
      const k = popEase((this.t - 1.6) / 0.5);
      if (k > 0) {
        ctx.save(); ctx.translate(VW / 2, 120); ctx.scale(k, k);
        draw.text(ctx, 'Победа: ' + order.filter((p) => p.finalPlace === 1).map((p) => p.name).join(' и '), 0, 0, { size: 64, color: '#FFE14D', outline: 12 });
        ctx.restore();
      }
    }
    if (this.finalFx) this.finalFx.draw(ctx);
  };

  /* ---------------- API для мини-игры ---------------- */
  function makeAPI(party) {
    const def = party.def;
    const G = {
      VW, VH, INK, PAPER, BUTTER, MINT, CLOTH, WOOD, JR,
      players: party.players,
      level: party.level,           // 0..1 — сила ботов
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

      sfx(name, o) { party._sfx(name, o); },
      buzz(p, ms) { if (p && !p.bot && party.h.buzz) party.h.buzz(p.id, ms || 40); },
      shake(n) { if (party.h.shake) party.h.shake(n); },
      status(text) { G.statusText = text || ''; },
      burst(kind, x, y, o) { if (G.fx) try { G.fx.burst(kind, x, y, o || {}); } catch (e) {} },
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
          p.jelly.draw(ctx, { name: o.name === false ? '' : (o.name || p.name), alpha: o.alpha != null ? o.alpha : (p.out ? 0.35 : 1), emote: o.emote || null, ready: false, scale: o.scale || 1 });
        } catch (e) {}
      },
      drawJellies(ctx, o) {
        // выбывших рисуем первыми и бледно
        const list = G.players.filter((p) => p.jelly).sort((a, b) => (b.out - a.out));
        for (const p of list) if (!(o && o.skipOut && p.out)) G.drawJelly(ctx, p, o);
      },

      // выбыл (порядок выбывания идёт в итог)
      eliminate(p, o) {
        if (!p || p.out) return;
        p.out = true;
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
        if (x != null) G.popup((n > 0 ? '+' : '') + n, x, y, n > 0 ? '#1E9E8F' : CLOTH);
      },
      // закончить раунд. order — от лучшего к худшему (элемент — игрок или массив-ничья). Без order — по очкам и выбыванию
      finish(order) { party._finishRound(order || null); },

      _tick(dt, playing) {
        if (playing) {
          G.time += dt;
          G.left = Math.max(0, (def.time || 60) - G.time);
          // боты и ушедшие игроки
          for (const p of G.players) {
            if ((p.bot || p.offline) && !p.out) {
              const was = { a: p.inp.a, b: p.inp.b };
              try { if (party.game.bot) party.game.bot(p, dt); } catch (e) { console.error(e); }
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
})();
