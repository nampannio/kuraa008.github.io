/* ЖЕЛЕЙКИ — турнир на вылет поверх обычной партии (js/party.js).
   party.start(humans, { cup: true, … }) — сетка на 4 (до четырёх человек) или 8 участников, пустые места занимают боты.
   Ход: bracket (сетка) → duel (кто с кем, во что, ставки болельщиков) → intro → play … → [sudden] → [replay] → results → bracket …
   → final (кубок). Финал (а в сетке на четверых и полуфиналы) — до двух побед, каждый раз новая игра. Матчи «бот на бота» решаются прямо на сетке.
   party.players во время матча — только двое; все участники — party.cup.all. */
(function () {
  'use strict';
  const P = window.ZH && ZH.Party && ZH.Party.prototype;
  if (!P) return;
  const { draw, T, INK, PAPER, CLOTH, clamp, rand, pick, shuffle, ease, popEase, drawCrown, thumb, freshFirst, freshMaps } = ZH.kit;
  const VW = 1600, VH = 900, CUR_IN = 0.5;
  const NO_DUEL = ['karaoke', 'ants', 'chairs'];           // хором и против муравьёв — это не дуэль
  const JAMS = ['#FF4F79', '#FF8A3D', '#B455D6', '#2EC4B6', '#4D6BFE'];
  const SIDE = ['#FF6F91', '#5BC0EB'];
  const FALSE_FROM = 1.5;                        // раньше этого нажатия в «кто быстрее» не считаем: могли остаться от игры

  const base = {};
  for (const k of ['start', 'stop', '_advance', '_enter', '_pad', 'findPlayer', 'join', 'vote', 'skip', '_roundLabel', '_curtainLabel', '_resultMsg', '_scoreText']) base[k] = P[k];

  P.start = function (humans, opts) {
    if (!opts || !opts.cup) { this.cup = null; return base.start.call(this, humans, opts); }
    const total = humans.length + (opts.bots === 'auto' || opts.bots == null ? 0 : +opts.bots || 0), size = total > 4 ? 8 : 4;
    const games = ZH.games.filter((g) => !NO_DUEL.includes(g.id) && (!opts.games || opts.games.includes(g.id))).map((g) => g.id);
    this.cup = { size, all: null, cheers: [] };
    const ok = base.start.call(this, humans.slice(0, 8), Object.assign({}, opts, {
      games, bots: size - Math.min(size, humans.length), vote: false, twists: false, rounds: 99,
      length: opts.length === 'long' ? 'normal' : 'short',   // матчей много — заходы короче, чем в вечеринке
    }));
    if (!ok) this.cup = null;
    return ok;
  };

  P.stop = function () { this.cup = null; base.stop.call(this); };

  /* ---------------- сетка ---------------- */
  function build(party) {
    const c = party.cup, n = c.size, seats = n === 8 ? [0, 4, 2, 6, 1, 5, 3, 7] : [0, 2, 1, 3];
    // людей разводим по разным углам сетки, чтобы они встретились как можно позже
    const order = [...shuffle(party.players.filter((p) => !p.bot)), ...shuffle(party.players.filter((p) => p.bot))];
    const slot = [];
    order.forEach((p, i) => { slot[seats[i]] = p; p.fan = 0; p.fanOf = 0; p.cupWins = 0; });
    c.all = party.players.slice();
    c.rounds = [];
    for (let k = n / 2, r = 0; k >= 1; k /= 2, r++) {
      c.rounds.push(Array.from({ length: k }, (_, i) => ({
        r, i, a: r ? null : slot[i * 2], b: r ? null : slot[i * 2 + 1], sa: 0, sb: 0, need: k === 1 || n === 4 ? 2 : 1,   // финал — до двух побед; в маленькой сетке — и полуфиналы, чтобы не вылететь с одной игры
        win: null, showAt: 0,
      })));
    }
    c.used = [];
  }
  const loser = (m) => (m.win === m.a ? m.b : m.a);
  function stage(c, m) {
    const left = c.rounds.length - 1 - m.r;
    return left === 0 ? 'Финал' : (left === 1 ? 'Полуфинал ' : 'Четвертьфинал ') + (m.i + 1);
  }
  const isFinal = (c, m) => m.r === c.rounds.length - 1;
  const nextMatch = (c) => c.rounds.flat().find((m) => !m.win && m.a && m.b);
  function settle(c, m, who, at) {
    m.win = who; m.showAt = at;
    who.cupWins++;
    const up = c.rounds[m.r + 1] && c.rounds[m.r + 1][m.i >> 1];
    if (up) up[m.i % 2 ? 'b' : 'a'] = who;
  }

  P._advance = function () {
    if (!this.cup) return base._advance.call(this);
    if (!this.cup.rounds) build(this);
    this._cupNext();
  };

  // что дальше: ещё игра финала, следующий матч или кубок
  P._cupNext = function () {
    const c = this.cup, m = c.cur;
    this._destroyGame(); this.game = null; this.G = null; this.def = null;
    this.players = c.all.slice();
    this.clearInputs();
    if (m && !m.win) { this._enter('duel'); return; }
    this._enter('bracket');
  };

  // разбор сетки: бот на бота — сразу, по одному, чтобы было видно; дальше — матч с человеком или кубок
  P._cupPlan = function () {
    const c = this.cup;
    if (c.cur && c.cur.win) c.cur.showAt = this.time + 1;   // только что сыгранный матч
    let at = this.time + (c.cur ? 2 : 2.4);
    c.cur = null;
    for (;;) {
      const m = nextMatch(c);
      if (!m) break;
      if (!m.a.bot || !m.b.bot) { c.cur = m; break; }
      const w = Math.random() < 0.5 ? m.a : m.b;
      if (w === m.a) { m.sa = m.need; m.sb = m.need - 1; } else { m.sb = m.need; m.sa = m.need - 1; }
      settle(c, m, w, at);
      at += 0.9;
    }
    c.wait = at - this.time + 1.7;
  };

  /* ---------------- фазы ---------------- */
  P._enter = function (phase) {
    const c = this.cup;
    if (!c) return base._enter.call(this, phase);
    if (phase === 'scores') { this._cupNext(); return; }
    if (phase === 'results') {
      const m = c.cur, w = this.players.find((p) => p.place === 1) || this.players[0];
      for (const p of this.players) { p.lastPoints = 0; p.total = p.shownTotal = 0; }
      if (m && !m.win) {
        if (w === m.a) m.sa++; else m.sb++;
        c.last = w;
        if (Math.max(m.sa, m.sb) >= m.need) settle(c, m, w, 0);
        for (const [p, side] of c.bets) {
          p.fanOf++;
          const hit = (side ? m.b : m.a) === w;
          if (hit) p.fan++;
          if (!p.bot && this.h.sendTo) this.h.sendTo(p.id, { t: 'toast', text: hit ? 'Верно! Очко болельщика твоё' : 'Мимо! Дальше ' + w.name });
        }
        c.bets.clear();
      }
      base._enter.call(this, phase);
      return;
    }
    if (phase === 'final') { this._cupFinal(); return; }
    if (phase !== 'bracket' && phase !== 'duel' && phase !== 'sudden') { base._enter.call(this, phase); return; }
    this.phase = phase;
    this.t = 0;
    if (phase !== 'sudden') {
      if (!this.curtain) this.curtain = { color: pick(JAMS), label: this._curtainLabel(phase), sub: '' };
      this.curtain.out = true; this.curtain.t = 0;
    }
    if (phase === 'bracket') {
      this._cupPlan();
      this._pad({ layout: 'none', title: 'Турнир', goal: 'Смотри сетку на большом экране', phase: 'play' });
      this._sfx('whistle', { vol: 0.5 });
    } else if (phase === 'duel') this._cupDuel();
    else {
      c.sud = { go: rand(3, 5.6), win: null, early: null, bot: rand(0.3, 0.62), at: 0, lit: false };
      this.clearInputs();
      this._pad({ layout: 'tap', a: 'Хватай!', title: 'Ничья!', goal: 'Жди сигнала «ЖМИ!» на экране. Раньше времени — проигрыш', phase: 'play' });
      this._sfx('whistle', { vol: 0.6 });
    }
  };

  P._cupDuel = function () {
    const c = this.cup, m = c.cur;
    // игра матча: в этом турнире ещё не было; кончились — начинаем заново
    let left = this.pool.filter((g) => !c.used.includes(g.id));
    if (!left.length) { c.used = c.used.slice(-1); left = this.pool.filter((g) => !c.used.includes(g.id)); }
    const def = freshFirst(left.length ? left : this.pool)[0], map = (def.maps && def.maps.length) ? freshMaps(def)[0] : null;
    c.used.push(def.id);
    c.game = def; c.map = map;
    this.queue[this.round] = def; this._mapPick = map ? map.id : null;
    c.bets = new Map();
    c.fans = c.all.filter((p) => p !== m.a && p !== m.b);
    for (const p of c.fans) p._vt = rand(1.5, 4);
    c.duelEnd = c.fans.some((p) => !p.bot && !p.offline) ? 11 : 5.2;
    const other = (p) => (p === m.a ? m.b : m.a);
    c.duelPad = (p) => (p === m.a || p === m.b
      ? { layout: 'none', title: 'Твой матч!', goal: 'Соперник — ' + other(p).name + '. Игра: ' + def.name, phase: 'play' }
      : { layout: 'vote', title: 'Кто победит?', goal: 'Угадаешь — получишь очко болельщика', phase: 'vote', options: [{ name: m.a.name }, { name: m.b.name }] });
    this._pad({ layout: 'none', title: def.name, phase: 'play' });
    this._sfx('fanfare', { vol: 0.5 });
  };

  P._cupFinal = function () {
    const c = this.cup, all = c.all, fin = c.rounds[c.rounds.length - 1][0];
    this.players = all.slice();
    this.phase = 'final'; this.t = 0;
    if (!this.curtain) this.curtain = { color: pick(JAMS), label: 'Кубок!', sub: '' };
    this.curtain.out = true; this.curtain.t = 0;
    // место — по тому, до какого круга дошли: 1, 2, 3–3, 5–5–5–5
    for (const p of all) p.finalPlace = 1;
    for (const m of c.rounds.flat()) if (m.win) loser(m).finalPlace = m === fin ? 2 : c.rounds[m.r].length + 1;
    for (const p of all) p.total = p.shownTotal = p.cupWins;
    this.finalOrder = all.slice().sort((a, b) => a.finalPlace - b.finalPlace || b.fan - a.fan);
    const fans = all.filter((p) => p.fan > 0).sort((a, b) => b.fan - a.fan || a.bot - b.bot || a.fanOf - b.fanOf);
    c.topFan = fans[0] || null;
    this._photo();
    this._pad({ layout: 'none', title: 'Кубок турнира', phase: 'final' });
    this._sfx('fanfare', { vol: 0.8 });
    for (const p of all) {
      if (p.bot || !this.h.sendTo) continue;
      const pl = p.finalPlace;
      this.h.sendTo(p.id, {
        t: 'result', final: true, place: pl, total: p.cupWins, of: all.length, f: this._facts(p, true),
        big: pl === 1 ? 'Кубок твой!' : pl === 2 ? 'Серебро турнира!' : pl === 3 ? 'Полуфинал!' : 'Четвертьфинал',
        sub: 'Побед: ' + p.cupWins + (p.fanOf ? ', верных ставок: ' + p.fan : ''),
      });
    }
    this.finalFx = window.FX ? FX.create() : null;
  };

  // вызывается из party.update в «наших» фазах и в конце итогов
  P._updateCup = function (dt) {
    const c = this.cup, ph = this.phase, m = c.cur;
    for (const q of c.cheers) q.t += dt;
    if (c.cheers.length && c.cheers[0].t > 2.4) c.cheers.shift();
    if (ph === 'results') this._curtainIn(T.results - this.t, m && !m.win ? 'duel' : 'bracket');
    if (ph === 'bracket') {
      for (const r of c.rounds) for (const x of r) if (x.win && !x.rung && this.time >= x.showAt) { x.rung = true; this._sfx('pop', { vol: 0.6, pitch: 0.9 + x.r * 0.2 }); }
      const next = m ? 'duel' : 'final';
      this._curtainIn(c.wait - this.t, next);
      if (this.t >= c.wait) this._enter(next);
    } else if (ph === 'duel') {
      for (const p of c.fans) {
        if (p.bot || p.offline) { if (!c.bets.has(p) && this.t >= p._vt) this.vote(p.id, Math.random() < 0.5 ? 0 : 1); continue; }
        if (p.inp.x < -0.65) this.vote(p.id, 0); else if (p.inp.x > 0.65) this.vote(p.id, 1);
      }
      const hs = c.fans.filter((p) => !p.bot && !p.offline);
      if (hs.length && this.t > 3 && c.duelEnd - this.t > 2.4 && hs.every((p) => c.bets.has(p))) c.duelEnd = this.t + 2.4;
      this._curtainIn(c.duelEnd - this.t, 'intro');
      if (this.t >= c.duelEnd) { this.players = [m.a, m.b]; this.clearInputs(); this._nextRound(); }
    } else if (ph === 'sudden') {
      const S = c.sud, [a, b] = this.players;
      if (this.G) { this.G.frozen = true; this.G._tick(dt, false); }
      if (!S.win) {
        const lit = this.t >= S.go;
        if (lit && !S.lit) { S.lit = true; this._sfx('go', { vol: 0.9 }); for (const p of this.players) if (!p.bot && this.h.buzz) this.h.buzz(p.id, 120); }
        const hit = this.players.filter((p) => (p.bot || p.offline ? lit && this.t >= S.go + S.bot + (p === b ? 0.04 : 0) : p.inp.aPressed || p.inp.bPressed));
        if (hit.length && this.t > FALSE_FROM) {
          const p = pick(hit);
          if (lit) S.win = p; else { S.early = p; S.win = p === a ? b : a; }
        } else if (this.t > S.go + 4) S.win = pick([a, b]);
        if (S.win) { S.at = this.t; this._sfx(S.early ? 'lose' : 'coin', { vol: 0.8 }); if (this.h.shake) this.h.shake(8); }
      } else if (this.t > S.at + 2) {
        const w = S.win;
        this.phase = 'play'; this._sudden = true;
        this._finishRound([w, w === a ? b : a]);
        this._sudden = false;
      }
    }
  };

  // ничья в матче — «кто быстрее». Вызывается из _finishRound
  P._cupTie = function (groups) {
    if (!this.cup || this._sudden || groups.length > 1) return false;
    this._enter('sudden');
    return true;
  };

  P.skip = function () {
    if (!this.cup) return base.skip.call(this);
    if (!this.active || (this.curtain && !this.curtain.out)) return false;
    const c = this.cup, ph = this.phase;
    if (ph === 'bracket') { for (const m of c.rounds.flat()) if (m.win) m.showAt = Math.min(m.showAt, this.time); this.t = Math.max(this.t, c.wait - CUR_IN); }
    else if (ph === 'duel') c.duelEnd = Math.min(c.duelEnd, this.t + CUR_IN);
    else if (ph === 'results') this.t = Math.max(this.t, T.results - CUR_IN);
    else if (ph === 'sudden') return false;      // пять секунд — и так решится
    else return base.skip.call(this);
    return true;
  };

  /* ---------------- люди: пульты, ставки, крики, опоздавшие ---------------- */
  P.findPlayer = function (id) { return this.cup && this.cup.all ? this.cup.all.find((p) => p.id === id) : base.findPlayer.call(this, id); };

  P._pad = function (spec) {
    const c = this.cup;
    if (!c || !c.all) return base._pad.call(this, spec);
    const ph = this.phase, duel = ph === 'duel', match = !duel && ph !== 'bracket' && ph !== 'final';
    if (!this.h.pad) return;
    const [a, b] = this.players;
    this.h.pad(spec, (pid) => {
      const p = this.findPlayer(pid);
      if (!p) return { layout: 'none', title: 'Идёт турнир', goal: 'Садись за стол в следующей партии', phase: 'results' };
      if (duel) return c.duelPad(p);
      if (!match || p === a || p === b) return spec;
      return { layout: 'none', title: a.name + ' — ' + b.name, goal: 'Болей! Жми «Эмоции» — их увидят на экране', phase: spec.phase === 'results' ? 'results' : 'play' };
    });
  };

  P.vote = function (pid, i) {
    if (!this.cup) return base.vote.call(this, pid, i);
    const c = this.cup, p = this.findPlayer(pid);
    i = i | 0;
    if (!p || this.phase !== 'duel' || !c.fans.includes(p) || (i !== 0 && i !== 1) || c.bets.get(p) === i || this.t > c.duelEnd - 0.3) return;
    c.bets.set(p, i);
    this._sfx('pop', { vol: 0.5, pitch: 1 + i * 0.15 });
  };

  // эмоция с телефона зрителя: выглядывает снизу и кричит
  P.cheer = function (pid, text) {
    const c = this.cup, p = c && c.all && this.findPlayer(pid);
    if (!p || !text) return;
    const mine = c.cheers.find((q) => q.p === p);
    if (mine) { if (mine.t > 0.6) { mine.text = text; mine.t = 0.25; } return; }
    const busy = c.cheers.map((q) => q.slot);
    let slot = 0; while (busy.includes(slot)) slot++;
    c.cheers.push({ p, text, t: 0, slot });
  };

  // опоздавший садится на место бота, который ещё в турнире и сейчас не играет
  P.join = function (who) {
    if (!this.cup) return base.join.call(this, who);
    const c = this.cup;
    if (!this.active || !who || !c.all || this.findPlayer(who.pid) || this.phase === 'final') return false;
    const live = c.rounds.flat().filter((m) => !m.win), playing = c.cur ? [c.cur.a, c.cur.b] : [];
    const bot = c.all.find((p) => p.bot && !playing.includes(p) && live.some((m) => m.a === p || m.b === p));
    if (!bot) return false;
    const p = this._makeHuman(who, new Set(c.all.filter((q) => q !== bot).map((q) => q.look.flavor)));
    Object.assign(p, { fan: bot.fan, fanOf: bot.fanOf, cupWins: bot.cupWins });
    c.all[c.all.indexOf(bot)] = p;
    for (const m of c.rounds.flat()) for (const k of ['a', 'b', 'win']) if (m[k] === bot) m[k] = p;
    if (c.fans && c.fans.includes(bot)) { c.fans[c.fans.indexOf(bot)] = p; if (c.bets) c.bets.delete(bot); }
    const i = this.players.indexOf(bot);
    if (i >= 0) this.players[i] = p;
    this._sfx('pop', { vol: 0.7 });
    return true;
  };

  /* ---------------- подписи ---------------- */
  P._roundLabel = function (n) {
    const c = this.cup;
    if (!c) return base._roundLabel.call(this, n);
    const m = c.cur;
    return m ? stage(c, m) + (m.need > 1 && m.sa + m.sb ? ', счёт ' + m.sa + ':' + m.sb : '') : 'Турнир';
  };
  P._curtainLabel = function (phase) {
    if (!this.cup) return base._curtainLabel.call(this, phase);
    if (phase === 'bracket') return this.cup.last ? 'Кто дальше?' : 'Турнир!';
    if (phase === 'final') return 'Кубок!';
    if (phase === 'setgo') return base._curtainLabel.call(this, phase);
    return this._roundLabel();
  };
  P._resultMsg = function (p) {
    const msg = base._resultMsg.call(this, p), c = this.cup;
    if (!c) return msg;
    const m = c.cur, won = p === c.last;
    msg.pts = '';
    if (!m.win) { msg.big = won ? 'Игра за тобой!' : 'Игра соперника'; msg.sub = 'Счёт ' + m.sa + ':' + m.sb; }
    else if (isFinal(c, m)) { msg.big = won ? 'Кубок твой!' : 'Серебро!'; msg.sub = 'Счёт финала ' + m.sa + ':' + m.sb; }
    else { msg.big = won ? 'Проходишь дальше!' : 'Вылет'; msg.sub = won ? 'Впереди ' + (m.r === c.rounds.length - 2 ? 'финал' : 'полуфинал') : 'Теперь болей и угадывай победителей'; }
    return msg;
  };
  P._scoreText = function (p) {
    if (!this.cup) return base._scoreText.call(this, p);
    return 'побед: ' + p.cupWins;
  };

  /* ---------------- рисование ---------------- */
  function fit(ctx, s, w, size, font) {   // уменьшить надпись, чтобы влезла
    ctx.font = size + 'px ' + (font === 'hand' ? 'Pangolin, cursive' : '"Dela Gothic One", sans-serif');
    const k = w / ctx.measureText(s).width;
    return k < 1 ? size * k : size;
  }

  function cupShape(ctx, x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(Math.sin(t * 2.2) * 0.04);
    ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const d of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(d * 62, -62); ctx.bezierCurveTo(d * 122, -74, d * 116, 10, d * 44, 14);
      ctx.lineWidth = 24; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 11; ctx.strokeStyle = '#FFD23F'; ctx.stroke();
    }
    ctx.lineWidth = 7; ctx.strokeStyle = INK;
    ctx.fillStyle = '#C98B55'; draw.rr(ctx, -52, 78, 104, 34, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#F2B824'; ctx.beginPath(); ctx.moveTo(-15, 34); ctx.lineTo(15, 34); ctx.lineTo(28, 80); ctx.lineTo(-28, 80); ctx.closePath(); ctx.fill(); ctx.stroke();
    // желе с горкой
    ctx.fillStyle = '#FF4F79'; ctx.beginPath(); ctx.moveTo(-58, -78);
    const w = Math.sin(t * 5) * 4;
    ctx.bezierCurveTo(-56, -128 + w, 56, -128 - w, 58, -78); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(-22, -100, 12, 6, -0.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#FFD23F'; ctx.beginPath(); ctx.moveTo(-68, -80); ctx.lineTo(68, -80); ctx.bezierCurveTo(66, 10, 34, 40, 0, 40); ctx.bezierCurveTo(-34, 40, -66, 10, -68, -80); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-40, -40, 8, 24, 0.15, 0, 7); ctx.fill();
    ctx.fillStyle = INK; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * 18, -32, 6, 0, 7); ctx.fill(); }
    ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, -24, 13, 0.25, Math.PI - 0.25); ctx.stroke();
    ctx.restore();
  }

  // табличка участника на сетке
  function plate(ctx, party, p, x, y, w, o) {
    const h = 62;
    ctx.save(); ctx.translate(x + w / 2, y);
    if (o.k !== 1) ctx.scale(o.k, o.k);
    if (!p) {
      ctx.setLineDash([12, 10]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(43,26,61,0.35)'; draw.rr(ctx, -w / 2, -h / 2, w, h, 16); ctx.stroke(); ctx.setLineDash([]);
      draw.text(ctx, '?', 0, 2, { size: 28, color: 'rgba(43,26,61,0.4)' });
      ctx.restore(); return;
    }
    draw.panel(ctx, -w / 2, -h / 2, w, h, { r: 16, lw: 4, fill: o.won ? '#FFE14D' : o.lost ? '#E9E1DA' : '#FFF', shadow: !o.lost });
    if (o.lost) ctx.globalAlpha = 0.55;
    draw.portrait(ctx, p.look, -w / 2 + 34, 0, 50, party.time + x);
    draw.text(ctx, p.name, -w / 2 + 66, 2, { size: fit(ctx, p.name, w - 66 - (o.score != null ? 50 : 14), 28, 'hand'), font: 'hand', align: 'left' });
    if (o.score != null) draw.text(ctx, String(o.score), w / 2 - 26, 2, { size: 28 });
    ctx.restore();
  }

  P._drawBracket = function (ctx) {
    const c = this.cup, now = this.time, R = c.rounds, last = R.length - 1;
    const seen = (m) => m.win && now >= m.showAt;
    draw.table(ctx, 850);
    draw.panel(ctx, 50, 34, 1500, 790, { r: 30, lw: 6 });
    ctx.strokeStyle = 'rgba(77,107,254,0.13)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let y = 150; y < 810; y += 44) { ctx.moveTo(56, y); ctx.lineTo(1544, y); }
    ctx.stroke();
    draw.text(ctx, 'Турнир', VW / 2, 92, { size: 58 });
    // где стоит матч: левая половина сетки идёт к кубку слева, правая — справа
    const W = c.size === 8 ? 236 : 300, xs = c.size === 8 ? [84, 366] : [150], cy = 480;
    const pos = (m) => {
      if (m.r === last) return null;
      const half = R[m.r].length / 2, right = m.i >= half, j = m.i % half;
      return { x: right ? VW - xs[m.r] - W : xs[m.r], y: half === 1 ? cy : cy - 165 + j * 330, right };
    };
    const FW = 270, fy = [560, 640], fx = VW / 2 - FW / 2;
    // дорожки
    for (const r of R) for (const m of r) {
      const a = pos(m); if (!a) continue;
      const up = R[m.r + 1][m.i >> 1], b = pos(up), x0 = a.right ? a.x : a.x + W, s = a.right ? -1 : 1;
      const x1 = b ? (a.right ? b.x + W : b.x) : (a.right ? fx + FW : fx), y1 = b ? b.y + (m.i % 2 ? 36 : -36) : fy[m.i % 2];
      const xm = x0 + s * Math.abs(x1 - x0) / 2, on = seen(m);
      ctx.beginPath(); ctx.moveTo(x0 + s * 10, a.y - 36); ctx.lineTo(x0 + s * 10, a.y + 36); ctx.moveTo(x0 + s * 10, a.y); ctx.lineTo(xm, a.y); ctx.lineTo(xm, y1); ctx.lineTo(x1, y1);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.lineWidth = on ? 13 : 5; ctx.strokeStyle = on ? INK : 'rgba(43,26,61,0.35)'; ctx.stroke();
      if (on) { ctx.lineWidth = 6; ctx.strokeStyle = '#FFB627'; ctx.stroke(); }
    }
    const cur = c.cur, curOn = cur && this.t > c.wait - 1.8;
    const pair = (m, x, y0, y1, w) => {
      const up = m.r > 0 ? [R[m.r - 1][m.i * 2], R[m.r - 1][m.i * 2 + 1]] : null;
      if (m === cur && curOn) {
        const g = 8 + Math.sin(now * 7) * 3;
        draw.rr(ctx, x - 12 - g / 2, y0 - 43 - g / 2, w + 24 + g, y1 - y0 + 86 + g, 24); ctx.fillStyle = 'rgba(255,79,121,0.2)'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#FF4F79'; ctx.stroke();
      }
      [m.a, m.b].forEach((p, i) => {
        const ready = !up || seen(up[i]), k = up && ready ? popEase((now - up[i].showAt) / 0.4) : 1;
        const won = seen(m) && m.win === p, lost = seen(m) && m.win !== p;
        plate(ctx, this, ready ? p : null, x, i ? y1 : y0, w, { k: Math.max(0.01, k), won, lost, score: m.need > 1 && m.sa + m.sb && (m !== cur ? seen(m) : true) ? (i ? m.sb : m.sa) : null });
      });
    };
    for (const r of R) for (const m of r) { const a = pos(m); if (a) pair(m, a.x, a.y - 36, a.y + 36, W); }
    cupShape(ctx, VW / 2, 318, 1.25, now);
    draw.text(ctx, 'Финал', VW / 2, 500, { size: 32 });
    pair(R[last][0], fx, fy[0], fy[1], FW);
    // что происходит
    let msg = 'Разыгрываем сетку…';
    if (curOn) msg = 'Сейчас играют: ' + cur.a.name + ' и ' + cur.b.name;
    else if (!cur && seen(R[last][0])) msg = 'Кубок нашёл хозяина!';
    else if (c.last && this.t < 2) msg = c.last.name + ' идёт дальше!';
    const mw = Math.min(1000, (ctx.font = '34px Pangolin, cursive', ctx.measureText(msg).width + 60));
    draw.panel(ctx, VW / 2 - mw / 2, 728, mw, 62, { r: 16, fill: '#FFE14D', lw: 4 });
    draw.text(ctx, msg, VW / 2, 760, { size: 34, font: 'hand' });
  };

  P._drawDuel = function (ctx) {
    const c = this.cup, m = c.cur, t = this.t - 0.55;
    draw.table(ctx, 800);
    const title = this._roundLabel();
    draw.text(ctx, title, VW / 2, 76, { size: 60, color: '#FFF', outline: 14 });
    [m.a, m.b].forEach((p, i) => {
      const s = i ? 1 : -1, k = ease(clamp(t / 0.55, 0, 1)), x = VW / 2 + s * 500 + s * (1 - k) * 700, y = 400;
      ctx.save(); ctx.translate(x, y); ctx.rotate(s * 0.018);
      draw.panel(ctx, -210, -240, 420, 480, { r: 32, lw: 6, fill: SIDE[i] });
      ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.beginPath(); ctx.arc(0, -36, 158, 0, 7); ctx.fill();
      const hop = Math.abs(Math.sin(this.time * 4 + i * 1.3)) * 14;
      draw.portrait(ctx, p.look, 0, -26 - hop, 220, this.time + i);
      draw.panel(ctx, -180, 138, 360, 74, { r: 18, lw: 4, shadow: false });
      draw.text(ctx, p.name, 0, 177, { size: fit(ctx, p.name, 320, 42) });
      if (m.need > 1 && m.sa + m.sb) { draw.panel(ctx, s * 150 - 42, -262, 84, 84, { r: 42, lw: 5, fill: '#FFE14D' }); draw.text(ctx, String(i ? m.sb : m.sa), s * 150, -218, { size: 48 }); }
      ctx.restore();
      // болельщики под своим игроком
      const fans = c.fans.filter((f) => c.bets.get(f) === i);
      fans.forEach((f, j) => draw.portrait(ctx, f.look, x + (j - (fans.length - 1) / 2) * 66, 716 - Math.abs(Math.sin(this.time * 7 + j)) * 10, 60, this.time + j));
    });
    // игра матча
    const k = popEase((t - 0.35) / 0.45);
    if (k > 0) {
      const g = c.game, pic = thumb(g.id, c.map && c.map.id);
      ctx.save(); ctx.translate(VW / 2, 410); ctx.scale(k, k);
      draw.panel(ctx, -245, -150, 490, 400, { r: 26, lw: 5 });
      ctx.save(); draw.rr(ctx, -225, -130, 450, 253, 14); ctx.fillStyle = '#F3E9DC'; ctx.fill(); ctx.clip();
      if (pic) ctx.drawImage(pic, -225, -130, 450, 253);
      ctx.restore(); draw.rr(ctx, -225, -130, 450, 253, 14); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      draw.text(ctx, g.name, 0, 162, { size: fit(ctx, g.name, 440, 36) });
      draw.text(ctx, c.map ? 'Карта: ' + c.map.name : (g.dim === '3d' ? 'Объёмная игра' : 'Игра на столе'), 0, 210, { size: 26, font: 'hand', color: '#5D4E6D' });
      ctx.rotate(-0.05 + Math.sin(this.time * 5) * 0.02);
      draw.text(ctx, 'VS', 0, -190, { size: 104, color: '#FFE14D', outline: 20 });
      ctx.restore();
    }
    // ставки
    const people = c.fans.filter((p) => !p.bot && !p.offline), wait = people.filter((p) => !c.bets.has(p));
    const text = !people.length ? 'Приготовьтесь!' : wait.length ? 'Кто победит? Голосуйте с телефона: ' + Math.max(0, Math.ceil(c.duelEnd - this.t)) : 'Ставки сделаны!';
    ctx.font = '34px Pangolin, cursive';
    const w = ctx.measureText(text).width + 60;
    draw.panel(ctx, VW / 2 - w / 2, 812, w, 60, { r: 16, fill: '#FFE14D', lw: 4 });
    draw.text(ctx, text, VW / 2, 843, { size: 34, font: 'hand' });
  };

  P._drawSudden = function (ctx) {
    const S = this.cup.sud, t = this.t, k = popEase(t / 0.4);
    ctx.fillStyle = 'rgba(43,26,61,0.45)'; ctx.fillRect(-400, -400, VW + 800, VH + 800);
    ctx.save(); ctx.translate(VW / 2, VH / 2); ctx.scale(k, k);
    draw.panel(ctx, -560, -270, 1120, 540, { r: 32, lw: 6 });
    draw.text(ctx, 'Ничья! Кто быстрее?', 0, -212, { size: 50 });
    this.players.forEach((p, i) => {
      const s = i ? 1 : -1, win = S.win === p, hop = win ? Math.abs(Math.sin(this.time * 9)) * 30 : 0;
      draw.portrait(ctx, p.look, s * 390, 0 - hop, 180, this.time + i);
      if (win) drawCrown(ctx, s * 390, -112 - hop, 1.4);
      draw.text(ctx, p.name, s * 390, 142, { size: fit(ctx, p.name, 280, 36) });
      if (S.early === p) draw.text(ctx, 'Рано!', s * 390, 194, { size: 36, color: CLOTH });
    });
    const lit = t >= S.go || S.win && !S.early, r = 150 + (lit ? Math.sin(this.time * 14) * 8 : Math.sin(this.time * 3) * 3);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(8, 28, r, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 20, r, 0, 7); ctx.fillStyle = lit ? '#8EDB4F' : '#FF6F91'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(-60, -58, 34, 17, -0.6, 0, 7); ctx.fill();
    draw.text(ctx, S.win ? 'Есть!' : lit ? 'ЖМИ!' : 'Жди…', 0, 26, { size: 66, color: '#FFF', outline: 14 });
    draw.text(ctx, S.win ? S.win.name + ' забирает матч' : 'Нажмёшь раньше сигнала — проиграешь', 0, 234, { size: 28, font: 'hand', color: '#5D4E6D' });
    ctx.restore();
  };

  // поверх обычных экранов: крики зрителей, кто прошёл, кубок на пьедестале
  P._drawCup = function (ctx) {
    const c = this.cup, ph = this.phase;
    if (ph === 'bracket') this._drawBracket(ctx);
    else if (ph === 'duel') this._drawDuel(ctx);
    else if (ph === 'sudden') this._drawSudden(ctx);
    else if (ph === 'results' && c.last && this.t > 0.7) {
      const m = c.cur, k = popEase((this.t - 0.7) / 0.35);
      const s = m && !m.win ? 'Счёт ' + m.sa + ':' + m.sb : m && isFinal(c, m) ? c.last.name + ' берёт кубок!' : c.last.name + ' проходит дальше!';
      ctx.save(); ctx.translate(VW / 2, 690); ctx.scale(k, k); ctx.rotate(-0.012);
      ctx.font = '42px "Dela Gothic One", sans-serif';
      const w = ctx.measureText(s).width + 80;
      draw.panel(ctx, -w / 2, -40, w, 80, { r: 20, fill: '#FFE14D', lw: 5 }); draw.text(ctx, s, 0, 2, { size: 42 });
      ctx.restore();
    } else if (ph === 'final') {
      const k = popEase((this.t - 1.3) / 0.5);
      if (k > 0) cupShape(ctx, VW / 2, 690, 0.95 * k, this.time);   // кубок — на ярусе победителя
      const f = c.topFan, a = ease(clamp((this.t - 2.6) / 0.5, 0, 1));
      if (f && a > 0) {
        ctx.save(); ctx.translate(1330 + (1 - a) * 500, 300); ctx.rotate(0.03);
        draw.panel(ctx, -200, -62, 400, 124, { r: 22, lw: 5, fill: '#D6F0FF' });
        draw.portrait(ctx, f.look, -142, 2, 84, this.time);
        draw.text(ctx, 'Лучший болельщик', -84, -30, { size: 24, font: 'hand', align: 'left', color: '#5D4E6D' });
        draw.text(ctx, f.name, -84, 4, { size: fit(ctx, f.name, 260, 32), align: 'left' });
        draw.text(ctx, 'верных ставок: ' + f.fan + ' из ' + f.fanOf, -84, 38, { size: 22, font: 'hand', align: 'left', color: '#5D4E6D' });
        ctx.restore();
      }
    }
    for (const q of c.cheers) {
      const k = popEase(Math.min(q.t / 0.3, (2.4 - q.t) / 0.25)), x = 1530 - q.slot * 150;
      if (k <= 0) continue;
      draw.portrait(ctx, q.p.look, x, 900 - 36 * k, 84, this.time + q.slot);
      ctx.save(); ctx.translate(x - 6, 806); ctx.scale(k, k);
      ctx.font = '26px Pangolin, cursive';
      const w = Math.max(70, ctx.measureText(q.text).width + 30);
      draw.panel(ctx, -w / 2, -22, w, 44, { r: 16, lw: 3, shadow: false }); draw.text(ctx, q.text, 0, 1, { size: 26, font: 'hand' });
      ctx.restore();
    }
  };
})();
