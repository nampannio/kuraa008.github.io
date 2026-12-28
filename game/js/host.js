// ЖЕЛЕЙКИ — большой экран: кухонный стол, меню на холодильнике, лобби
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const VW = 1600, VH = 900;
  const TABLE_Y = 820;

  const canvas = $('world');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1, S = 1, OX = 0, OY = 0;

  // ---------------- настройки ----------------
  const SETTINGS_KEY = 'zheleyki-host-settings';
  const DEFAULTS = { rounds: 5, pick: 'vote', length: 'normal', dims: 'all', bots: 'auto', botLevel: 'auto', shake: true, twists: true, replay: true, gfx: 'auto', sfx: 0.7, music: true, season: 'auto', own: [], lang: /^kk/i.test(navigator.language || '') ? 'kk' : 'ru' };
  let settings = { ...DEFAULTS };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {}
  if (![5, 7, 10, 15, 20, 30].includes(settings.rounds)) settings.rounds = 5;   // старые сохранения (3 раунда)
  if (!['own', 'random', 'vote'].includes(settings.pick)) settings.pick = 'vote';
  settings.own = (Array.isArray(settings.own) ? settings.own : []).filter((o) => o && typeof o.g === 'string').slice(0, 30);

  // всё про партию — на экране «Начать» (js/setup.js); в «Настройках» только звук и картинка
  const PARTY_ROWS = [
    { key: 'rounds', label: 'Раундов в партии', values: [5, 7, 10, 15, 20, 30] },
    { key: 'pick', label: 'Выбор игр', values: ['own', 'random', 'vote'] },
    { key: 'length', label: 'Длина игр', values: ['short', 'normal', 'long'] },
    { key: 'dims', label: 'Какие игры', values: ['all', '2d', '3d'] },
    { key: 'twists', label: 'Сюрпризы раундов', values: [true, false] },
    { key: 'replay', label: 'Повтор момента', values: [true, false] },
    { key: 'bots', label: 'Боты', values: ['auto', 0, 1, 2, 3, 4, 5, 6, 7] },
    { key: 'botLevel', label: 'Боты играют', values: ['auto', 'easy', 'normal', 'hard'] },
  ];
  const SETTING_ROWS = [
    { key: 'lang', label: 'Тіл / Язык', values: ['ru', 'kk'] },
    { key: 'sfx', label: 'Громкость', values: [0, 0.3, 0.5, 0.7, 1] },
    { key: 'music', label: 'Мелодия', values: [true, false] },
    { key: 'shake', label: 'Тряска экрана', values: [true, false] },
    { key: 'gfx', label: 'Графика 3D', values: ['auto', 'low', 'high'] },
    { key: 'season', label: 'Новый год на кухне', values: ['auto', true, false] },
  ];
  const rowOf = (key) => PARTY_ROWS.find((r) => r.key === key) || SETTING_ROWS.find((r) => r.key === key);
  function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {} }

  function showValue(key, v) {
    if (key === 'lang') return v === 'kk' ? 'Қазақша' : 'Русский';
    if (key === 'bots') return v === 'auto' ? 'сами добавятся' : v === 0 ? 'без ботов' : String(v);
    if (key === 'botLevel') return { auto: 'под вас', easy: 'слабо', normal: 'нормально', hard: 'сильно' }[v];
    if (key === 'pick') return { own: 'свой список', random: 'случайно', vote: 'голосование' }[v];
    if (key === 'length') return { short: 'короткие', normal: 'обычные, от минуты', long: 'длинные, от двух минут' }[v];
    if (key === 'dims') return { all: '2D и 3D вперемешку', '2d': 'только 2D', '3d': 'только 3D' }[v];
    if (key === 'season') return v === 'auto' ? 'по календарю' : v ? 'вкл' : 'выкл';
    if (key === 'gfx') return { auto: 'сама подстроится', low: 'быстрая', high: 'красивая' }[v];
    if (key === 'sfx') return v === 0 ? 'без звука' : Math.round(v * 100) + '%';
    if (key === 'music' || key === 'shake' || key === 'twists' || key === 'replay') return v ? 'вкл' : 'выкл';
    return String(v);
  }

  function setSetting(key, value) {
    const row = rowOf(key);
    if (!row) return;
    if (key === 'sfx') {                       // громкость — любое число 0..1 (ползунок на телефоне)
      value = Math.round(clamp(+value || 0, 0, 1) * 20) / 20;
    } else if (!row.values.some((v) => v === value)) return;
    settings[key] = value;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
    applySeason();
    applySound();
    applyGfx();
    if (key === 'lang') applyLang();
    if (screen === 'settings') renderCard();
    if (screen === 'setup') setup.changed(key);
    renderLobbyBar();
    sendScreenAll();
  }

  // язык: переключатель на столе и в настройках; телефоны берут его отсюда, пока игрок не выбрал свой
  function applyLang() {
    LANG.set(settings.lang);
    $('lang').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === settings.lang)));
  }
  $('lang').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { play('move'); setSetting('lang', b.dataset.l); b.blur(); } });

  // Новый год: украшенная кухня и своя мелодия в меню
  let festive = false, yearSeen = new Date().getFullYear();
  function applySeason() {
    const B = window.BACKDROP;
    festive = !!B && (settings.season === 'auto' ? B.isNewYear() : settings.season === true);
    if (B) B.setSeason(festive ? 'ny' : null);
  }
  // полночь 31 декабря: кухня поздравляет сама
  setInterval(() => {
    const y = new Date().getFullYear();
    if (y === yearSeen) return;
    yearSeen = y;
    applySeason();
    if (window.BACKDROP) BACKDROP.refresh();
    toast('С Новым ' + y + ' годом!');
    if (party && party.active) return;
    play('fanfare', { vol: 0.8 });
    for (let i = 0; i < 5; i++) setTimeout(() => burst('confetti', 300 + i * 250, 260, { n: 40, power: 1.4 }), i * 260);
  }, 1000);

  const tune = (t) => (t === 'menu' && festive ? 'ny' : t);

  function applyGfx() {
    if (window.STAGE3D && STAGE3D.setQuality) STAGE3D.setQuality(settings.gfx);
    resize();
  }

  // ---------------- звук ----------------
  const sfx = window.SFX || { play() {}, unlock() {}, music() {}, volume: 0, muted: true };

  function play(name, opts) { try { sfx.play(name, opts); } catch (e) {} }

  function applySound() {
    sfx.volume = settings.sfx;
    sfx.muted = settings.sfx === 0;
    try { sfx.music(!!settings.music, tune(musicTrack)); } catch (e) {}
  }

  function unlockSound() {
    if (sfx.state !== 'running') try { sfx.unlock(); } catch (e) {}
    $('sound-hint').hidden = true;
  }
  sfx.onstate = (s) => { $('sound-hint').hidden = s === 'running'; };
  $('sound-hint').addEventListener('click', unlockSound);
  // любое нажатие — кнопка, клавиша, касание — будит звук, если браузер его придержал или усыпил
  for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchend']) window.addEventListener(ev, unlockSound, { capture: true, passive: true });

  // ---------------- мир ----------------
  const hasPhys = !!window.PHYS;
  const world = hasPhys ? new PHYS.World({ width: VW, height: VH, gravity: 2600, topDown: false, walls: true }) : null;

  const PROPS = {
    table: { x: -40, y: TABLE_Y, w: VW + 80, h: 200, kind: 'solid' },
    fridge: { x: 30, y: 250, w: 370, h: TABLE_Y - 250, kind: 'solid' },
    board: { x: 420, y: 440, w: 820, h: 26, kind: 'oneway' },
    plate: { x: 1270, y: 794, w: 180, h: 26, kind: 'bouncy', bounce: 1500 },
    spoon: { x: 1290, y: 600, w: 180, h: 16, kind: 'oneway' },
    toaster: { x: 730, y: TABLE_Y - 96, w: 168, h: 96, kind: 'solid' },
    jar: { x: 1478, y: 650, w: 100, h: TABLE_Y - 650, kind: 'solid' },
  };
  if (world) for (const k in PROPS) PROPS[k].solid = world.addSolid({ ...PROPS[k], tag: k });

  // дверца холодильника (место для HTML-меню), в виртуальных координатах
  const DOOR = { x: 55, y: 400, w: 320, h: 400 };

  // буквы-желе
  const WORD = 'ЖЕЛЕЙКИ';
  const LETTER_COLORS = ['#FF4F79', '#FFB627', '#8EDB4F', '#4D6BFE', '#9B5DE5', '#FF7F32', '#2EC4B6'];
  const LW = 96, LH = 128, LGAP = 20;
  const lx0 = PROPS.board.x + (PROPS.board.w - (WORD.length * LW + (WORD.length - 1) * LGAP)) / 2;
  const letters = [...WORD].map((ch, i) => {
    const L = {
      ch, i,
      x: lx0 + i * (LW + LGAP), y: PROPS.board.y - LH, w: LW, h: LH,
      color: LETTER_COLORS[i],
      drop: -700 - i * 140, dropV: 0, landed: false,   // анимация падения при загрузке
      sy: 1, vy: 0, sk: 0, vsk: 0,                     // пружины тряски
    };
    if (world) L.solid = world.addSolid({ x: L.x, y: L.y, w: L.w, h: L.h, kind: 'solid', tag: L });
    return L;
  });

  function wobbleLetter(L, power, dir) {
    L.vy -= 9 * power;
    L.vsk += (dir || (Math.random() - 0.5)) * 4 * power;
  }

  // ---------------- частицы ----------------
  const fx = window.FX ? FX.create() : null;
  if (fx) {
    fx.floorY = TABLE_Y;
    fx.surfaces = ['board', 'spoon', 'jar'].map((k) => ({ x: PROPS[k].x, y: PROPS[k].y, w: PROPS[k].w }));
  }
  function burst(kind, x, y, opts) { if (fx) try { fx.burst(kind, x, y, opts || {}); } catch (e) {} }
  function flavorColor(look) {
    try { return WARDROBE.flavorColor(look.flavor); } catch (e) { return '#FF4F79'; }
  }

  // ---------------- вишня-мяч ----------------
  const BALL_R = 26;
  const ball = world ? { body: null, angle: 0 } : null;
  if (ball) {
    ball.body = world.addBody({ x: 830, y: 300, r: BALL_R, mass: 0.35, restitution: 0.55, drag: 1.2, tag: null });
    ball.body.tag = ball;
  }

  // ---------------- банка с джемом: отсюда вылетают новые гости ----------------
  const jarLid = { t: 0, open: 0 };   // open: 0..1 — крышка подскочила

  // ---------------- желейки на столе ----------------
  const actors = new Map(); // key -> actor
  let shake = 0;
  const JR = 48;   // радиус желейки — крупно, чтобы видно с дивана

  // новичок сам выходит от банки на открытое место стола; тронул пульт — дальше идёт сам
  const SEATS = [1150, 1010, 780, 1320, 895, 660, 1420, 560];
  let seatN = 0;
  function walkIn(a, dt) {
    const w = a.walk, i = a.inp, b = a.body, d = w.x - b.x;
    if ((w.t -= dt) <= 0 || i.x || i.y || i.jump || i.jumpPressed || i.push || a.grabbed || (b.grounded && Math.abs(d) < 26)) { a.walk = null; return i; }
    const stuck = b.grounded && Math.abs(b.vx) < 60 && w.t < 6;
    return { x: clamp(d / 90, -0.8, 0.8), y: 0, jump: !b.grounded && b.vy < 0, jumpPressed: stuck, push: false };
  }

  function addActor(key, { look, name, demo, player }) {
    if (!world || !window.Jelly) return null;
    // гости вылетают из банки с джемом, демо падают сверху
    const fromJar = !demo;
    const j = PROPS.jar;
    const body = world.addBody({
      x: fromJar ? j.x + j.w / 2 : 520 + Math.random() * 700,
      y: fromJar ? j.y - JR - 4 : -80 - Math.random() * 120,
      r: JR, mass: 1, restitution: 0.2, tag: null,
    });
    if (fromJar) {
      body.vx = -420 - Math.random() * 520;
      body.vy = -1350 - Math.random() * 200;
      jarLid.open = 1;
      burst('ring', j.x + j.w / 2, j.y, { color: '#FF6F91', power: 1 });
      burst('drops', j.x + j.w / 2, j.y, { color: '#FF6F91', n: 14, power: 0.8 });
    }
    const ctrl = new PHYS.Controller(body, world, {
      runSpeed: 560, accel: 4400, airAccel: 2600, jumpSpeed: 1220, coyote: 0.1, buffer: 0.12, pushSpeed: 950, pushCooldown: 0.7,
    });
    const a = {
      key, name, demo: !!demo, player: player || null,
      body, ctrl,
      jelly: new Jelly(look, { r: JR }),
      inp: { x: 0, y: 0, jump: false, jumpPressed: false, push: false },
      ready: false, offline: false,
      emote: null, emoteT: 0,
      ai: { t: 0, dir: 1 },
    };
    if (fromJar) a.walk = { x: SEATS[seatN++ % SEATS.length], t: 7 };
    body.tag = a;
    ctrl.onJump = () => play('boing', { vol: 0.5, pitch: 0.9 + Math.random() * 0.2 });
    ctrl.onPush = () => {
      play('whoosh', { vol: 0.6 });
      burst('dust', body.x - a.ctrl.facing * JR * 0.6, body.y + JR * 0.6, { dir: -a.ctrl.facing, n: 6, power: 0.5 });
    };
    actors.set(key, a);
    if (a.jelly.spawn) a.jelly.spawn();
    return a;
  }

  function removeActor(key) {
    const a = actors.get(key);
    if (!a) return;
    world.removeBody(a.body);
    actors.delete(key);
  }

  // пока за столом пусто — бегают две демо-желейки
  function syncDemos() {
    const real = [...actors.values()].some((a) => !a.demo);
    const demos = [...actors.values()].filter((a) => a.demo);
    if (real) { demos.forEach((d) => removeActor(d.key)); return; }
    if (demos.length === 0 && window.WARDROBE) {
      addActor('demo1', { look: WARDROBE.randomLook(), name: '', demo: true });
      addActor('demo2', { look: WARDROBE.randomLook(), name: '', demo: true });
    }
  }

  function demoThink(a, dt) {
    const ai = a.ai;
    ai.t -= dt;
    a.inp.jumpPressed = false;
    if (ai.t <= 0) {
      ai.t = 0.6 + Math.random() * 1.6;
      ai.dir = Math.random() < 0.25 ? 0 : (Math.random() < 0.5 ? -1 : 1);
      if (Math.random() < 0.55) { a.inp.jumpPressed = true; ai.hold = 0.1 + Math.random() * 0.3; }
    }
    ai.hold = Math.max(0, (ai.hold || 0) - dt);
    a.inp.jump = ai.hold > 0;
    if (a.body.x < 460) ai.dir = 1;
    if (a.body.x > 1420) ai.dir = -1;
    // иногда пинает вишню
    if (ball && Math.abs(ball.body.x - a.body.x) < 120 && Math.abs(ball.body.y - a.body.y) < 80 && Math.random() < dt * 1.5) {
      ai.dir = ball.body.x > a.body.x ? 1 : -1;
      a.inp.push = true;
    }
    a.inp.x = ai.dir * 0.7;
    a.inp.y = 0;
  }

  if (world) {
    world.on('land', (body, speed, solid) => {
      const a = body.tag;
      const feet = body.y + body.r;
      if (a === ball) {
        if (speed > 500) play('bump', { vol: Math.min(0.5, speed / 2400), pitch: 1.5 });
      } else if (a && a.jelly) {
        a.jelly.squash(Math.min(1, speed / 1400));
        if (speed > 1150) {
          play('splat', { vol: 0.5 });
          if (settings.shake) shake = Math.min(14, shake + speed / 160);
          if (a.player) buzz(a, 60);
          burst('drops', body.x, feet - 6, { color: flavorColor(a.jelly.look || (a.player && a.player.look) || {}), n: 10, power: Math.min(1, speed / 1800) });
          burst('dust', body.x, feet, { n: 10, power: 0.9 });
        } else if (speed > 450) {
          play('bump', { vol: 0.25, pitch: 1.2 });
          burst('dust', body.x, feet, { n: 5, power: 0.4 });
        }
      }
      if (solid && solid.tag && solid.tag.ch) {
        wobbleLetter(solid.tag, Math.min(1, speed / 1200));
        if (fun && a && a.jelly && speed > 300) fun.note(solid.tag, 0.16);   // прыжки по буквам звенят, как ксилофон
      }
    });
    world.on('hit', (b1, b2, impulse, nx, ny) => {
      const p = Math.min(1, impulse / 900);
      if (b1.tag && b1.tag.jelly) b1.tag.jelly.poke(-nx, -ny, p);
      if (b2.tag && b2.tag.jelly) b2.tag.jelly.poke(nx, ny, p);
      if (impulse > 350) {
        play('bump', { vol: Math.min(0.7, impulse / 1400) });
        if (b1.tag) buzz(b1.tag, 40);
        if (b2.tag) buzz(b2.tag, 40);
      }
      if (impulse > 700) {
        const mx = (b1.x * b2.r + b2.x * b1.r) / (b1.r + b2.r);
        const my = (b1.y * b2.r + b2.y * b1.r) / (b1.r + b2.r);
        burst('stars', mx, my, { n: 5, power: Math.min(1, impulse / 1500) });
        if (settings.shake) shake = Math.min(12, shake + impulse / 220);
      }
    });
    world.on('bounce', (body) => {
      play('boing', { vol: 0.6, pitch: 0.7 });
      if (body.tag && body.tag.jelly) body.tag.jelly.squash(0.7);
      plateWob = 1;
      burst('ring', body.x, PROPS.plate.y + 10, { color: '#4D6BFE', power: 0.6 });
    });
  }
  let plateWob = 0;

  // ---------------- живая кухня: тостер, морозилка, кот, фото чемпионов (menufun.js) ----------------
  const fun = world && window.MENUFUN ? MENUFUN.create({
    PROPS, letters, actors, ball, burst, play, wobble: wobbleLetter, popJar,
    daily: gameOfDay, // никто ещё не зашёл — играем с клавиатуры, телефоны могут подключиться по ходу
    playDaily: () => { const g = gameOfDay(); if (!g) return; if (!realPlayers().length) addKeyboardPlayer('kb1'); play('select'); launchParty([g.id]); },
  }) : null;

  // игра дня: каждый день новая, у всех одна и та же
  function gameOfDay() {
    const all = (window.ZH && ZH.games || []).filter((g) => !skipped(g.id) && (g.dim !== '3d' || can3d()));
    if (!all.length) return null;
    const d = new Date(), day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
    return all[(day * 23) % all.length];
  }

  // клик по банке — из неё вылетает ещё одна желейка (на столе не больше пяти)
  let jarN = 0;
  function popJar() {
    const demos = [...actors.values()].filter((a) => a.demo);
    if (!demos.length || !window.WARDROBE) { jarLid.open = 1; play('pop'); return; }
    if (demos.length >= 5) { const old = demos[0]; burst('drops', old.body.x, old.body.y, { color: flavorColor(old.jelly.look || {}), n: 14, power: 0.8 }); play('plop', { vol: 0.5 }); if (grab.who === old) release(); removeActor(old.key); }
    const a = addActor('jar' + (++jarN), { look: WARDROBE.randomLook(), name: '', demo: true });
    if (!a) return;
    const j = PROPS.jar;
    a.body.x = j.x + j.w / 2; a.body.y = j.y - JR - 4; a.body.vx = -420 - Math.random() * 500; a.body.vy = -1350;
    a.emote = pickOne(['Привет!', 'Свобода!', 'Кто звал?', 'Ух!']); a.emoteT = 1.4;
    jarLid.open = 1;
    play('pop'); play('slurp', { vol: 0.4 });
    burst('drops', j.x + j.w / 2, j.y, { color: '#FF6F91', n: 14, power: 0.8 });
  }

  // ---------------- партия из мини-игр ----------------
  let lastPad = { layout: 'move', phase: 'off' }, padOf = null;
  const party = window.ZH && ZH.Party ? new ZH.Party({
    sfx: (n, o) => play(n, o),
    buzz: (pid, ms) => { const l = actors.get(pid); if (l && l.player && l.player.pad != null) { padBuzz(l.player.pad, ms); return; } const p = host && host.players.get(pid); if (p && p.online) host.send(p, { t: 'buzz', ms }); },
    shake: (n) => { if (settings.shake) shake = Math.min(16, shake + n); },
    // who(pid) — свой пульт каждому (турнир: двое играют, остальные болеют)
    pad: (spec, who) => {
      lastPad = spec; padOf = who || null;
      if (host && who) { for (const p of host.players.values()) if (p.online) host.send(p, Object.assign({ t: 'pad' }, who(p.pid))); }
      else if (host) host.broadcast(Object.assign({ t: 'pad' }, spec));
      musicFor(spec.phase);
      renderKbHint();
    },
    sendTo: (pid, msg) => { const p = host && host.players.get(pid); if (!p || !p.online) return false; host.send(p, msg); return true; },
    onEnd: () => { if (fun) fun.champion(party.finalOrder); go('lobby'); for (const a of actors.values()) { a.ready = !!(a.player && a.player.local); } renderGuests(); },
  }) : null;

  let musicTrack = 'menu';
  // у каждого вида игр своя мелодия: темнота, командные, 3D, а обычные чередуются
  function gameTune() {
    const d = party && party.def;
    if (!d) return 'game';
    if (d.id === 'blind' || d.id === 'ghost') return 'dark';
    if (d.team || /команд/i.test(d.goal || '')) return 'march';
    if (d.dim === '3d') return 'arena';
    return party.round % 2 ? 'hop' : 'game';
  }
  let rush = false;
  function tell3d() {   // сцене важно знать, идёт ли раунд и какая это игра: чёткость меняется под шторкой
    if (!window.STAGE3D || !STAGE3D.setTag) return;
    const on = !!(party && party.active);
    STAGE3D.playing = on && party.phase === 'play' && !paused;
    if (on && party.def && party.def.dim === '3d') STAGE3D.setTag(party.def.id);
  }
  function rushMusic() {   // последние 10 секунд раунда музыка торопит
    const on = !!(party && party.active && party.phase === 'play' && party.G && party.G.left < 10);
    if (on !== rush) { rush = on; try { if (sfx.rush) sfx.rush(on); } catch (e) {} }
  }
  function musicFor(phase) {
    document.body.dataset.phase = phase || '';
    const track = phase === 'final' ? 'final' : (phase === 'intro' || phase === 'play' || phase === 'results') ? gameTune() : 'menu';
    if (track === musicTrack) return;
    musicTrack = track;
    if (settings.music) try { sfx.music(true, tune(track)); } catch (e) {}
  }

  // ---------------- связь ----------------
  let host = null;
  let allReadyShown = false;
  const EMOTES = { hi: 'Привет!', lol: 'Ха-ха', oops: 'Ой', go: 'Погнали!', hmm: 'Хм…', love: 'Обожаю', boo: 'Фу', wait: 'Ждите!' };

  function startNet() {
    if (!window.NET || !window.Peer) {
      $('addr').innerHTML = '<span class="bad">Не загрузилась связь. Проверь интернет и обнови страницу.</span>';
      return;
    }
    // обновили страницу — комната та же, телефоны возвращаются сами
    let code = '';
    try { code = sessionStorage.getItem('zh-code') || ''; } catch (e) {}
    host = NET.createHost({
      maxPlayers: () => 8 - locals().length, code: /^[A-Z]{4}$/.test(code) ? code : null,
      onOpen: showJoin,
      onJoin, onLeave, onMessage,
      onStatus(text, ok) {
        if (!ok) $('addr').innerHTML = '<span class="bad"></span>', $('addr').firstChild.textContent = text;
        else if (host && host.code) showJoin(host.code);
      },
    });
  }

  function showJoin(code) {
    $('code').textContent = code;
    try { sessionStorage.setItem('zh-code', code); } catch (e) {}
    const url = NET.joinUrl(code);
    const addr = url.replace(/^https?:\/\//, '').replace(/\?r=.*$/, '');
    $('addr').textContent = /github\.io/.test(addr) ? addr.replace(/\.html$/, '') : addr;   // GitHub открывает страницу и без «.html»
    try {
      const qr = qrcode(0, 'L');
      qr.addData(url);
      qr.make();
      $('qr').innerHTML = '<img alt="QR-код для входа" src="' + qr.createDataURL(8, 0) + '">';
    } catch (e) { $('qr').hidden = true; }
  }

  function buzz(a, ms) {
    if (a && a.player && a.player.pad != null) { padBuzz(a.player.pad, ms); return; }
    if (a && a.player && host) host.send(a.player, { t: 'buzz', ms });
  }

  function onJoin(p, isNew) {
    let a = actors.get(p.pid);
    if (!a) {
      a = addActor(p.pid, { look: p.look, name: p.name, player: p });
      if (!a) return;
      play('pop', { vol: 0.7 });
      LANG.name(p.name);
      toast(p.name + ' за столом');
    } else {
      a.player = p;
      a.name = p.name; LANG.name(p.name);
      a.offline = false;
      Object.assign(a.inp, { x: 0, y: 0, jump: false, jumpPressed: false, push: false });
      if (p.look) a.jelly.setLook(p.look);
      play('pop', { vol: 0.4, pitch: 1.3 });
    }
    syncDemos();
    sendScreenAll();
    renderGuests();
    if (party && party.active) {
      party.setOnline(p.pid, true);
      // в партии он уже есть — вернуть его схему; новенький пока смотрит
      const inParty = party.findPlayer(p.pid);
      const soon = !inParty && party.join(p);   // новенький сядет за стол со следующего раунда
      host.send(p, Object.assign({ t: 'pad' }, padOf && party.cup ? padOf(p.pid) : inParty ? lastPad : { layout: 'none', title: soon ? 'Ты в игре со следующего раунда' : 'Идёт партия', phase: lastPad.phase }));
      if (inParty && inParty.skin) host.send(p, { t: 'skin', flavor: inParty.skin });
      if (soon && isNew) toast(p.name + ' играет со следующего раунда');
      if (inParty && inParty.place && (party.phase === 'results' || party.phase === 'scores')) {
        host.send(p, { t: 'result', place: inParty.place, points: inParty.lastPoints, total: inParty.total, of: party.players.length, f: party._facts(inParty) });
      }
      if (paused) sendPause();
    }
  }

  function onLeave(p) {
    const a = actors.get(p.pid);
    if (party && party.active) party.setOnline(p.pid, false);
    if (a) {
      a.offline = true;
      a.inp = { x: 0, y: 0, jump: false, jumpPressed: false, push: false };
    }
    sendScreenAll();
    renderGuests();
  }

  function onMessage(p, msg) {
    const a = actors.get(p.pid);
    if (!a) return;
    // Меню, запуск, настройки и пауза — только на компьютере. Телефон — это пульт желейки и гардероб:
    // команды 'cmd' (их ещё могут прислать старые страницы из кэша) и нажатия на паузе не действуют.
    if (msg.t === 'cmd' || (paused && (msg.t === 'in' || msg.t === 'btn'))) return;
    if (screen === 'game' && party && party.active && (msg.t === 'in' || msg.t === 'btn')) {
      party.input(p.pid, msg);
      return;
    }
    if (screen === 'game' && party && party.active && msg.t === 'vote') {
      party.vote(p.pid, msg.i);
      return;
    }

    switch (msg.t) {
      case 'in': {
        const x = clamp(+msg.x || 0, -1, 1), y = clamp(+msg.y || 0, -1, 1);
        a.inp.x = x; a.inp.y = y;
        break;
      }
      case 'btn': {
        const d = !!msg.d;
        if (msg.b === 'jump') { if (d && !a.inp.jump) a.inp.jumpPressed = true; a.inp.jump = d; }
        if (msg.b === 'push' && d) a.inp.push = true;
        break;
      }
      case 'look': {
        const look = window.WARDROBE ? WARDROBE.validateLook(msg.look) : msg.look;
        p.look = look;
        a.jelly.setLook(look);
        a.jelly.poke(0, -1, 0.6);
        play('cloth', { vol: 0.5 });
        renderGuests();
        break;
      }
      case 'emote':
        if (EMOTES[msg.id]) {
          a.emote = EMOTES[msg.id];
          a.emoteT = 2.6;
          if (party && party.active) party.cheer(p.pid, a.emote);
          play('emote', { vol: 0.5 });
          if (msg.id === 'love') burst('hearts', a.body.x, a.body.y - JR, { n: 6 });
          if (msg.id === 'go' || msg.id === 'lol') celebrate(a);
        }
        break;
      case 'ready':
        a.ready = !!msg.v;
        play(a.ready ? 'ready' : 'unready', { vol: 0.6 });
        if (a.ready) {
          celebrate(a);
          burst('confetti', a.body.x, a.body.y - JR * 1.5, { n: 18, power: 0.5 });
        } else a.jelly.squash(0.5);
        renderGuests();
        sendScreen(p);
        checkAllReady();
        break;
    }
  }

  function celebrate(a) {
    if (!a || !a.jelly) return;
    if (a.jelly.celebrate) a.jelly.celebrate();
    else a.jelly.squash(0.6);
  }

  // ---------------- игра с клавиатуры (без телефона) ----------------
  const KB = {
    kb1: { name: 'Клава', up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], a: ['Space'], b: ['ShiftLeft', 'KeyF'] },
    kb2: { name: 'Стрелка', up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], a: ['ShiftRight', 'Slash'], b: ['ControlRight', 'Period'] },
  };
  const held = new Set();
  const kbState = { kb1: { x: 0, y: 0, a: false, b: false }, kb2: { x: 0, y: 0, a: false, b: false } };

  function kbOwner(code) {
    for (const id in KB) {
      if (!actors.has(id)) continue;
      const k = KB[id];
      if ([...k.up, ...k.down, ...k.left, ...k.right, ...k.a, ...k.b].includes(code)) return id;
    }
    return null;
  }

  // свои — без телефона: клавиатура и геймпады
  function locals() { return [...actors.values()].filter((a) => a.player && a.player.local); }

  const MINE_KEY = 'zheleyki-locals';
  let mine = {};
  try { mine = JSON.parse(localStorage.getItem(MINE_KEY)) || {}; } catch (e) {}
  function keepMine(a) {
    mine[a.key] = { look: a.player.look, name: a.name === baseName(a.key, a.player.pad) ? '' : a.name };
    try { localStorage.setItem(MINE_KEY, JSON.stringify(mine)); } catch (e) {}
  }
  const baseName = (id, pad) => (pad == null ? KB[id].name : PAD_NAMES[pad]);
  const cleanName = (n) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 14).trim() : '');

  // гардероб на большом экране (js/dress.js)
  const dress = window.DRESS.create({
    players: () => locals().filter((a) => !a.offline), pad: (a) => a.player.pad != null, play, done: () => go(dressFrom),
    wear: (a, look) => { a.player.look = look; a.jelly.setLook(look); keepMine(a); renderGuests(); },
    rename: (a, n) => { a.name = a.player.name = cleanName(n) || baseName(a.key, a.player.pad); LANG.name(a.name); keepMine(a); renderGuests(); renderKbHint(); },
  });
  let dressFrom = 'lobby';
  function openDress(key) {
    if (!actors.has(key) || !['lobby', 'setup', 'dress'].includes(screen)) return;
    dress.open(key);
    if (screen === 'dress') return;
    dressFrom = screen; play('cloth'); go('dress');
  }

  function dressFirst() { const l = locals(), a = l.find((q) => q.player.pad == null) || l[0]; if (a) openDress(a.key); }   // дальше — портреты в самом гардеробе

  function addKeyboardPlayer(id, pad) {
    if (actors.has(id)) return actors.get(id);
    if (realPlayers().length >= 8) { toast('За столом уже восемь'); play('back', { vol: 0.5 }); return null; }
    const was = mine[id] || {};   // прошлый наряд и имя помним на этом компьютере
    const look = !window.WARDROBE ? null : was.look ? WARDROBE.validateLook(was.look) : WARDROBE.randomLook();
    const player = { pid: id, name: cleanName(was.name) || baseName(id, pad), look, local: true, online: true, pad };
    const a = addActor(id, { look, name: player.name, player });
    if (!a) return null;
    a.ready = true;
    play('pop', { vol: 0.7 });
    LANG.name(player.name);
    toast(player.name + ' за столом — ' + (pad == null ? 'играет с клавиатуры' : 'играет с джойстика'));
    syncDemos();
    renderGuests();
    renderKbHint();
    checkAllReady();
    return a;
  }

  function keyName(code) {
    const names = { Space: 'Пробел', ShiftLeft: 'Shift', ShiftRight: 'правый Shift', ControlRight: 'правый Ctrl', KeyF: 'F', Slash: '/', Period: '.' };
    return names[code] || code;
  }

  // Подсказка кнопок — только во время игры. За столом она закрывала пол-экрана: там кнопки в карточке «Управление»
  function renderKbHint() {
    const el = $('kbhint'), pads = locals().filter((a) => a.player.pad != null), ids = Object.keys(KB).filter((id) => actors.has(id));
    const any = ids.length + pads.length > 0;
    document.body.classList.toggle('has-kb', ids.length > 1);
    $('kb-join').textContent = ids.length ? 'Второй игрок? Нажми правый Shift' : 'Нет телефона? Играй с клавиатуры';
    $('pad-join').textContent = any ? 'Управление' : 'Джойстик PS4 или Xbox';
    $('b-dress').hidden = !any;
    el.hidden = !any || screen !== 'game';
    if (el.hidden) return;
    const aName = esc((lastPad && lastPad.a) || 'Прыжок'), bName = esc((lastPad && lastPad.b) || 'Толчок');
    const lines = ids.map((id) => {
      const k = KB[id];
      return '<b>' + esc(actors.get(id).name) + ':</b> ' + (id === 'kb1' ? '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>' : 'стрелки') + ' — бег, <kbd>' + keyName(k.a[0]) + '</kbd> — ' + aName + ', <kbd>' + keyName(k.b[0]) + '</kbd> — ' + bName;
    });
    for (const kind in PAD_KEYS) {
      const l = pads.filter((a) => (a.player.kind || 'xbox') === kind), k = PAD_KEYS[kind];
      const intro = lastPad && lastPad.phase === 'intro', key = (n, l) => '<kbd>' + n + '</kbd>' + (intro ? ' («' + l + '»)' : '') + ' — ';   // правила говорят «А» и «Б»
      if (l.length) lines.push('<b>' + (l.length > 2 ? 'Джойстики' : l.map((a) => esc(a.name)).join(', ')) + ':</b> ' + key(k.A, 'А') + aName + ', ' + key(k.B, 'Б') + bName + ', <kbd>' + k.S + '</kbd> — пауза');
    }
    if (ids.length) lines.push('<kbd>Esc</kbd> — пауза, <kbd>N</kbd> — пропустить');
    el.innerHTML = lines.join('<br>');
  }

  function esc(t) { return String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  // сравниваем с тем, что помнит партия: зажатая клавиша или стик работают и после паузы, и в новом раунде
  function sendLocal(id, x, y, A, B) {
    const p = party.findPlayer(id);
    if (!p) return;
    const i = p.inp;
    if (x !== i.x || y !== i.y) party.input(id, { t: 'in', x, y });
    if (A !== i.a) party.input(id, { t: 'btn', b: 'jump', d: A });
    if (B !== i.b) party.input(id, { t: 'btn', b: 'push', d: B });
  }

  // ---------------- джойстики: PlayStation, Xbox и любые обычные ----------------
  // Подключил к компьютеру, нажал ✕ — желе за столом; посреди партии — со следующего раунда. Меню слушается их тоже.
  const PAD_NAMES = ['Джой', 'Турбо', 'Курок', 'Крестик', 'Вибро', 'Аналог', 'Комбо', 'Бонус'];
  const PAD_KEYS = {
    ps: { A: '✕', B: '○', T: '△', S: 'Options', K: 'Share' },
    xbox: { A: 'A', B: 'B', T: 'Y', S: 'Start', K: 'Back' },
    switch: { A: 'B', B: 'A', T: 'X', S: '+', K: '−' },
    usb: { A: '1', B: '2', T: '4', S: 'Start', K: 'Select' },
  };
  function padKind(g) {
    const id = String(g.id || '').toLowerCase();
    if (/xbox|xinput|045e/.test(id)) return 'xbox';
    if (/054c|sony|dualshock|dualsense|playstation|wireless controller/.test(id)) return 'ps';
    if (/057e|nintendo|joy-con/.test(id)) return 'switch';
    return g.mapping === 'standard' ? 'xbox' : 'usb';
  }
  const padWas = {}, padSeen = {}, padHat = {};
  /* DS4Windows и Steam показывают один джойстик дважды: сам PS4 и его копия «Xbox 360», копия повторяет всё с задержкой.
     Поэтому новый джойстик садится рядом с другими, только когда сделал что-то сам: другой молчал и до этого, и после.
     padAct[i] — когда i-й последний раз был занят (вообще, кнопкой ✕ и по сторонам стика), padSolo['j:i'] — «j точно не копия i». */
  const PAD_QUIET = 220, PAD_WAIT = 160, padAct = {}, padSolo = {}, padTry = {}, padAsk = {};
  let padLast = 0;
  const padForget = (i) => { for (const m of [padSolo, padTry]) for (const k in m) if (k.split(':').includes(String(i))) delete m[k]; delete padAct[i]; delete padAsk[i]; };
  function padSigns(n, lim) { return { any: n.A || n.B || n.T || n.S || n.K || n.L || n.R || Math.hypot(n.x, n.y) > lim, a: n.A, u: n.y < -lim, d: n.y > lim, l: n.x < -lim, r: n.x > lim }; }
  function padCompare(cur, t) {
    const ids = Object.keys(cur), focus = document.hasFocus(), slow = t - padLast > 100;
    padLast = t;
    for (const i of ids) {
      const s = padSigns(cur[i], 0.1), a = padAct[i] || (padAct[i] = { any: t, a: t, u: t, d: t, l: t, r: t });
      for (const f in a) if (s[f] || !focus) a[f] = t;   // окно не в фокусе: копия Xbox молчит, это ничего не значит
    }
    for (const j of ids) {
      const s = padSigns(cur[j], 0.75);
      for (const i of ids) {
        const pair = j + ':' + i;
        if (i === j || padSolo[pair]) continue;
        for (const f in s) {
          const k = pair + ':' + f, at = padTry[k];
          if (slow || (at && padAct[i][f] >= at)) delete padTry[k];   // повторил — похоже на копию; кадр запоздал — не доказательство
          else if (at) { if (t - at >= PAD_WAIT) padSolo[pair] = true; }
          else if (s[f] && t - padAct[i][f] > PAD_QUIET) padTry[k] = t;
        }
      }
    }
  }
  // можно ли i-му сесть за стол: возможная копия не садится рядом с тем, кто уже сидит, а из двух новых садится сам PS4
  function padMaySit(i, cur, t) {
    const others = Object.keys(cur).map(Number).filter((q) => q !== i);
    if (!others.length) return true;
    if (t - padAsk[i] < PAD_WAIT) return false;
    const rank = (q) => (cur[q].kind === 'ps' ? 0 : 10) + q;
    return others.every((q) => padSolo[i + ':' + q] || (!actors.has('gp' + q) && !(padAsk[q] && rank(q) < rank(i))));
  }
  function padBuzz(i, ms) {
    try {
      const g = navigator.getGamepads()[i], v = g && g.vibrationActuator;
      if (v && v.playEffect) v.playEffect('dual-rumble', { duration: Math.min(400, ms * 2), strongMagnitude: 0.5, weakMagnitude: 0.7 }).catch(() => {});
    } catch (e) {}
  }
  // положение стика и кнопок в одном виде, как бы браузер их ни отдавал
  function readPad(g, i) {
    const b = (n) => !!(g.buttons[n] && (g.buttons[n].pressed || g.buttons[n].value > 0.5));
    let x = g.axes[0] || 0, y = g.axes[1] || 0;
    const m = Math.hypot(x, y), k = m < 0.22 ? 0 : Math.min(1, (m - 0.22) / 0.68) / m;   // люфт стика
    x = Math.round(x * k * 50) / 50; y = Math.round(y * k * 50) / 50;
    if (g.mapping === 'standard') {
      if (b(14) || b(15)) x = b(15) ? 1 : -1;
      if (b(12) || b(13)) y = b(13) ? 1 : -1;
      return { x, y, A: b(0), T: b(3), B: b(1) || b(2) || b(5) || b(7), C: b(1), L: b(4), R: b(5), S: b(9), K: b(8) };
    }
    // без стандартной раскладки крестовина — одна ось: 8 сторон по кругу, а в покое число за пределами −1…1
    const h = g.axes[9];
    if (Math.abs(h) > 1.1) padHat[i] = true;
    else if (padHat[i] && typeof h === 'number') {
      const d = Math.round((h + 1) * 3.5) * Math.PI / 4;
      x = Math.round(Math.sin(d)); y = -Math.round(Math.cos(d));
    }
    if (padKind(g) === 'ps') return { x, y, A: b(1), T: b(3), B: b(0) || b(2) || b(5) || b(7), C: b(2), L: b(4), R: b(5), S: b(9), K: b(8) };
    return { x, y, A: b(0) || b(2), T: b(3), B: b(1) || b(5) || b(7), C: b(1), L: b(4), R: b(5), S: b(9), K: b(8) };
  }
  // стик и крестовина как стрелки: сразу и с повтором, пока держишь
  function padDir(n, was, t) {
    const d = n.y < -0.5 ? 'up' : n.y > 0.5 ? 'down' : n.x < -0.5 ? 'left' : n.x > 0.5 ? 'right' : '';
    n.d = d; n.next = was.next || 0;
    if (!d) return '';
    if (d !== was.d) { n.next = t + 420; return d; }
    if (t >= n.next) { n.next = t + 150; return d; }
    return '';
  }
  function joinParty(a) {   // партия уже идёт
    if (!party || !party.active || party.findPlayer(a.key)) return;
    toast(a.name + (party.join(a.player) ? ' играет со следующего раунда' : ' сядет играть в новой партии'));
  }
  function pollPads() {
    let list;
    try { list = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return; }
    const t = performance.now(), cur = {};
    for (let i = 0; i < 8; i++) if (list[i] && list[i].connected) { cur[i] = readPad(list[i], i); cur[i].kind = padKind(list[i]); }
    padCompare(cur, t);
    for (let i = 0; i < 8; i++) {
      const g = list[i], id = 'gp' + i, a = actors.get(id);
      if (!g || !g.connected) {
        delete padWas[i]; delete padHat[i]; padForget(i);
        if (padSeen[i]) { delete padSeen[i]; renderPadLive(); }
        if (a && !a.offline) {   // провод вынули или сел аккумулятор: в партии подменит бот
          if (party && party.active) { a.offline = true; a.player.online = false; party.setOnline(id, false); toast(a.name + ': джойстик отключился'); }
          else { removeActor(id); syncDemos(); }
          renderGuests(); renderKbHint();
        } else if (a && screen !== 'game') { removeActor(id); syncDemos(); renderGuests(); renderKbHint(); }
        continue;
      }
      if (!padSeen[i]) { padSeen[i] = padKind(g); renderPadLive(); }
      const now = cur[i], was = padWas[i] || Object.assign({}, now, { d: '' });
      padWas[i] = now;
      const A = now.A && !was.A, B = now.B && !was.B, T = now.T && !was.T, St = now.S && !was.S, K = now.K && !was.K, C = now.C && !was.C;
      if (!a) {
        if (A || St) padAsk[i] = t;
        if (padAsk[i] && t - padAsk[i] > 3000) delete padAsk[i];   // нажал ✕ одновременно с другим — хватит ещё раз или качнуть стик
        if (padAsk[i] && padMaySit(i, cur, t)) {
          delete padAsk[i];
          const n = addKeyboardPlayer(id, i);
          if (n) { n.player.kind = padKind(g); renderKbHint(); if (screen === 'title' || screen === 'pads') go('lobby'); else if (screen === 'game') joinParty(n); }
        }
        continue;
      }
      if (a.offline) { a.offline = false; a.player.online = true; a.player.kind = padKind(g); if (party && party.active) { party.setOnline(id, true); joinParty(a); } renderGuests(); renderKbHint(); }
      const playing = screen === 'game' && party && party.active;
      if (playing && !paused) {
        if (St) { setPaused(true); continue; }
        sendLocal(id, now.x, now.y, now.A || now.T, now.B);
        continue;
      }
      if (screen === 'lobby') {
        if (St) { startParty(); continue; }
        if (K) { menuNav('back'); continue; }
        if (T) { openDress(id); continue; }
        a.inp.x = now.x; a.inp.y = now.y;
        if (A) a.inp.jumpPressed = true;
        a.inp.jump = now.A;
        if (B) a.inp.push = true;
        continue;
      }
      const d = padDir(now, was, t) || (St ? 'start' : A ? 'ok' : C || K ? 'back' : '');
      if (screen === 'dress') {   // листает тот, кого одеваем; другой джойстик берёт гардероб себе кнопкой △
        if (dress.key() !== id) { if (T) openDress(id); continue; }
        const q = d || (T ? 'random' : now.L && !was.L ? 'prev' : now.R && !was.R ? 'next' : '');
        if (q) dress.nav(q);
        continue;
      }
      if (!d) continue;
      if (paused) pauseNav(d === 'start' ? 'back' : d);
      else if (screen === 'title' && d === 'start') go('setup');
      else menuNav(d === 'start' && screen !== 'setup' ? 'back' : d);
    }
  }
  // DS4Windows показывает один джойстик дважды (PlayStation и Xbox), поэтому пишем кнопки всех видов: «✕ / A»
  const joinKeys = (kinds) => Object.keys(PAD_KEYS).filter((k) => kinds.includes(k)).map((k) => PAD_KEYS[k].A).filter((v, i, l) => l.indexOf(v) === i).join(' / ');
  function renderPadLive() {
    const el = $('pad-live');
    if (!el) return;
    const kinds = Object.values(padSeen), names = { ps: 'PlayStation', xbox: 'Xbox', switch: 'Nintendo', usb: 'USB' };
    el.classList.toggle('is-on', kinds.length > 0);
    el.textContent = kinds.length ? 'Вижу: ' + kinds.map((k) => names[k]).join(', ') + '. Нажми ' + joinKeys(kinds) : 'Пока не вижу. Подключи и нажми любую кнопку';
  }
  $('pad-join').addEventListener('click', () => { unlockSound(); play('select'); $('pad-join').blur(); go('pads'); });
  window.addEventListener('gamepadconnected', (e) => toast('Джойстик на связи! Чтобы играть, нажми ' + joinKeys([...navigator.getGamepads()].filter((g) => g && g.connected).concat(e.gamepad).map(padKind))));

  function kbApply(id) {
    const a = actors.get(id);
    if (!a) return;
    const k = KB[id], st = kbState[id];
    const on = (list) => list.some((c) => held.has(c));
    const x = (on(k.right) ? 1 : 0) - (on(k.left) ? 1 : 0);
    const y = (on(k.down) ? 1 : 0) - (on(k.up) ? 1 : 0);
    const A = on(k.a), B = on(k.b);
    const inParty = screen === 'game' && party && party.active;
    if (inParty) sendLocal(id, x, y, A, B);
    else if (screen === 'lobby') {
      a.inp.x = x; a.inp.y = y;
      if (A && !st.a) a.inp.jumpPressed = true;
      a.inp.jump = A;
      if (B && !st.b) a.inp.push = true;
    } else {
      a.inp.x = a.inp.y = 0; a.inp.jump = false;
    }
    st.x = x; st.y = y; st.a = A; st.b = B;
  }

  function kbKey(e, down) {
    if (down) {
      // второй игрок садится сам, когда нажимает свою кнопку в лобби
      if (screen === 'lobby' && actors.has('kb1') && !actors.has('kb2') && (e.code === 'ShiftRight' || e.code === 'ControlRight')) {
        addKeyboardPlayer('kb2');
      }
    }
    const id = kbOwner(e.code);
    if (!id || (screen !== 'lobby' && screen !== 'game')) return false;
    if (down) held.add(e.code); else held.delete(e.code);
    kbApply(id);
    return true;
  }

  window.addEventListener('keyup', (e) => { if (kbKey(e, false)) e.preventDefault(); });
  window.addEventListener('blur', () => { held.clear(); for (const id in KB) kbApply(id); });

  $('kb-join').addEventListener('click', () => {
    unlockSound();
    addKeyboardPlayer(actors.has('kb1') ? 'kb2' : 'kb1');
    if (screen !== 'lobby' && screen !== 'setup') go('lobby');
    $('kb-join').blur();
  });

  function realPlayers() {
    return [...actors.values()].filter((a) => a.player && !a.offline);
  }

  function checkAllReady() {
    const list = realPlayers();
    const all = list.length > 0 && list.every((a) => a.ready);
    if (all && !allReadyShown && screen === 'lobby') {
      allReadyShown = true;
      play('fanfare', { vol: 0.7 });
      for (let i = 0; i < 6; i++) burst('confetti', 300 + i * 220, -20, { n: 30, power: 1 });
      list.forEach((p, i) => setTimeout(() => celebrate(p), i * 90));
      toast('Все готовы! Жми «Играть» на компьютере или Enter');
    }
    if (!all) allReadyShown = false;
  }

  function sendScreen(p) {
    if (!host || !p.online) return;
    const a = actors.get(p.pid);
    host.send(p, { t: 'screen', s: screen, vip: false, ready: !!(a && a.ready), settings, games: gameList(), names: [...host.players.values()].map((q) => q.name) });
  }

  function sendScreenAll() {
    if (!host) return;
    for (const p of host.players.values()) sendScreen(p);
  }

  // ---------------- экраны ----------------
  let screen = 'title';
  let back = 'title';
  let menuIndex = 0;
  let setIndex = 0;
  let bookIndex = 0;

  // книга: сначала 2D, потом 3D — в этом же порядке ходит выбор с пульта
  const BOOK_V = ((document.currentScript && document.currentScript.src.match(/\?v=\d+/)) || [''])[0];
  // куда шагнуть вверх/вниз: в книге два раздела с неполными рядами, поэтому смотрим на плитки на экране
  function bookStep(up) {
    const all = [...document.querySelectorAll('.book-item')], cur = all[bookIndex];
    if (!cur) return bookIndex;
    const c = cur.getBoundingClientRect();
    let best = bookIndex, bd = 1e9;
    all.forEach((b, i) => {
      const q = b.getBoundingClientRect(), dy = up ? c.top - q.top : q.top - c.top;
      if (dy < c.height * 0.5) return;
      const d = dy * 10 + Math.abs(q.left - c.left);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function bookList() {
    const all = window.ZH && ZH.games ? ZH.games : [];
    const f = (BOOK_TABS.find((t) => t.id === bookTab) || BOOK_TABS[0]).f;
    return [...all.filter((g) => g.dim !== '3d'), ...all.filter((g) => g.dim === '3d')].filter(f);
  }
  // наклейка «новая» в книге: игры последнего раунда разработки
  const NEW_GAMES = new Set(['blind', 'chairs', 'flag', 'cook', 'dodge', 'basket', 'waffle', 'boats']);
  // закладки книги; «без этой игры» — список settings.skip, такие игры не попадают в вечеринку и турнир
  let bookTab = 'all';
  const skipped = (id) => Array.isArray(settings.skip) && settings.skip.includes(id);
  const BOOK_TABS = [
    { id: 'all', name: 'Все', f: () => true },
    { id: 'new', name: 'Новые', f: (g) => NEW_GAMES.has(g.id) },
    { id: 'team', name: 'Командные', f: (g) => !!g.team },
    { id: '2d', name: '2D', f: (g) => g.dim !== '3d' },
    { id: '3d', name: '3D', f: (g) => g.dim === '3d' },
    { id: 'off', name: 'Убранные', f: (g) => skipped(g.id) },
  ];
  const can3d = () => !!(window.STAGE3D && STAGE3D.ok);

  function gameList() {
    return window.ZH && ZH.games ? ZH.games.map((g) => ({ id: g.id, name: g.name })) : [];
  }

  let mode = 'party';   // что начнётся из лобби: 'party' — вечеринка, 'cup' — турнир

  function go(s) {
    if (s === 'cup') { mode = 'cup'; s = 'setup'; } else if ((s === 'lobby' || s === 'setup') && screen === 'title') mode = 'party';
    if (s === 'settings' || s === 'howto' || s === 'games' || s === 'pads') back = screen === 'lobby' || screen === 'dress' ? 'lobby' : 'title';
    if (screen === 'game' && s !== 'game' && party && party.active) party.stop();
    if (s !== 'game' && paused) { paused = false; renderPause(); sendPause(); }
    screen = s;
    document.body.dataset.screen = s;
    if (s === 'lobby') { allReadyShown = false; checkAllReady(); }
    if (s === 'lobby' || s === 'setup' || s === 'dress') renderGuests();
    if (s === 'game' || s === 'dress' || s === 'pads') { clearTimeout(toastTimer); $('toast').hidden = true; }
    for (const id in kbState) kbState[id] = { x: 0, y: 0, a: false, b: false };
    held.clear();
    // пальцы и клавиши из прошлого экрана не в счёт: иначе желе бежит само
    for (const a of actors.values()) Object.assign(a.inp, { x: 0, y: 0, jump: false, jumpPressed: false, push: false });
    renderKbHint();
    renderMenu();
    renderCard();
    sendScreenAll();
  }

  function startParty() {
    const list = realPlayers();
    if (screen !== 'lobby' && screen !== 'setup') return;
    if (!list.length) { toast('Сначала зайдите с телефона: наведите камеру на QR-код'); play('back', { vol: 0.5 }); return; }
    const waiting = list.filter((a) => !a.ready).map((a) => a.name);
    if (waiting.length) {
      toast('Ждём: ' + waiting.join(', '));
      play('back', { vol: 0.5 });
      return;
    }
    play('select');
    launchParty(null);
  }

  // запуск партии: games — null (случайные) или [id] (одна игра из книги)
  let waitLoad = null;
  function launchParty(games) {
    const list = realPlayers();
    if (document.readyState !== 'complete') {
      toast('Игры ещё греются, секунду…');
      if (!waitLoad) addEventListener('load', () => { const g = waitLoad.games; waitLoad = null; launchParty(g); }, { once: true });
      waitLoad = { games };
      return;
    }
    if (!party || !window.ZH || !ZH.games.length) { go('oven'); return; }
    if (!list.length) { toast('Сначала зайдите с телефона: наведите камеру на QR-код'); play('back'); return; }
    const humans = list.map((a) => ({ pid: a.player.pid, name: a.name, look: a.player.look || a.jelly.look }));
    const cup = !games && mode === 'cup';
    const dims = !games && settings.dims !== 'all' && (cup || settings.pick !== 'own') ? [settings.dims] : null;
    const ok = party.start(humans, { rounds: settings.rounds, bots: settings.bots, botLevel: settings.botLevel, games, dims, length: settings.length, vote: settings.pick === 'vote', own: !games && !cup && settings.pick === 'own' ? settings.own : null, twists: settings.twists, replay: settings.replay, cup, skip: settings.skip });
    if (!ok) { toast('Эта игра ещё в духовке'); return; }
    go('game');
  }

  // ---------------- пауза во время партии ----------------
  let paused = false, pauseIndex = 0, pauseView = 'main';
  const PAUSE_SET = ['pick', 'lang', 'sfx', 'music', 'gfx', 'shake', 'botLevel'];
  const canPick = () => !!(party && party.active && !party.cup && party.rounds > 1 && party.round < party.rounds);
  function pauseRow(key, step) {
    const row = rowOf(key);
    if (!row) return;
    cycleSetting(row, step);
    if (key === 'botLevel' && party) party.setLevel(settings.botLevel);
    if (key === 'pick' && party) party.setPick(settings.pick, settings.own);
  }

  function pauseItems() {
    if (pauseView === 'settings') {
      return [
        ...PAUSE_SET.filter((k) => k !== 'pick' || canPick()).map((k) => {
          const row = rowOf(k);
          return { id: 'set:' + k, label: row ? row.label : k, val: showValue(k, settings[k]) };
        }),
        { id: 'back', label: 'Назад' },
      ];
    }
    const items = [{ id: 'resume', label: 'Продолжить' }, { id: 'settings', label: 'Настройки' }];
    if (party && ['play', 'intro', 'set', 'setgo'].includes(party.phase)) items.push({ id: 'skip', label: party.phase === 'intro' ? 'Пропустить заставку' : 'Закончить эту игру' });
    const nx = party && party.nextGame();
    if (nx) items.push({ id: 'next', label: 'Сменить следующую', val: nx.name });
    items.push({ id: 'lobby', label: 'Выйти к столу' }, { id: 'title', label: 'Главное меню' });
    return items;
  }

  function sendPause() {
    if (!host) return;
    for (const p of host.players.values()) if (p.online) host.send(p, { t: 'pause', on: paused });
  }

  function setPaused(on) {
    if (on && (!party || !party.active || screen !== 'game')) return;
    if (paused === on) return;
    paused = on;
    pauseView = 'main';
    pauseIndex = 0;
    for (const id in kbState) kbState[id] = { x: 0, y: 0, a: false, b: false };
    held.clear();
    if (party) party.clearInputs();
    play(on ? 'whistle' : 'select', { vol: 0.6 });
    renderPause();
    sendPause();
  }

  function pauseAction(id) {
    if (!paused) return;
    if (id === 'resume') { setPaused(false); return; }
    if (id === 'settings') { pauseView = 'settings'; pauseIndex = 0; play('blip'); }
    else if (id === 'back') { pauseView = 'main'; pauseIndex = 1; play('back'); }
    else if (id.startsWith('set:')) {
      pauseRow(id.slice(4), 1);
    } else if (id === 'next') { party.swapNext(); play('blip', { pitch: 1.15 }); } else if (id === 'skip') { setPaused(false); if (party) party.skipRound(); return; }
    else if (id === 'lobby') { setPaused(false); go('lobby'); toast('Партию остановили'); return; }
    else if (id === 'title') { setPaused(false); go('title'); return; }
    renderPause();
    sendPause();
  }

  function pauseNav(dir) {
    const items = pauseItems(), n = items.length;
    if (dir === 'up') { pauseIndex = (pauseIndex + n - 1) % n; play('blip'); }
    else if (dir === 'down') { pauseIndex = (pauseIndex + 1) % n; play('blip'); }
    else if ((dir === 'left' || dir === 'right') && pauseView === 'settings' && items[pauseIndex].id.startsWith('set:')) {
      pauseRow(items[pauseIndex].id.slice(4), dir === 'left' ? -1 : 1);
      sendPause();
    } else if (dir === 'ok') { pauseAction(items[Math.min(pauseIndex, n - 1)].id); return; }
    else if (dir === 'back') { if (pauseView === 'settings') pauseAction('back'); else setPaused(false); return; }
    renderPause();
  }

  function renderPause() {
    const box = $('pause');
    box.hidden = !paused;
    document.body.classList.toggle('is-paused', paused);
    if (!paused) return;
    const items = pauseItems();
    pauseIndex = Math.min(pauseIndex, items.length - 1);
    box.innerHTML = '<h2></h2><p class="muted"></p><div class="pause-list"></div>';
    box.querySelector('h2').textContent = pauseView === 'settings' ? 'Настройки' : 'Пауза';
    box.querySelector('.muted').textContent = pauseView === 'settings'
      ? 'Меняются сразу, игра ждёт'
      : (party && party.def ? party._roundLabel(party.round) + ': ' + party.def.name : 'Игра ждёт');
    const list = box.querySelector('.pause-list');
    items.forEach((it, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = (it.val != null ? 'set-row' : 'magnet') + (i === pauseIndex ? ' is-on' : '');
      if (it.val != null) {
        b.innerHTML = '<span></span><span class="val"></span>';
        b.firstChild.textContent = it.label;
        b.lastChild.textContent = it.val;
      } else {
        b.textContent = it.label;
        b.style.setProperty('--c', it.id === 'resume' ? '#8EDB4F' : it.id === 'lobby' || it.id === 'title' ? '#FF6F91' : '#FFD23F');
      }
      b.addEventListener('click', () => { pauseIndex = i; pauseAction(it.id); });
      list.appendChild(b);
    });
    box.insertAdjacentHTML('beforeend', '<p class="pause-keys">Esc — продолжить, стрелки и Enter — выбрать</p>');
  }
  $('b-pause').addEventListener('click', () => { unlockSound(); setPaused(!paused); $('b-pause').blur(); });

  // «Пропустить» с монитора: мышкой или клавишей N — к следующему этапу партии
  let skipAt = 0;
  function skipStep() {
    if (screen !== 'game' || !party || !party.active || paused) return;
    const now = performance.now();
    if (now - skipAt < 400) return;   // двойной клик не перескакивает через два этапа
    skipAt = now;
    if (party.skip()) play('select', { vol: 0.6, pitch: 1.2 });
  }
  $('b-skip').addEventListener('click', () => { unlockSound(); skipStep(); $('b-skip').blur(); });

  function menuNav(dir) {
    if (screen === 'title') {
      const items = $('menu').children;
      if (dir === 'up' || dir === 'left') menuIndex = (menuIndex + items.length - 1) % items.length;
      if (dir === 'down' || dir === 'right') menuIndex = (menuIndex + 1) % items.length;
      if (dir === 'ok') { play('select'); items[menuIndex].click(); return; }
      if (dir !== 'back') play('blip');
      renderMenu();
    } else if (screen === 'settings') {
      const n = SETTING_ROWS.length + 1;  // + «Готово»
      if (dir === 'up') { setIndex = (setIndex + n - 1) % n; play('blip'); }
      if (dir === 'down') { setIndex = (setIndex + 1) % n; play('blip'); }
      if (setIndex < SETTING_ROWS.length && (dir === 'left' || dir === 'right' || dir === 'ok')) {
        cycleSetting(SETTING_ROWS[setIndex], dir === 'left' ? -1 : 1);
        return;
      }
      if ((dir === 'ok' && setIndex === SETTING_ROWS.length) || dir === 'back') { play('back'); go(back); return; }
      renderCard();
    } else if (screen === 'howto' || screen === 'pads' || screen === 'oven') {
      if (dir === 'ok' || dir === 'back') { play('back'); go(screen === 'oven' ? 'lobby' : back); }
    } else if (screen === 'games') {
      const list = bookList(), n = list.length;
      if (dir === 'back') { play('back'); go(back); return; }
      if (!n) return;
      if (dir === 'ok') {
        const g = list[bookIndex];
        if (g.dim === '3d' && !can3d()) { play('back'); toast('3D не запускается на этом устройстве'); return; }
        play('select'); launchParty([g.id]); return;
      }
      if (dir === 'left') bookIndex = (bookIndex + n - 1) % n;
      if (dir === 'right') bookIndex = (bookIndex + 1) % n;
      if (dir === 'up') bookIndex = bookStep(true);
      if (dir === 'down') bookIndex = bookStep(false);
      play('blip');
      renderCard();
      const on = document.querySelector('.book-item.is-on');
      if (on) on.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else if (screen === 'lobby') {
      if (dir === 'back') { play('back'); go('setup'); }
    } else if (screen === 'dress') {
      dress.nav(dir);
    } else if (screen === 'setup') {
      setup.nav(dir);
    } else if (screen === 'game') {
      if (dir === 'back') setPaused(true);
    }
  }

  function cycleSetting(row, step) {
    let i = row.values.findIndex((v) => v === settings[row.key]);
    if (i < 0) {   // значение не из списка (громкость с ползунка) — берём ближайшее
      i = 0;
      row.values.forEach((v, k) => { if (Math.abs(v - settings[row.key]) < Math.abs(row.values[i] - settings[row.key])) i = k; });
    }
    const next = row.values[(i + step + row.values.length) % row.values.length];
    play('blip', { pitch: step > 0 ? 1.15 : 0.9 });
    setSetting(row.key, next);
  }

  $('menu').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (!b) return;
    menuIndex = [...$('menu').children].indexOf(b);
    if (e.isTrusted) play('select');
    go(b.dataset.go === 'lobby' ? 'setup' : b.dataset.go);
  });
  // мышка над пунктом выбирает его (и желейки на столе это замечают)
  $('menu').addEventListener('pointerover', (e) => {
    const b = e.target.closest('[data-go]'), i = b ? [...$('menu').children].indexOf(b) : -1;
    if (i < 0 || i === menuIndex) return;
    menuIndex = i; play('blip', { vol: 0.5 }); renderMenu();
  });

  window.addEventListener('keydown', (e) => {
    unlockSound();
    if (e.target.tagName === 'INPUT') {   // пишут имя: буквы не управляют игрой
      if (e.code === 'Enter' || e.code === 'Escape') { e.preventDefault(); e.target.blur(); }
      return;
    }
    if (!e.repeat && screen === 'lobby' && e.code === 'KeyG') { e.preventDefault(); dressFirst(); return; }
    if (screen === 'dress' && (e.code === 'KeyQ' || e.code === 'KeyE')) { e.preventDefault(); dress.nav(e.code === 'KeyQ' ? 'prev' : 'next'); return; }
    if (screen === 'game' && !paused && e.code === 'KeyN' && !e.repeat) { e.preventDefault(); skipStep(); return; }
    if (screen === 'game' && (e.code === 'Escape' || e.code === 'KeyP')) {
      e.preventDefault();
      if (e.repeat) return;
      if (paused) pauseNav('back'); else setPaused(true);
      return;
    }
    if (paused) {
      const pm = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', Space: 'ok', Backspace: 'back' };
      const d = pm[e.code];
      if (d) { e.preventDefault(); if (!e.repeat || d !== 'ok') pauseNav(d); }
      return;
    }
    if (kbKey(e, true)) { e.preventDefault(); return; }   // и повтор тоже: клавишу могли зажать до старта игры
    const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', ' ': 'ok', Escape: 'back', Backspace: 'back' };
    const dir = map[e.key];
    if (!dir) return;
    if (dir === 'ok' && document.activeElement && document.activeElement.matches('button') && screen === 'title') return; // кнопка нажмётся сама
    e.preventDefault();
    if (screen === 'lobby' && dir === 'ok') { startParty(); return; }
    menuNav(dir);
  });

  let menuWas = -1;
  function renderMenu() {
    if (screen === 'title' && menuIndex !== menuWas) { if (menuWas >= 0 && fun) fun.react($('menu').children[menuIndex].dataset.go); menuWas = menuIndex; }
    [...$('menu').children].forEach((b, i) => b.classList.toggle('is-on', i === menuIndex && screen === 'title'));
  }

  // экран «Начать»: режим, раунды, свой список — js/setup.js
  const setup = window.SETUP.create({
    settings, games: () => ZH.games || [], can3d, skipped, isNew: (g) => NEW_GAMES.has(g.id), tabs: BOOK_TABS.filter((t) => t.id !== 'off'), ver: BOOK_V,
    rows: PARTY_ROWS, showValue, cycle: (key, step) => cycleSetting(rowOf(key), step), set: setSetting,
    save: () => { saveSettings(); renderLobbyBar(); }, play, toast,
    cup: () => mode === 'cup',
    ready: () => { const l = realPlayers(); return l.length > 0 && l.every((a) => a.ready); },
    start: () => startParty(), lobby: () => go('lobby'), back: () => go('title'),
  });
  // кнопки на передней доске стола: «Играть» и что именно начнётся
  function renderLobbyBar() {
    const bar = $('lobbybar');
    bar.hidden = screen !== 'lobby';
    if (!bar.hidden) $('b-setup').textContent = setup.summary();
  }
  $('b-play').addEventListener('click', () => { unlockSound(); $('b-play').blur(); startParty(); });
  $('b-dress').addEventListener('click', () => { unlockSound(); $('b-dress').blur(); dressFirst(); });
  $('b-setup').addEventListener('click', () => { unlockSound(); play('select'); go('setup'); });

  function renderCard() {
    const card = $('card');
    card.classList.remove('book', 'setup', 'pads', 'dress');
    renderLobbyBar();
    if (screen === 'dress') {
      card.hidden = false;
      dress.render(card);
    } else if (screen === 'setup') {
      card.hidden = false;
      setup.render(card);
    } else if (screen === 'settings') {
      card.hidden = false;
      card.innerHTML = '<h2>Настройки</h2><div id="set-rows"></div><div class="actions"></div>';
      const rows = card.querySelector('#set-rows');
      SETTING_ROWS.forEach((row, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'set-row' + (i === setIndex ? ' is-on' : '');
        b.innerHTML = '<span></span><span class="val"></span>';
        b.firstChild.textContent = row.label;
        b.lastChild.textContent = showValue(row.key, settings[row.key]);
        b.addEventListener('click', () => { setIndex = i; cycleSetting(row, 1); });
        rows.appendChild(b);
      });
      const done = document.createElement('button');
      done.type = 'button';
      done.className = 'magnet' + (setIndex === SETTING_ROWS.length ? ' is-on' : '');
      done.style.setProperty('--c', '#8EDB4F');
      done.textContent = 'Готово';
      done.addEventListener('click', () => { play('back'); go(back); });
      card.querySelector('.actions').appendChild(done);
    } else if (screen === 'howto') {
      card.hidden = false;
      card.innerHTML =
        '<h2>Как играть</h2>' +
        '<ol>' +
          '<li>Наведи камеру телефона на QR-код слева вверху. Или открой адрес под ним и введи код.</li>' +
          '<li>Слепи своё желе в гардеробе: вкус, форма, глаза, шапка. Всё бесплатно.</li>' +
          '<li>Бегай по столу джойстиком, прыгай и толкай других.</li>' +
          '<li>На компьютере нажми «Начать»: выбери игры сам, доверься случаю или голосуйте перед каждым раундом.</li>' +
          '<li>На телефоне нажми «Готов». Запустить игру и открыть меню можно только на компьютере.</li>' +
          '<li>Пульт сам меняется под каждую игру. Боты добавятся, если вас мало.</li>' +
          '<li>«Турнир» — пары на вылет, остальные болеют.</li>' +
          '<li>Любое желе можно схватить мышкой и бросить.</li>' +
          '<li>Есть джойстик от PS4, PS5 или Xbox? Подключи к компьютеру и нажми ✕ или A. Нет телефона? «Играй с клавиатуры»: WASD, Пробел и Shift. Второй игрок за той же клавиатурой — стрелки и правый Shift.</li>' +
        '</ol>' +
        '<div class="actions"><button type="button" class="magnet is-on" style="--c:#8EDB4F">Понятно</button></div>';
      card.querySelector('.magnet').addEventListener('click', () => { play('back'); go(back); });
    } else if (screen === 'pads') {
      card.hidden = false;
      card.classList.add('pads');
      const kb = (t) => '<kbd>' + t + '</kbd>', btn = (x, y, c, t) => '<circle cx="' + x + '" cy="' + y + '" r="15" fill="' + c + '"/><text x="' + x + '" y="' + (y + 7) + '">' + t + '</text>';
      card.innerHTML =
        '<h2>Управление</h2><h3>Клавиатура</h3>' +
        '<p>' + kb('W') + kb('A') + kb('S') + kb('D') + ' — бег, ' + kb('Пробел') + ' — прыжок, ' + kb('Shift') + ' — толчок, ' + kb('G') + ' — гардероб, ' + kb('Enter') + ' — начать</p>' +
        '<p>Второй игрок: стрелки — бег, ' + kb('правый Shift') + ' — прыжок, ' + kb('правый Ctrl') + ' — толчок</p>' +
        '<h3>Джойстик PS4, PS5, Xbox или USB</h3>' +
        '<div class="pad-pic"><svg viewBox="0 0 340 210" aria-hidden="true"><path d="M78 34q92-18 184 0q34 6 48 66t10 84q-8 22-34 8-22-14-40-44H94q-18 30-40 44-26 14-34-8-4-24 10-84t48-66z" fill="#4D6BFE"/>' +
          '<rect x="124" y="36" width="92" height="46" rx="9" fill="#FFF8E7"/><path d="M66 58h16v14h14v16H82v14H66V88H52V72h14z" fill="#FFF8E7"/><circle cx="122" cy="122" r="24" fill="#FFF8E7"/><circle cx="122" cy="122" r="13" fill="#FFE14D"/><circle cx="218" cy="122" r="24" fill="#FFF8E7"/>' +
          btn(268, 50, '#8EDB4F', '△') + btn(268, 110, '#5BC0EB', '✕') + btn(298, 80, '#FF7F92', '○') + btn(238, 80, '#FFB6E1', '□') + '</svg>' +
          '<ul><li>Стик — бег</li><li>' + kb('✕') + ' — прыжок, кнопка «А» в играх</li><li>' + kb('○') + ' — толчок, кнопка «Б»</li><li>' + kb('△') + ' — гардероб</li><li>' + kb('Options') + ' — начать, а в игре пауза</li></ul></div>' +
        '<ol><li>Подключи джойстик к компьютеру проводом USB.</li>' +
          '<li>Или без провода: зажми ' + kb('Share') + ' и ' + kb('PS') + ', пока огонёк не замигает, и найди «Wireless Controller» в Bluetooth компьютера.</li>' +
          '<li>Нажми ' + kb('✕') + ' — и твоё желе за столом. Можно прийти и посреди вечеринки.</li></ol>' +
        '<p id="pad-live"></p>' +
        '<div class="actions"><button type="button" class="magnet is-on" style="--c:#8EDB4F">Понятно</button></div>';
      card.querySelector('.magnet').addEventListener('click', () => { play('back'); go(back); });
      renderPadLive();
    } else if (screen === 'games') {
      card.hidden = false;
      card.classList.add('book');
      const LAYOUT = { move: 'джойстик и две кнопки', run: 'джойстик и прыжок', stick: 'только джойстик', tap: 'одна кнопка', mash: 'две кнопки по очереди' };
      const list = bookList();
      const has3d = list.some((g) => g.dim === '3d');
      card.innerHTML = '<h2>Книга мини-игр</h2><p class="muted">Выбери игру — сыграем один раунд. Боты добавятся сами.</p>' +
        '<div class="book-tabs">' + BOOK_TABS.map((t) => '<button type="button" data-tab="' + t.id + '"' + (t.id === bookTab ? ' class="is-on"' : '') + '>' + t.name + '</button>').join('') + '</div>' +
        (list.length ? '' : '<p class="muted">Тут пусто. Наведи на игру и нажми «Убрать», чтобы она не выпадала в партии.</p>') +
        (list.some((g) => g.dim !== '3d') ? '<h3 class="book-sec">2D — на кухонном столе</h3><div class="book-grid" data-dim="2d"></div>' : '') +
        (has3d ? '<h3 class="book-sec">3D — большая кухня</h3><div class="book-grid" data-dim="3d"></div>' : '') +
        '<div class="actions"><button type="button" class="magnet" style="--c:#8EDB4F">Назад</button></div>';
      list.forEach((g, i) => {
        const is3d = g.dim === '3d';
        const off = is3d && !can3d();
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'book-item' + (is3d ? ' is-3d' : '') + (i === bookIndex ? ' is-on' : '');
        b.disabled = off;
        b.innerHTML = '<b></b><span></span><i></i>';
        const pic = new Image();
        pic.className = 'book-pic'; pic.alt = ''; pic.loading = 'lazy';
        pic.onerror = () => pic.remove();
        pic.src = 'img/games/' + g.id + '.webp' + BOOK_V;
        b.children[0].textContent = g.name;
        b.children[1].textContent = g.goal || '';
        b.children[2].textContent = off ? 'нужна видеокарта с WebGL' : ((g.pad && g.pad.about) || LAYOUT[(g.pad && g.pad.layout) || 'move'] || '');
        b.prepend(pic);
        if (NEW_GAMES.has(g.id)) { const n = document.createElement('em'); n.className = 'book-new'; n.textContent = 'новая'; b.appendChild(n); }
        b.addEventListener('click', () => { bookIndex = i; play('select'); launchParty([g.id]); });
        const cell = document.createElement('div'), sk = document.createElement('button');
        cell.className = 'book-cell';
        sk.type = 'button'; sk.className = 'book-skip';
        const show = () => { const o = skipped(g.id); cell.classList.toggle('is-off', o); sk.textContent = o ? 'Вернуть' : 'Убрать'; sk.title = o ? 'Снова выпадает в партиях' : 'Не предлагать в вечеринке и турнире'; };
        sk.addEventListener('click', () => {
          const now = Array.isArray(settings.skip) ? settings.skip : [];
          settings.skip = skipped(g.id) ? now.filter((x) => x !== g.id) : [...now, g.id];
          try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
          play('blip'); show();
        });
        show();
        cell.append(b, sk);
        card.querySelector('.book-grid[data-dim="' + (is3d ? '3d' : '2d') + '"]').appendChild(cell);
      });
      card.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => { bookTab = t.dataset.tab; bookIndex = 0; play('blip'); renderCard(); card.scrollTop = 0; }));
      card.querySelector('.actions .magnet').addEventListener('click', () => { play('back'); go(back); });
    } else if (screen === 'oven') {
      card.hidden = false;
      const n = settings.bots;
      const lvl = { auto: 'под вас', easy: 'слабые', normal: 'обычные', hard: 'сильные' }[settings.botLevel];
      const bots = n === 'auto' ? 'боты добавятся сами (' + lvl + ')'
        : n === 0 ? 'без ботов'
        : n + (n === 1 ? ' бот' : n < 5 ? ' бота' : ' ботов') + ' (' + lvl + ')';
      card.innerHTML =
        '<h2>Мини-игры ещё в духовке</h2>' +
        '<p>Партия соберётся так: ' + settings.rounds + ' раундов, ' + bots + '.</p>' +
        '<p class="muted">Первые игры скоро достанем из духовки. А пока можно толкаться за столом.</p>' +
        '<div class="actions"><button type="button" class="magnet is-on" style="--c:#FFE14D">Назад к столу</button></div>';
      card.querySelector('.magnet').addEventListener('click', () => { play('back'); go('lobby'); });
    } else {
      card.hidden = true;
      card.innerHTML = '';
    }
  }

  // список гостей на дверце
  function renderGuests() {
    $('guests').querySelector('h2').textContent = mode === 'cup' ? 'Турнир' : 'Гости';
    const ul = $('guest-list');
    ul.innerHTML = '';
    const list = [...actors.values()].filter((a) => a.player);
    for (const a of list) {
      const li = document.createElement('li');
      if (a.offline) li.className = 'off';
      const c = document.createElement('canvas');
      c.width = c.height = 68;
      const pc = c.getContext('2d');
      pc.scale(2, 2);
      try { JELLY.drawPortrait(pc, a.player.look, 17, 19, 30, 0); } catch (e) {}
      const name = document.createElement('span');
      name.className = 'gname';
      name.textContent = a.name;
      li.append(c, name);
      if (a.player.local) {
        const kb = document.createElement('button');
        kb.type = 'button'; kb.className = 'gdress'; kb.textContent = 'Наряд'; kb.title = 'Сменить вкус, шапку и имя';
        kb.addEventListener('click', () => { unlockSound(); kb.blur(); openDress(a.key); });
        const out = document.createElement('button');
        out.type = 'button'; out.className = 'gout'; out.textContent = '×'; out.title = 'Убрать из-за стола';
        out.addEventListener('click', () => { play('back', { vol: 0.5 }); removeActor(a.key); syncDemos(); renderGuests(); renderKbHint(); checkAllReady(); });
        li.append(kb, out);
      }
      const st = document.createElement('span');
      if (a.ready && !a.offline) st.className = 'check';
      else { st.className = 'wait'; st.textContent = a.offline ? 'нет' : '…'; }
      li.append(st);
      ul.appendChild(li);
    }
    if (screen === 'setup') setup.changed('guests');
    if (screen === 'dress') dress.changed();
    const on = list.filter((a) => !a.offline);
    const ready = on.filter((a) => a.ready).length;
    $('guest-foot').textContent = !list.length
      ? 'Пока никого. Наведите камеры на QR-код или нажмите кнопку на джойстике.'
      : !on.length ? 'Все отошли — ждём, пока вернутся'
      : ready === on.length ? 'Все готовы' : 'Готовы ' + ready + ' из ' + on.length;
  }

  let toastTimer = 0;
  function toast(text) {
    const t = $('toast');
    t.hidden = false;
    t.textContent = text;
    t.style.animation = 'none';
    void t.offsetWidth;
    t.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
    if (host) host.broadcast({ t: 'toast', text });   // то же сообщение — на телефоны
  }

  // ---------------- цикл ----------------
  let time = 0;

  function update(dt) {
    time += dt;
    rushMusic(); tell3d();
    if (party && party.active) {
      if (!paused) party.update(dt);
      shake = Math.max(0, shake - dt * 30);
      return;
    }
    updateGrab(dt);

    // буквы падают при загрузке
    for (const L of letters) {
      if (!L.landed) {
        L.dropV += 3200 * dt;
        L.drop += L.dropV * dt;
        if (L.drop >= 0) {
          L.drop = 0;
          L.landed = true;
          wobbleLetter(L, 1, (L.i % 2 ? 1 : -1));
          play('splat', { vol: 0.35, pitch: 0.8 + L.i * 0.06 });
          burst('drops', L.x + L.w / 2, L.y + L.h - 4, { color: L.color, n: 8, power: 0.6 });
          if (settings.shake) shake = Math.min(10, shake + 5);
        }
      }
      // пружины: сплющивание и перекос
      L.vy += (-(L.sy - 1) * 260 - L.vy * 9) * dt;
      L.sy += L.vy * dt;
      L.vsk += (-L.sk * 220 - L.vsk * 8) * dt;
      L.sk += L.vsk * dt;
    }

    if (world) {
      for (const a of actors.values()) {
        if (a.demo) demoThink(a, dt);
        const inp = a.offline ? { x: 0, y: 0, jump: false, jumpPressed: false, push: false } : a.walk ? walkIn(a, dt) : a.inp;
        if (a.grabbed) { a.body.gravityScale = 0; a.inp.jumpPressed = false; a.inp.push = false; continue; }
        a.ctrl.update(dt, inp);
        a.inp.jumpPressed = false;
        a.inp.push = false;
      }
      world.step(dt);

      for (const a of actors.values()) {
        const b = a.body;
        // упал за край — возвращаем сверху
        if (b.y > VH + 200 || b.x < -200 || b.x > VW + 200) { b.x = 800; b.y = -60; b.vx = b.vy = 0; }
        const q = world.lerp ? world.lerp(b) : b;   // плавно между подшагами физики
        a.jelly.update(dt, { x: q.x, y: q.y, vx: b.vx, vy: b.vy, grounded: b.grounded, facing: a.ctrl.facing });
        if (a.emoteT > 0) { a.emoteT -= dt; if (a.emoteT <= 0) a.emote = null; }
        if (a.jelly.lookAt && !a.grabbed) lookAround(a, dt);
      }

      // вишня: укатилась — возвращаем на доску; вращение по скорости
      if (ball) {
        const bb = ball.body;
        if (bb.y > VH + 200 || bb.x < -200 || bb.x > VW + 200) { bb.x = 830; bb.y = -40; bb.vx = bb.vy = 0; }
        ball.angle += (bb.vx / BALL_R) * dt;
      }

      // давно ушедших (net удалил из списка) убираем со стола
      if (host) {
        for (const a of [...actors.values()]) {
          if (a.player && !a.player.local && !host.players.has(a.key)) { removeActor(a.key); renderGuests(); syncDemos(); }
        }
      }
    }

    plateWob = Math.max(0, plateWob - dt * 2.5);
    shake = Math.max(0, shake - dt * 30);
    jarLid.open = Math.max(0, jarLid.open - dt * 1.6);
    if (fun) fun.update(dt, screen === 'title' || screen === 'lobby');
    if (fx) fx.update(dt);
  }

  // ---------------- мышка: схватить желе (или вишню) и бросить ----------------
  const grab = { on: false, who: null, body: null, ox: 0, oy: 0, x: 0, y: 0, hist: [] };

  function toWorld(e) { return { x: (e.clientX - OX) / S, y: (e.clientY - OY) / S }; }

  function pickAt(p) {
    let best = null, bd = 1e9;
    for (const a of actors.values()) {
      const b = a.body, d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < b.r * 1.35 && d < bd) { bd = d; best = { who: a, body: b }; }
    }
    if (!best && ball) {
      const b = ball.body, d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < BALL_R * 1.8) best = { who: ball, body: b };
    }
    return best;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (party && party.active) return;
    const p = toWorld(e);
    const hit = pickAt(p);
    if (!hit) { if (fun) { unlockSound(); fun.click(p); } return; }
    unlockSound();
    Object.assign(grab, { on: true, who: hit.who, body: hit.body, ox: hit.body.x - p.x, oy: hit.body.y - p.y, x: p.x, y: p.y, hist: [{ x: p.x, y: p.y, t: performance.now() }] });
    hit.who.grabbed = true;
    if (hit.who.jelly) { hit.who.jelly.poke(0, -1, 0.7); hit.who.emote = pickOne(['Эй!', 'Куда?!', 'Ой-ой', 'Пусти!']); hit.who.emoteT = 1.4; }
    play('grab', { vol: 0.6 }); play('wobble', { vol: 0.4, pitch: 1.3 });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    document.body.style.cursor = 'grabbing';
  });

  window.addEventListener('pointermove', (e) => {
    const p = toWorld(e);
    if (grab.on) {
      grab.x = p.x; grab.y = p.y;
      const now = performance.now();
      grab.hist.push({ x: p.x, y: p.y, t: now });
      while (grab.hist.length > 2 && now - grab.hist[0].t > 90) grab.hist.shift();
    } else if (!(party && party.active) && e.target === canvas) {
      document.body.style.cursor = pickAt(p) ? 'grab' : fun && fun.over(p) ? 'pointer' : '';
    }
  });

  function release() {
    if (!grab.on) return;
    const h = grab.hist, b = grab.body;
    let vx = 0, vy = 0;
    if (h.length > 1) {
      const a = h[0], z = h[h.length - 1], dtm = Math.max(16, z.t - a.t) / 1000;
      vx = (z.x - a.x) / dtm; vy = (z.y - a.y) / dtm;
    }
    const sp = Math.hypot(vx, vy), max = 2600;
    if (sp > max) { vx *= max / sp; vy *= max / sp; }
    b.vx = vx; b.vy = vy; b.gravityScale = 1;
    grab.who.grabbed = false;
    if (sp > 500) { play('throw', { vol: 0.6 }); play('whoosh', { vol: 0.5 }); }
    if (grab.who.jelly) grab.who.jelly.poke(-Math.sign(vx) || 0, -1, Math.min(1, sp / 2000));
    grab.on = false; grab.who = null; grab.body = null;
    document.body.style.cursor = '';
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  // тянем тело к курсору пружиной (физика остаётся живой: толкается, бьётся)
  function updateGrab(dt) {
    if (!grab.on || !grab.body) return;
    const b = grab.body;
    const tx = grab.x + grab.ox * 0.6, ty = grab.y + grab.oy * 0.6;
    let vx = (tx - b.x) * 16, vy = (ty - b.y) * 16;
    const sp = Math.hypot(vx, vy);
    if (sp > 3000) { vx *= 3000 / sp; vy *= 3000 / sp; }
    b.vx = vx; b.vy = vy;
    b.gravityScale = 0;
    if (grab.who.jelly && grab.who.jelly.lookAt) grab.who.jelly.lookAt(grab.x, grab.y + 200);
  }

  function pickOne(a) { return a[(Math.random() * a.length) | 0]; }

  // желе смотрит на соседа или на вишню, иногда — в сторону
  function lookAround(a, dt) {
    a.lookT = (a.lookT || 0) - dt;
    if (a.lookT > 0) return;
    a.lookT = 0.4 + Math.random() * 1.2;
    let best = null, bd = 520;
    for (const o of actors.values()) {
      if (o === a || o.offline) continue;
      const d = Math.hypot(o.body.x - a.body.x, o.body.y - a.body.y);
      if (d < bd) { bd = d; best = { x: o.body.x, y: o.body.y - JR * 0.3 }; }
    }
    if (ball) {
      const d = Math.hypot(ball.body.x - a.body.x, ball.body.y - a.body.y);
      if (d < 380 && (Math.abs(ball.body.vx) > 80 || !best)) best = { x: ball.body.x, y: ball.body.y };
    }
    if (Math.random() < 0.2) best = null;   // задумался
    a.jelly.lookAt(best ? best.x : null, best ? best.y : null);
  }

  // ---------------- рисование ----------------
  const INK = '#2B1A3D';

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function inked(fill, lw) {
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = lw || 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  function drawTable() {
    const y = TABLE_Y;
    ctx.fillStyle = '#C98B55';
    ctx.fillRect(-3000, y, VW + 6000, 3000);
    // торец столешницы
    ctx.fillStyle = '#8A5A33';
    ctx.fillRect(-3000, y + 26, VW + 6000, 3000);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-3000, y); ctx.lineTo(VW + 3000, y);
    ctx.moveTo(-3000, y + 26); ctx.lineTo(VW + 3000, y + 26);
    ctx.stroke();
    // волокна дерева
    ctx.strokeStyle = 'rgba(43,26,61,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const x = -60 + i * 210;
      ctx.moveTo(x, y + 9 + (i % 3) * 5);
      ctx.bezierCurveTo(x + 50, y + 4, x + 90, y + 18, x + 150, y + 11 + (i % 2) * 4);
    }
    ctx.stroke();
  }

  // жёсткая смещённая тень — как у магнитов и бирок в HTML
  const SHADOW = 'rgba(43,26,61,0.22)';
  function hardShadow(x, y, w, h, r) {
    ctx.fillStyle = SHADOW;
    rr(x + 9, y + 9, w, h, r);
    ctx.fill();
  }

  function drawFridge() {
    const f = PROPS.fridge;
    hardShadow(f.x, f.y, f.w, f.h - 6, [34, 34, 10, 10]);
    // ножки
    ctx.fillStyle = INK;
    ctx.fillRect(f.x + 26, TABLE_Y - 6, 26, 6);
    ctx.fillRect(f.x + f.w - 52, TABLE_Y - 6, 26, 6);
    rr(f.x, f.y, f.w, f.h - 6, [34, 34, 10, 10]);
    inked('#CFE8F7');
    // дверцы
    ctx.beginPath();
    ctx.moveTo(f.x, f.y + 128); ctx.lineTo(f.x + f.w, f.y + 128);
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    // ручки
    rr(f.x + f.w - 30, f.y + 34, 12, 64, 6); inked('#F4F1F8');
    rr(f.x + f.w - 30, f.y + 160, 12, 110, 6); inked('#F4F1F8');
    // блик
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    rr(f.x + 16, f.y + 18, 10, 70, 5); ctx.fill();
    // магнитик-клубничка на морозилке
    ctx.fillStyle = '#FF4F79';
    ctx.beginPath(); ctx.arc(f.x + 60, f.y + 70, 15, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#8EDB4F';
    ctx.beginPath(); ctx.ellipse(f.x + 60, f.y + 54, 9, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  function drawBoard() {
    const b = PROPS.board;
    hardShadow(b.x, b.y, b.w + 40, b.h, 8);
    rr(b.x, b.y, b.w, b.h, 8);
    inked('#E2B07A');
    // ручка доски с дыркой
    rr(b.x + b.w - 6, b.y + 4, 46, b.h - 8, 9);
    inked('#E2B07A');
    ctx.fillStyle = '#C98B55';
    ctx.beginPath(); ctx.arc(b.x + b.w + 24, b.y + b.h / 2, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(43,26,61,0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x + 20, b.y + 9); ctx.lineTo(b.x + 300, b.y + 9);
    ctx.moveTo(b.x + 420, b.y + 16); ctx.lineTo(b.x + 760, b.y + 16);
    ctx.stroke();
  }

  function drawPlate() {
    const p = PROPS.plate;
    const sq = Math.sin(time * 40) * plateWob * 5;
    ctx.beginPath();
    ctx.ellipse(p.x + p.w / 2, p.y + 16 + sq * 0.3, p.w / 2 + 6, 14 - sq * 0.4, 0, 0, Math.PI * 2);
    inked('#FFFFFF');
    ctx.beginPath();
    ctx.ellipse(p.x + p.w / 2, p.y + 12 + sq, p.w / 2 - 28, 7, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#4D6BFE';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawSpoon() {
    const s = PROPS.spoon;
    rr(s.x + 40, s.y + 4, s.w - 40, 9, 5);
    inked('#D9DCE6');
    ctx.beginPath();
    ctx.ellipse(s.x + 30, s.y + 8, 34, 13, 0, 0, Math.PI * 2);
    inked('#D9DCE6');
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(s.x + 22, s.y + 4, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawJar() {
    const j = PROPS.jar;
    hardShadow(j.x, j.y + 14, j.w, j.h - 14, [18, 18, 10, 10]);
    rr(j.x, j.y + 14, j.w, j.h - 14, [18, 18, 10, 10]);
    inked('rgba(255,111,145,0.85)');
    // крышка подпрыгивает, когда из банки вылетает гость
    const o = jarLid.open;
    const lift = Math.sin(Math.min(1, (1 - o) * 1.4) * Math.PI) * o * 70;
    ctx.save();
    ctx.translate(j.x + j.w / 2, j.y + 11 - lift);
    ctx.rotate(-o * 0.5 * Math.sin((1 - o) * 9));
    rr(-j.w / 2 - 6, -11, j.w + 12, 22, 6);
    inked('#FFE14D');
    ctx.restore();
    // этикетка
    rr(j.x + 12, j.y + 60, j.w - 24, 54, 4);
    inked('#FFFFFF', 2.5);
    ctx.fillStyle = INK;
    ctx.font = '22px Pangolin, cursive';
    ctx.textAlign = 'center';
    ctx.fillText('джем', j.x + j.w / 2, j.y + 94);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    rr(j.x + 10, j.y + 30, 8, 24, 4); ctx.fill();
  }

  function drawBall() {
    if (!ball) return;
    const b = ball.body;
    const q = world.lerp ? world.lerp(b) : b;
    ctx.save();
    ctx.translate(q.x, q.y);
    // тень-клякса
    ctx.fillStyle = SHADOW;
    ctx.beginPath(); ctx.arc(7, 7, BALL_R, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(ball.angle);
    // хвостик
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(0, -BALL_R + 4); ctx.quadraticCurveTo(6, -BALL_R - 14, 16, -BALL_R - 22); ctx.stroke();
    ctx.strokeStyle = '#5BAA3A'; ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(20, -BALL_R - 20, 11, 5, -0.5, 0, Math.PI * 2);
    inked('#8EDB4F', 2.5);
    // ягода
    ctx.beginPath(); ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
    inked('#D7263D');
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(-9, -10, 6, 9, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.lineCap = 'butt';
  }

  function drawLetter(L) {
    const x = L.x + L.w / 2, base = L.y + L.h + L.drop;
    ctx.save();
    ctx.translate(x, base);
    const idle = L.landed ? Math.sin(time * 1.9 + L.i * 0.75) : 0;   // буквы тихонько дышат волной
    ctx.transform(1, 0, L.sk * 0.25 + idle * 0.018, 1, 0, 0);
    ctx.scale(1 + (1 - L.sy) * 0.6 - idle * 0.008, L.sy + idle * 0.014);
    ctx.fillStyle = SHADOW;
    rr(-L.w / 2 + 8, -L.h + 8, L.w, L.h, 22);
    ctx.fill();
    // тело-кубик
    rr(-L.w / 2, -L.h, L.w, L.h, 22);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = L.color;
    ctx.fill();
    ctx.globalAlpha = 1;
    // свет проходит сквозь желе: сверху светлее, внизу гуще, в углу — тёплое пятно
    if (!L.g1) {
      L.g1 = ctx.createLinearGradient(0, -L.h, 0, 0);
      L.g1.addColorStop(0, 'rgba(255,255,255,0.34)'); L.g1.addColorStop(0.45, 'rgba(255,255,255,0)'); L.g1.addColorStop(0.6, 'rgba(43,26,61,0)'); L.g1.addColorStop(1, 'rgba(43,26,61,0.26)');
      L.g2 = ctx.createRadialGradient(L.w * 0.2, -L.h * 0.2, 2, L.w * 0.2, -L.h * 0.2, L.w * 0.55);
      L.g2.addColorStop(0, 'rgba(255,246,214,0.6)'); L.g2.addColorStop(1, 'rgba(255,246,214,0)');
    }
    ctx.fillStyle = L.g1; ctx.fill();
    ctx.fillStyle = L.g2; ctx.fill();
    rr(-L.w / 2, -L.h, L.w, L.h, 22);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // блик
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(-L.w / 2 + 20, -L.h + 24, 9, 14, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // буква
    ctx.font = (L.ch === 'Ж' ? 60 : 74) + 'px "Dela Gothic One", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 13;
    ctx.strokeText(L.ch, 2, -L.h / 2 + 7);
    ctx.fillStyle = '#FFF8E7';
    ctx.fillText(L.ch, 2, -L.h / 2 + 3);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    const sy = shake ? (Math.random() - 0.5) * shake : 0;
    ctx.setTransform(DPR * S, 0, 0, DPR * S, DPR * (OX + sx), DPR * (OY + sy));

    if (party && party.active) { party.draw(ctx); return; }

    if (window.BACKDROP && BACKDROP.drawEvening) BACKDROP.drawEvening(ctx);
    if (festive) BACKDROP.drawLive(ctx, performance.now() / 1000);
    if (fun) fun.drawBack(ctx);
    drawTable();
    drawFridge();
    drawJar();
    drawSpoon();
    drawPlate();
    drawBoard();
    if (fun) fun.drawProps(ctx);
    letters.forEach(drawLetter);
    drawBall();

    const list = [...actors.values()].sort((a, b) => (b.offline - a.offline)), tags = [];
    for (const a of list) {
      try {
        a.jelly.draw(ctx, {
          name: a.demo ? '' : a.name,
          alpha: a.offline ? 0.4 : 1,
          emote: a.emote,
          ready: a.ready && !a.offline,
          scale: 1, tags,
        });
      } catch (e) { /* художник ещё рисует */ }
    }
    if (window.Jelly && Jelly.drawTags) Jelly.drawTags(ctx, tags);   // имена поверх всех и без наложений
    if (fun) fun.drawFront(ctx);
    if (fx) try { fx.draw(ctx); } catch (e) {}
  }

  // Браузер сообщает время кадра неровно (15, 18, 16 мс…), и движение мелко дрожит. Шаг подгоняется
  // под частоту экрана, а накопленная разница возвращается незаметными долями — часы не отстают.
  const ticks = [];
  let period = 1 / 60, debt = 0;
  function evenDt(raw) {
    if (!(raw > 0)) return 0;
    if (raw > 0.1) { debt = 0; return 0.05; }
    ticks.push(raw);
    if (ticks.length >= 24) {
      const m = ticks.slice().sort((a, b) => a - b)[ticks.length >> 1];
      if (m > 0.004 && m < 0.04) period = Math.abs(m - period) < period * 0.02 ? period + (m - period) * 0.2 : m;
      ticks.length = 0;
    }
    const n = Math.round(raw / period);
    const d = n >= 1 && n <= 3 && Math.abs(raw - n * period) < period * 0.35 ? n * period : raw;
    debt += raw - d;
    const back = clamp(debt * 0.1, -period * 0.03, period * 0.03);
    debt -= back;
    return clamp(d + back, 0, 0.05);
  }

  let last = performance.now();
  function loop(t) {
    const dt = evenDt((t - last) / 1000);
    last = t;
    pollPads();
    update(dt);
    if (window.STAGE3D && STAGE3D.visible !== hudOver3d) resize();
    draw();
    requestAnimationFrame(loop);
  }

  let hudOver3d = false;
  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    // на 4K-телевизоре холст не больше ~2560 px по ширине — иначе падает FPS
    DPR = Math.min(window.devicePixelRatio || 1, 2, 2560 / Math.max(1, W));
    // поверх 3D лежат только подписи и счёт: видеокарту бережём для сцены
    hudOver3d = !!(window.STAGE3D && STAGE3D.visible);
    if (hudOver3d) DPR = Math.min(DPR, { high: 1920, low: 1280 }[settings.gfx] / Math.max(1, W) || 1600 / Math.max(1, W));
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    S = Math.min(W / VW, H / VH);
    OX = (W - VW * S) / 2;
    OY = (H - VH * S) / 2;
    // дверца холодильника
    const door = $('door');
    door.style.left = (OX + DOOR.x * S) + 'px';
    door.style.top = (OY + DOOR.y * S) + 'px';
    door.style.width = DOOR.w + 'px';
    door.style.height = DOOR.h + 'px';
    door.style.transform = 'scale(' + S + ')';
    // приглашение — над холодильником, кнопка клавиатуры — на передней доске стола
    $('gamebtns').style.transform = 'scale(' + Math.max(0.6, S) + ')';   // кнопки растут вместе с полем и не лезут на счёт
    const at = (id, x, y, r) => { const s = $(id).style; s.left = (OX + x * S) + 'px'; s.top = (OY + y * S) + 'px'; s.transform = 'scale(' + S + ') rotate(' + r + 'deg)'; };
    $('join').style.width = '386px'; $('join').style.height = '234px';
    at('join', 24, 8, -0.6);
    at('kb-join', 34, 850, -0.4);
    at('lang', 446, 851, 0.4);
    at('pad-join', 1566, 851, 0.4); $('pad-join').style.transform += ' translateX(-100%)';   // по правому краю: надпись меняется
    at('lobbybar', 640, 838, 0);
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // ---------------- старт ----------------
  window.addEventListener('resize', resize);
  if (window.BACKDROP) try { BACKDROP.apply(document.body); } catch (e) { console.warn(e); }
  resize();
  settings.sfx = typeof settings.sfx === 'number' ? clamp(settings.sfx, 0, 1) : DEFAULTS.sfx;
  applyLang();
  applySeason();
  applySound();
  try { sfx.unlock(); } catch (e) {}   // если браузер разрешает, мелодия заиграет без единого нажатия
  applyGfx();
  syncDemos();
  renderMenu();
  renderGuests();
  startNet();
  addEventListener('pagehide', () => { if (host) host.close(); });   // сразу освободить код комнаты
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  // случайное F5 посреди партии: браузер переспросит
  addEventListener('beforeunload', (e) => { if (party && party.active) { e.preventDefault(); e.returnValue = ''; } });
  requestAnimationFrame(loop);
  if (document.fonts) document.fonts.load('76px "Dela Gothic One"');

  // для отладки
  // экран игры открыли с телефона — подсказать, что телефон здесь пульт
  try {
    const small = Math.min(window.screen.width, window.screen.height) < 600;
    if (small && matchMedia('(pointer: coarse)').matches && !sessionStorage.getItem('zh-gate-stay')) {
      $('phone-gate').hidden = false;
      $('gate-stay').addEventListener('click', () => { $('phone-gate').hidden = true; sessionStorage.setItem('zh-gate-stay', '1'); });
    }
  } catch (e) {}

  window.__zh = { actors, world, letters, get screen() { return screen; }, go, settings, get host() { return host; }, get party() { return party; }, fun };
})();
