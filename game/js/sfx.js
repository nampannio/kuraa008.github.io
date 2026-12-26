/*
 * SFX — синтезированные звуки «желейного» мира (только WebAudio, без файлов).
 *
 *   SFX.unlock()                    — вызвать на первом жесте пользователя (click/touch)
 *   SFX.play(name, { vol, pitch })  — pitch 1 = как есть; вокруг него случайный разброс ±4%; jitter: 0 — ровно (для мелодий)
 *   SFX.volume  (0..1, по умолч. 0.7)
 *   SFX.muted   (bool)
 *   SFX.music(on, track)            — музыка по кругу: track 'menu' (по умолч.) | 'game' | 'final';
 *                                     смена трека — кроссфейд ~0.5 с
 *
 * До unlock() play() молча ничего не делает и не падает.
 */
(function () {
  'use strict';

  var ctx = null;          // единственный AudioContext, создаётся лениво в unlock()
  var master = null;       // мастер-громкость (volume / muted)
  var comp = null;         // DynamicsCompressor на выходе
  var sfxBus = null;       // шина эффектов
  var musicBus = null;     // шина музыки (уровень ~0.15)
  var noiseBuf = null;     // общий буфер белого шума

  var _volume = 0.7;
  // на своём компьютере при разработке игра всегда молчит (звук включить: ?sound=1)
  var SILENT = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]sound=1/.test(location.search);
  var _muted = false;
  var _musicOn = false;

  var MUSIC_LEVEL = 0.2;
  var MAX_SAME = 4;        // не больше N одинаковых звуков...
  var WINDOW = 0.1;        // ...за это время (сек)
  var recent = {};         // name -> [времена старта]

  // ---------- базовые узлы ----------

  function effVol() { return _muted || SILENT ? 0 : _volume; }

  function applyMaster() {
    if (!ctx) return;
    master.gain.setTargetAtTime(effVol(), ctx.currentTime, 0.03);
  }

  function ensureContext() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }

    // resume() срабатывает не сразу: мелодия стартует, когда звук действительно ожил
    ctx.onstatechange = function () {
      if (ctx.state === 'running' && _musicOn) startMusic();
      if (window.SFX && SFX.onstate) SFX.onstate(ctx.state);
    };

    master = ctx.createGain();
    master.gain.value = effVol();
    // компрессор-лимитер на выходе: без клиппинга при куче звуков + музыка
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 10;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    master.connect(comp);
    comp.connect(ctx.destination);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 1;
    sfxBus.connect(master);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(master);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  // огибающая: быстрая атака, экспоненциальное затухание
  function envelope(g, t, attack, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  // тон с опциональным глиссандо f0 -> f1
  function tone(dest, type, f0, f1, t, dur, peak, attack) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    envelope(g, t, attack || 0.005, peak, dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  // шум через фильтр с возможным свипом частоты
  function noise(dest, t, dur, peak, filterType, f0, f1, q, att) {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    var flt = ctx.createBiquadFilter();
    flt.type = filterType || 'lowpass';
    flt.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    flt.Q.value = q || 0.7;
    var g = ctx.createGain();
    envelope(g, t, att || 0.01, peak, dur);
    s.connect(flt);
    flt.connect(g);
    g.connect(dest);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  // ---------- звуки ----------
  // каждый: function(t, p, out) — t старт, p множитель высоты, out — шина с громкостью

  var SOUNDS = {
    // вход игрока — мягкий «поп»
    pop: function (t, p, out) {
      tone(out, 'sine', 520 * p, 880 * p, t, 0.09, 0.35, 0.003);
    },

    // прыжок — пружинка: вверх, потом вниз
    boing: function (t, p, out) {
      tone(out, 'sine', 220 * p, 520 * p, t, 0.12, 0.4, 0.004);
      tone(out, 'sine', 520 * p, 300 * p, t + 0.12, 0.2, 0.35, 0.005);
    },

    // тяжёлое приземление — шлепок: шум + низкий тон
    splat: function (t, p, out) {
      noise(out, t, 0.18, 0.6, 'lowpass', 900, 200, 0.8);
      tone(out, 'sine', 140 * p, 50 * p, t, 0.22, 0.5, 0.004);
    },

    // столкновение — глухой толчок
    bump: function (t, p, out) {
      tone(out, 'triangle', 240 * p, 120 * p, t, 0.12, 0.45, 0.003);
      noise(out, t, 0.05, 0.15, 'bandpass', 800, 800, 1);
    },

    // толчок (push) — фильтрованный шум-свист
    whoosh: function (t, p, out) {
      noise(out, t, 0.3, 0.35, 'bandpass', 300 * p, 1600 * p, 0.8);
    },

    // тряска — тремоло-вибрато
    wobble: function (t, p, out) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      var lfo = ctx.createOscillator();
      var lfoGain = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(330 * p, t);
      lfo.type = 'sine';
      lfo.frequency.value = 9;
      lfoGain.gain.value = 16 * p;          // глубина вибрато, Гц
      lfo.connect(lfoGain);
      lfoGain.connect(o.frequency);
      envelope(g, t, 0.02, 0.25, 0.45);
      o.connect(g);
      g.connect(out);
      o.start(t); lfo.start(t);
      o.stop(t + 0.5); lfo.stop(t + 0.5);
    },

    // движение по меню — короткий блип
    blip: function (t, p, out) {
      tone(out, 'sine', 740 * p, 740 * p, t, 0.05, 0.25, 0.003);
    },

    // выбор — два поднимающихся
    select: function (t, p, out) {
      tone(out, 'sine', 660 * p, 660 * p, t, 0.07, 0.3, 0.003);
      tone(out, 'sine', 880 * p, 880 * p, t + 0.06, 0.09, 0.3, 0.003);
    },

    // назад — опускающийся
    back: function (t, p, out) {
      tone(out, 'triangle', 620 * p, 380 * p, t, 0.16, 0.3, 0.004);
    },

    // готов — две восходящие ноты
    ready: function (t, p, out) {
      tone(out, 'sine', 523 * p, 523 * p, t, 0.1, 0.3, 0.003);
      tone(out, 'sine', 784 * p, 784 * p, t + 0.09, 0.16, 0.3, 0.003);
    },

    // не готов — две нисходящие
    unready: function (t, p, out) {
      tone(out, 'sine', 784 * p, 784 * p, t, 0.1, 0.3, 0.003);
      tone(out, 'sine', 523 * p, 523 * p, t + 0.09, 0.16, 0.3, 0.003);
    },

    // отсчёт — сухой тик
    tick: function (t, p, out) {
      tone(out, 'sine', 1100 * p, 1100 * p, t, 0.025, 0.25, 0.002);
    },

    // все готовы — мажорный арпеджио + аккорд
    fanfare: function (t, p, out) {
      var notes = [523, 659, 784, 1047];
      for (var i = 0; i < notes.length; i++) {
        tone(out, 'triangle', notes[i] * p, notes[i] * p, t + i * 0.09, 0.2, 0.28, 0.004);
      }
      var c = t + notes.length * 0.09;
      tone(out, 'sine', 523 * p, 523 * p, c, 0.45, 0.16, 0.01);
      tone(out, 'sine', 659 * p, 659 * p, c, 0.45, 0.16, 0.01);
      tone(out, 'sine', 784 * p, 784 * p, c, 0.45, 0.16, 0.01);
    },

    // облачко эмоции — восходящий «буль»
    emote: function (t, p, out) {
      tone(out, 'sine', 600 * p, 1100 * p, t, 0.16, 0.3, 0.005);
      tone(out, 'sine', 1400 * p, 1400 * p, t + 0.04, 0.06, 0.1, 0.003);
    },

    // смена одежды — шуршание ткани
    cloth: function (t, p, out) {
      noise(out, t, 0.22, 0.25, 'bandpass', 1800 * p, 2600 * p, 1.5);
      noise(out, t + 0.08, 0.14, 0.15, 'highpass', 3000 * p, 3000 * p, 0.7);
    },

    // ---- новые звуки ----

    // поймал / очко — яркий «динь-динь»
    coin: function (t, p, out) {
      tone(out, 'square', 988 * p, 988 * p, t, 0.07, 0.12, 0.002);
      tone(out, 'sine', 988 * p, 988 * p, t, 0.07, 0.25, 0.002);
      tone(out, 'square', 1319 * p, 1319 * p, t + 0.07, 0.22, 0.12, 0.002);
      tone(out, 'sine', 1319 * p, 1319 * p, t + 0.07, 0.3, 0.25, 0.002);
    },

    // трещина печенья — два сухих «крак»
    crack: function (t, p, out) {
      noise(out, t, 0.04, 0.55, 'highpass', 2500 * p, 2500 * p, 0.7, 0.002);
      tone(out, 'triangle', 900 * p, 300 * p, t, 0.04, 0.3, 0.002);
      noise(out, t + 0.07, 0.07, 0.45, 'bandpass', 3200 * p, 1800 * p, 1.2, 0.002);
      noise(out, t + 0.13, 0.03, 0.3, 'highpass', 4000 * p, 4000 * p, 0.7, 0.002);
    },

    // шкворчание сковороды ~0.6 с
    sizzle: function (t, p, out) {
      noise(out, t, 0.6, 0.3, 'bandpass', 6000 * p, 4500 * p, 0.9, 0.04);
      noise(out, t, 0.55, 0.18, 'highpass', 8000 * p, 8000 * p, 0.7, 0.03);
      for (var i = 0; i < 10; i++) {                // потрескивание капель масла
        var tt = t + Math.random() * 0.5;
        noise(out, tt, 0.02, 0.2 + Math.random() * 0.2, 'highpass', 3000 + Math.random() * 3000, 0, 0.7, 0.001);
      }
    },

    // свисток
    whistle: function (t, p, out) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      var lfo = ctx.createOscillator();
      var lg = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(2300 * p, t);
      o.frequency.linearRampToValueAtTime(2700 * p, t + 0.08);
      lfo.frequency.value = 32;
      lg.gain.value = 70 * p;
      lfo.connect(lg); lg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.3, t + 0.02);
      g.gain.setValueAtTime(0.3, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      o.connect(g); g.connect(out);
      o.start(t); lfo.start(t); o.stop(t + 0.42); lfo.stop(t + 0.42);
      noise(out, t, 0.35, 0.1, 'bandpass', 2600 * p, 2600 * p, 3, 0.02);
    },

    // победа — восходящий арпеджио + аккорд
    win: function (t, p, out) {
      var n = [523, 659, 784, 1047, 1319];
      for (var i = 0; i < n.length; i++) {
        tone(out, 'triangle', n[i] * p, n[i] * p, t + i * 0.08, 0.22, 0.28, 0.004);
        tone(out, 'sine', n[i] * 2 * p, n[i] * 2 * p, t + i * 0.08, 0.15, 0.06, 0.004);
      }
      var c = t + n.length * 0.08;
      [523, 659, 784, 1047].forEach(function (f) { tone(out, 'triangle', f * p, f * p, c, 0.7, 0.14, 0.01); });
    },

    // поражение — «вау-вау» вниз
    lose: function (t, p, out) {
      var f = [392, 370, 349, 262];
      for (var i = 0; i < f.length; i++) {
        var d = i === 3 ? 0.5 : 0.17;
        var o = tone(out, 'triangle', f[i] * p, f[i] * 0.94 * p, t + i * 0.18, d, 0.32, 0.01);
        if (i === 3) {                                  // последняя нота «плывёт»
          var lfo = ctx.createOscillator(), lg = ctx.createGain();
          lfo.frequency.value = 7; lg.gain.value = 8 * p;
          lfo.connect(lg); lg.connect(o.frequency);
          lfo.start(t + i * 0.18); lfo.stop(t + i * 0.18 + 0.6);
        }
      }
    },

    // гол — всплеск + короткая фанфара
    goal: function (t, p, out) {
      noise(out, t, 0.4, 0.45, 'lowpass', 400, 4000, 0.8, 0.05);
      noise(out, t + 0.05, 0.3, 0.2, 'highpass', 5000, 5000, 0.7, 0.02);
      var n = [392, 523, 659, 784];
      for (var i = 0; i < n.length; i++) {
        tone(out, 'triangle', n[i] * p, n[i] * p, t + 0.12 + i * 0.07, i === 3 ? 0.5 : 0.14, 0.26, 0.004);
      }
      tone(out, 'sine', 523 * p, 523 * p, t + 0.4, 0.45, 0.15, 0.01);
    },

    // звонок тостера / дверцы
    ding: function (t, p, out) {
      tone(out, 'sine', 1568 * p, 1568 * p, t, 0.9, 0.3, 0.002);
      tone(out, 'sine', 1568 * 2.76 * p, 1568 * 2.76 * p, t, 0.3, 0.07, 0.002);
      tone(out, 'sine', 1568 * 5.4 * p, 1568 * 5.4 * p, t, 0.12, 0.03, 0.002);
    },

    // щелчок механизма
    clunk: function (t, p, out) {
      tone(out, 'triangle', 200 * p, 70 * p, t, 0.09, 0.5, 0.002);
      noise(out, t, 0.04, 0.35, 'bandpass', 700 * p, 500 * p, 1.2, 0.001);
      tone(out, 'square', 1800 * p, 1200 * p, t + 0.05, 0.02, 0.08, 0.001);
    },

    // втянул жидкость
    slurp: function (t, p, out) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      var lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(260 * p, t);
      o.frequency.exponentialRampToValueAtTime(900 * p, t + 0.35);
      lfo.frequency.value = 24; lg.gain.value = 60 * p;
      lfo.connect(lg); lg.connect(o.frequency);
      envelope(g, t, 0.03, 0.28, 0.38);
      o.connect(g); g.connect(out);
      o.start(t); lfo.start(t); o.stop(t + 0.42); lfo.stop(t + 0.42);
      noise(out, t, 0.35, 0.12, 'bandpass', 900 * p, 2200 * p, 2, 0.03);
    },

    // капля / булька
    plop: function (t, p, out) {
      tone(out, 'sine', 320 * p, 900 * p, t, 0.07, 0.4, 0.003);
      tone(out, 'sine', 900 * p, 500 * p, t + 0.07, 0.08, 0.2, 0.003);
    },

    // «Вперёд!» — старт
    go: function (t, p, out) {
      var n = [523, 784, 1047];
      for (var i = 0; i < n.length; i++) {
        tone(out, 'triangle', n[i] * p, n[i] * p, t + i * 0.07, i === 2 ? 0.45 : 0.14, 0.32, 0.004);
        tone(out, 'square', n[i] * p, n[i] * p, t + i * 0.07, i === 2 ? 0.3 : 0.1, 0.05, 0.004);
      }
      noise(out, t, 0.25, 0.25, 'bandpass', 500 * p, 4000 * p, 0.8, 0.02);
    },

    // схватили мышкой — мягкий «чпок»
    grab: function (t, p, out) {
      tone(out, 'sine', 300 * p, 520 * p, t, 0.06, 0.35, 0.003);
      noise(out, t, 0.04, 0.15, 'lowpass', 1500, 600, 0.8, 0.002);
    },

    // бросок — свист взмаха
    throw: function (t, p, out) {
      noise(out, t, 0.24, 0.4, 'bandpass', 400 * p, 2600 * p, 1.1, 0.03);
      tone(out, 'sine', 420 * p, 180 * p, t, 0.2, 0.2, 0.01);
    }
  };

  // ---------- публичное API ----------

  function play(name, opts) {
    if (!ctx || ctx.state !== 'running') return;     // до unlock — тишина
    if (!SOUNDS.hasOwnProperty(name)) return;
    if (_muted || SILENT || _volume <= 0) return;

    var now = ctx.currentTime;
    var arr = recent[name] || (recent[name] = []);
    while (arr.length && arr[0] < now - WINDOW) arr.shift();
    if (arr.length >= MAX_SAME) return;              // ограничение одинаковых
    arr.push(now);

    opts = opts || {};
    var vol = opts.vol == null ? 1 : opts.vol;
    var pitch = (opts.pitch == null ? 1 : opts.pitch) * (1 + (Math.random() * 2 - 1) * (opts.jitter == null ? 0.04 : opts.jitter));

    var bus = ctx.createGain();
    bus.gain.value = vol;
    bus.connect(sfxBus);
    SOUNDS[name](now + 0.01, pitch, bus);
  }

  function unlock() {
    if (SILENT) return;
    if (!ensureContext()) return;
    if (ctx.state !== 'running') {
      var p = ctx.resume();
      if (p && p.catch) p.catch(function () {});
      // iOS: контекст «просыпается» окончательно, только если внутри жеста что-то прозвучало — тихий сэмпл
      try {
        var s = ctx.createBufferSource();
        s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        s.connect(ctx.destination);
        s.start(0);
      } catch (e) {}
    }
    if (_musicOn) startMusic();
  }

  // Создание AudioContext — самое дорогое место звука: на телефонах и в слабых браузерах оно
  // блокирует страницу на десятки–сотни миллисекунд. Раньше это происходило на ПЕРВОМ касании
  // джойстика/кнопки, и пульт «подвисал» как раз в момент нажатия. Теперь контекст создаётся
  // заранее, в спокойный момент после загрузки (спящим — браузер это разрешает), а unlock()
  // на жесте только будит его (resume — доли миллисекунды). Сами звуки синтезируются на лету
  // узлами Web Audio и стоят ~0.1–2 мс, их прогревать не нужно.
  function prewarm() {
    if (ctx) return;
    var go = function () { try { ensureContext(); } catch (e) {} };
    if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 2500 });
    else setTimeout(go, 800);
  }
  if (document.readyState === 'complete') setTimeout(prewarm, 300);
  else window.addEventListener('load', function () { setTimeout(prewarm, 300); });

  // ---------- музыка ----------
  // Данные-ориентированные треки: шаг = 1/16, такт = 16 шагов.
  // Ноты мелодии: [шаг, полутоны от C4, длина в шагах].
  var ROOT = 261.63;                                   // C4
  function fq(semi) { return ROOT * Math.pow(2, semi / 12); }

  // аккорды: r — корень баса (полутоны от C2), t — трезвучие (полутоны от C4)
  var CH = {
    C:  { r: 0, t: [0, 4, 7] },
    Am: { r: 9, t: [0, 4, 9] },
    F:  { r: 5, t: [0, 5, 9] },
    G:  { r: 7, t: [2, 7, 11] },
    Em: { r: 4, t: [-1, 4, 7] },
    Dm: { r: 2, t: [2, 5, 9] },
    E:  { r: 4, t: [-1, 4, 8] }
  };

  // --- хук меню: «E G E D C ...» ---
  var M_C  = [[0,16,2],[3,19,1],[4,16,2],[6,14,2],[8,12,4],[14,14,2]];
  var M_Am = [[0,16,2],[3,16,1],[4,14,2],[6,12,2],[8,9,4],[12,12,2],[14,14,2]];
  var M_F  = [[0,17,2],[3,17,1],[4,16,2],[6,14,2],[8,12,4],[12,9,2],[14,12,2]];
  var M_G  = [[0,14,2],[3,14,1],[4,11,2],[6,7,2],[8,11,2],[10,14,2],[12,19,4]];
  var M_G2 = [[0,14,2],[2,11,2],[4,7,2],[6,11,2],[8,12,8]];
  var M_FILL = [[0,19,2],[4,17,2],[8,12,1],[9,14,1],[10,16,1],[11,17,1],[12,19,1],[13,21,1],[14,23,1],[15,24,1]];

  function menuTrack() {
    var A = [
      { ch: 'C',  mel: M_C,  d: 'full' }, { ch: 'Am', mel: M_Am, d: 'full' },
      { ch: 'F',  mel: M_F,  d: 'full' }, { ch: 'G',  mel: M_G,  d: 'full' }
    ];
    var bars = [];
    bars = bars.concat(A);
    bars = bars.concat([
      { ch: 'C',  mel: M_C,  d: 'full', dbl: true }, { ch: 'Am', mel: M_Am, d: 'full', dbl: true },
      { ch: 'F',  mel: M_F,  d: 'full', dbl: true }, { ch: 'G',  mel: M_G2, d: 'full', dbl: true }
    ]);
    // брейк: стеклянные арпеджио, без кика
    bars = bars.concat([
      { ch: 'F',  arp: true, d: 'brk', sparse: true }, { ch: 'G',  arp: true, d: 'brk', sparse: true },
      { ch: 'Em', arp: true, d: 'brk', sparse: true }, { ch: 'Am', arp: true, d: 'roll', sparse: true }
    ]);
    // финал: хук возвращается с октавным удвоением, в конце подъём-филл
    bars = bars.concat([
      { ch: 'F', mel: M_F, d: 'full', dbl: true }, { ch: 'G', mel: M_G, d: 'full', dbl: true },
      { ch: 'C', mel: M_C, d: 'full', dbl: true }, { ch: 'G', mel: M_FILL, d: 'fill', dbl: true }
    ]);
    return { bpm: 122, swing: 0.1, bars: bars, kick: [0, 8, 10], clap: [4, 12], hat: [2, 6, 10, 14], bassLvl: 1 };
  }

  // --- «game»: бодрее, 8 тактов ---
  var G_C  = [[0,19,1],[2,19,1],[4,16,2],[7,19,1],[8,21,2],[10,19,2],[12,16,4]];
  var G_Am = [[0,21,1],[2,21,1],[4,19,2],[7,16,1],[8,19,2],[10,16,2],[12,12,4]];
  var G_F  = [[0,21,1],[2,21,1],[4,17,2],[7,21,1],[8,24,2],[10,21,2],[12,17,4]];
  var G_G  = [[0,19,1],[2,14,1],[4,19,2],[7,23,1],[8,26,2],[10,23,2],[12,19,4]];
  var G_FILL = [[0,19,2],[4,23,2],[8,12,1],[9,14,1],[10,16,1],[11,19,1],[12,21,1],[13,23,1],[14,24,1],[15,26,1]];

  function gameTrack() {
    return {
      bpm: 138, swing: 0, kick: [0, 4, 8, 12], clap: [4, 12], hat: [2, 6, 10, 14], bassLvl: 1,
      bars: [
        { ch: 'C',  mel: G_C,  d: 'full' }, { ch: 'Am', mel: G_Am, d: 'full' },
        { ch: 'F',  mel: G_F,  d: 'full' }, { ch: 'G',  mel: G_G,  d: 'full' },
        { ch: 'C',  mel: G_C,  d: 'full', dbl: true }, { ch: 'Am', mel: G_Am, d: 'full', dbl: true },
        { ch: 'F',  mel: G_F,  d: 'full', dbl: true }, { ch: 'G',  mel: G_FILL, d: 'fill', dbl: true }
      ]
    };
  }

  // --- «final»: торжественная, 4 такта ---
  function finalTrack() {
    return {
      bpm: 104, swing: 0, kick: [0, 8], clap: [12], hat: [4, 12], bassLvl: 0.9,
      bars: [
        { ch: 'C', mel: [[0,7,2],[3,7,1],[4,12,4],[8,16,4],[12,19,4]], d: 'full', dbl: true },
        { ch: 'F', mel: [[0,17,3],[4,16,2],[6,14,2],[8,12,8]], d: 'full', dbl: true },
        { ch: 'G', mel: [[0,14,2],[2,16,2],[4,17,2],[6,19,2],[8,23,6]], d: 'full', dbl: true },
        { ch: 'C', mel: [[0,24,12]], d: 'fill', dbl: true }
      ]
    };
  }

  // --- «ny»: новогоднее меню. Jingle Bells (Дж. Пирпонт, 1857) — давно общественное достояние ---
  function nyTrack() {
    var E = [[0,16,3],[4,16,3],[8,16,6]], B3 = [[0,16,3],[4,19,3],[8,12,5],[14,14,2]], B4 = [[0,16,12]],
      B5 = [[0,17,3],[4,17,3],[8,17,5],[14,17,2]], B6 = [[0,17,3],[4,16,3],[8,16,3],[12,16,2],[14,16,2]],
      B7 = [[0,16,3],[4,14,3],[8,14,3],[12,16,3]], B8 = [[0,14,7],[8,19,7]], B15 = [[0,19,3],[4,19,3],[8,17,3],[12,14,3]], B16 = [[0,12,12]];
    function line(end1, end2, dbl) {
      return [['C', E], ['C', E], ['C', B3], ['C', B4], ['F', B5], ['C', B6], end1, end2].map(function (b) { return { ch: b[0], mel: b[1], d: 'full', dbl: dbl }; });
    }
    var verse = [['C', [[0,7,3],[4,16,3],[8,14,3],[12,12,3]]], ['C', [[0,7,10]]], ['C', [[0,7,3],[4,16,3],[8,14,3],[12,12,3]]], ['F', [[0,9,10]]],
      ['F', [[0,9,3],[4,17,3],[8,16,3],[12,14,3]]], ['G', [[0,11,10]]], ['G', [[0,19,3],[4,19,3],[8,17,3],[12,14,3]]], ['C', [[0,16,10]]]]
      .map(function (b, i) { return { ch: b[0], mel: b[1], d: i === 7 ? 'roll' : 'brk', sparse: true }; });
    return { bpm: 166, swing: 0, kick: [0, 8], clap: [4, 12], hat: [0, 4, 8, 12], bassLvl: 0.9,
      bars: line(['G', B7], ['G', B8], false).concat(line(['G', B15], ['C', B16], true), verse) };
  }

  // короткая запись тактов: [аккорд, мелодия]; вторая половина звучит с колокольчиками, последний такт — сбивка
  function tune(o, list) {
    var n = list.length;
    o.bars = list.map(function (b, i) { return { ch: b[0], mel: b[1], d: i === n - 1 ? 'fill' : (o.beat || 'full'), dbl: i >= n / 2, sparse: !!o.sparse }; });
    return o;
  }

  // --- «hop»: 2D-игры через одну, вприпрыжку ---
  function hopTrack() {
    var F = [[0,21,1],[3,17,1],[6,21,2],[8,24,2],[12,21,3]], C = [[0,19,1],[3,16,1],[6,19,2],[8,24,2],[12,19,3]],
      G = [[0,19,1],[3,14,1],[6,17,2],[8,23,2],[12,19,3]], C2 = [[0,16,1],[3,12,1],[6,16,2],[8,19,6]], Am = [[0,21,1],[3,16,1],[6,21,2],[8,24,2],[12,16,3]];
    return tune({ bpm: 128, swing: 0.16, kick: [0, 8, 10], clap: [4, 12], hat: [2, 6, 10, 14], bassLvl: 1 },
      [['F', F], ['C', C], ['G', G], ['C', C2], ['F', F], ['Am', Am], ['G', G], ['C', [[0,24,2],[4,19,2],[8,16,1],[10,19,1],[12,24,3]]]]);
  }

  // --- «arena»: 3D-игры, напористо, в миноре ---
  function arenaTrack() {
    var Am = [[0,21,2],[3,21,1],[6,24,2],[8,21,2],[11,19,1],[12,16,3]], F = [[0,21,2],[3,21,1],[6,24,2],[8,26,2],[11,24,1],[12,21,3]],
      C = [[0,19,2],[3,19,1],[6,24,2],[8,23,2],[11,24,1],[12,19,3]], G = [[0,19,2],[3,19,1],[6,23,2],[8,26,2],[11,23,1],[12,19,3]];
    return tune({ bpm: 134, swing: 0, kick: [0, 4, 8, 12, 14], clap: [4, 12], hat: [2, 6, 10, 14], bassLvl: 1.1 },
      [['Am', Am], ['F', F], ['C', C], ['G', G], ['Am', Am], ['F', F], ['C', C], ['G', G_FILL]]);
  }

  // --- «march»: командные игры ---
  function marchTrack() {
    var C = [[0,12,2],[3,12,1],[4,16,2],[6,19,2],[8,24,4],[12,19,3]], C2 = [[0,24,2],[3,23,1],[4,21,2],[6,19,2],[8,16,6]],
      F = [[0,17,2],[3,17,1],[4,21,2],[6,24,2],[8,21,4],[12,17,3]], G = [[0,14,2],[3,16,1],[4,17,2],[6,19,2],[8,23,6]],
      Am = [[0,21,2],[3,19,1],[4,16,2],[6,12,2],[8,9,4],[12,12,3]], G2 = [[0,14,2],[4,19,2],[8,23,2],[12,26,3]];
    return tune({ bpm: 120, swing: 0, kick: [0, 8], clap: [4, 7, 12], hat: [2, 6, 10, 14], bassLvl: 1.05 },
      [['C', C], ['C', C2], ['F', F], ['G', G], ['C', C], ['Am', Am], ['G', G2], ['C', [[0,24,8]]]]);
  }

  // --- «dark»: игры в темноте, на цыпочках ---
  function darkTrack() {
    var A = [[0,9,1],[2,12,1],[4,16,2],[8,15,1],[10,16,1],[12,12,2]], A2 = [[0,9,1],[2,12,1],[4,16,2],[8,17,2],[12,16,3]],
      D = [[0,14,1],[2,17,1],[4,21,2],[8,20,1],[10,21,1],[12,17,2]], E = [[0,16,1],[2,20,1],[4,23,2],[8,20,2],[12,16,3]];
    return tune({ bpm: 108, swing: 0.12, kick: [0], clap: [], hat: [4, 12], bassLvl: 0.9, beat: 'brk', sparse: true },
      [['Am', A], ['Am', A2], ['Dm', D], ['E', E], ['Am', A], ['Dm', D], ['E', E], ['Am', [[0,21,2],[4,16,2],[8,9,6]]]]);
  }

  var TRACKS = { hop: hopTrack(), arena: arenaTrack(), march: marchTrack(), dark: darkTrack(), menu: menuTrack(), game: gameTrack(), final: finalTrack(), ny: nyTrack() };

  // ---- голоса ----
  function mKick(dest, t, v) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(155, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    envelope(g, t, 0.003, 0.75 * v, 0.28);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + 0.33);
    noise(dest, t, 0.015, 0.12 * v, 'lowpass', 3000, 3000, 0.7, 0.001);
  }
  function mClap(dest, t, v) {                         // «хлопок» ладоней
    noise(dest, t, 0.018, 0.28 * v, 'bandpass', 1500, 1500, 1.1, 0.001);
    noise(dest, t + 0.013, 0.018, 0.28 * v, 'bandpass', 1500, 1500, 1.1, 0.001);
    noise(dest, t + 0.026, 0.14, 0.26 * v, 'bandpass', 1400, 1300, 1.0, 0.002);
  }
  function mSnare(dest, t, v) {
    noise(dest, t, 0.11, 0.2 * v, 'highpass', 1800, 1800, 0.7, 0.001);
    tone(dest, 'sine', 210, 130, t, 0.09, 0.18 * v, 0.002);
  }
  function mHat(dest, t, v) { noise(dest, t, 0.035, 0.07 * v, 'highpass', 7500, 7500, 0.7, 0.001); }
  function mShaker(dest, t, v) { noise(dest, t, 0.05, 0.05 * v, 'bandpass', 6000, 6000, 0.8, 0.012); }

  function mBass(dest, t, semi, dur, v) {              // упругий синт-бас
    var f = fq(semi - 24);
    var o = ctx.createOscillator(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f, t);
    flt.type = 'lowpass';
    flt.Q.value = 5;
    flt.frequency.setValueAtTime(1100, t);
    flt.frequency.exponentialRampToValueAtTime(260, t + Math.min(dur, 0.16));
    envelope(g, t, 0.004, 0.2 * v, dur);
    o.connect(flt); flt.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
    tone(dest, 'sine', f, f, t, dur, 0.28 * v, 0.004);   // саб
  }
  function mMallet(dest, t, semi, dur, v) {            // маримба
    var f = fq(semi);
    tone(dest, 'sine', f, f, t, dur, 0.24 * v, 0.003);
    tone(dest, 'triangle', f, f, t, dur * 0.6, 0.08 * v, 0.003);
    tone(dest, 'sine', f * 4, f * 4, t, 0.09, 0.07 * v, 0.002);
  }
  function mGlass(dest, t, semi, dur, v) {             // стеклянная банка / колокольчик
    var f = fq(semi);
    tone(dest, 'sine', f, f, t, dur, 0.15 * v, 0.002);
    tone(dest, 'sine', f * 2.76, f * 2.76, t, dur * 0.4, 0.04 * v, 0.002);
  }
  function mChord(dest, t, tri, v) {                   // мягкие щипки-подклад
    for (var i = 0; i < tri.length; i++) {
      var f = fq(tri[i]);
      tone(dest, 'triangle', f, f, t, 0.16, 0.05 * v, 0.003);
    }
  }

  function playStep(tr, step, t, stepDur, dest) {
    var nBars = tr.bars.length;
    var bi = Math.floor(step / 16) % nBars;
    var s = step % 16;
    var b = tr.bars[bi];
    var ch = CH[b.ch];
    var tt = t + ((s & 1) ? tr.swing * stepDur : 0);
    var i;

    // ударные
    var d = b.d;
    var hasKick = d === 'full' || d === 'fill';
    if (hasKick && tr.kick.indexOf(s) >= 0) mKick(dest, tt, 1);
    if (d === 'full' && tr.clap.indexOf(s) >= 0) mClap(dest, tt, 1);
    if (d === 'fill') {
      if (s === 4) mClap(dest, tt, 1);
      if (s >= 12) mSnare(dest, tt, 0.6 + (s - 12) * 0.15);
      else if (s === 8 || s === 10) mSnare(dest, tt, 0.5);
    }
    if (d === 'roll' && s >= 12) mSnare(dest, tt, 0.4 + (s - 12) * 0.2);
    if ((d === 'brk' || d === 'roll') && (s === 4 || s === 12) && !(d === 'roll' && s >= 12)) mHat(dest, tt, 1.5);
    if (d === 'full' || d === 'fill') {
      if (tr.hat.indexOf(s) >= 0) mHat(dest, tt, 1);
    }
    mShaker(dest, tt, (s % 4 === 0) ? 1 : (s % 2 === 0 ? 0.7 : 0.45));

    // бас
    var bv = tr.bassLvl || 1;
    if (b.sparse) {
      if (s === 0) mBass(dest, tt, ch.r, 0.4, 0.8 * bv);
      else if (s === 10) mBass(dest, tt, ch.r + 12, 0.15, 0.6 * bv);
    } else {
      var BP = { 0: [0, 0.2], 3: [0, 0.12], 6: [7, 0.2], 8: [0, 0.2], 10: [12, 0.12], 12: [7, 0.2], 14: [7, 0.12] };
      var e = BP[s];
      if (e) mBass(dest, tt, ch.r + e[0], e[1], bv);
    }

    // аккорды (на «и»)
    if (!b.arp && (s === 2 || s === 6 || s === 10 || s === 14)) mChord(dest, tt, ch.t, s === 6 ? 1.3 : 1);

    // мелодия
    if (b.mel) {
      for (i = 0; i < b.mel.length; i++) {
        var n = b.mel[i];
        if (n[0] === s) {
          var dur = Math.max(0.12, n[2] * stepDur * 1.6);
          mMallet(dest, tt, n[1], dur, 1);
          if (b.dbl) mGlass(dest, tt, n[1] + 12, dur * 1.2, 0.8);
        }
      }
    }
    // стеклянные арпеджио (брейк): 16-е по аккорду, октавой выше
    if (b.arp && (s % 2 === 0)) {
      var seq = [0, 1, 2, 1, 0, 2, 1, 2];
      var tone3 = ch.t[seq[(s / 2) % 8]] + 12;
      mGlass(dest, tt, tone3 + ((s === 0 || s === 8) ? 12 : 0), 0.5, s % 4 === 0 ? 1.1 : 0.8);
    }
  }

  // ---- планировщик (lookahead) с кроссфейдом ----
  var players = [];                                    // активные: {name, tr, bus, step, nextT, dead}
  var musicTimer = null;
  var curName = null;
  var _track = 'menu';
  var XFADE = 0.5;

  var rushK = 1;                                       // последние секунды раунда — быстрее
  function stepDurOf(tr) { return 60 / (tr.bpm * rushK) / 4; }

  function schedulePlayer(p) {
    var now = ctx.currentTime;
    var sd = stepDurOf(p.tr);
    var total = p.tr.bars.length * 16;
    // фон/троттлинг: если сильно отстали — прокручиваем шаги молча, сохраняя сетку
    while (p.nextT < now - 0.15) { p.nextT += sd; p.step = (p.step + 1) % total; }
    var horizon = now + 0.15;
    while (p.nextT < horizon) {
      playStep(p.tr, p.step, p.nextT, sd, p.bus);
      p.nextT += sd;
      p.step = (p.step + 1) % total;
    }
  }

  function tick() {
    if (!ctx) return;
    var now = ctx.currentTime;
    for (var i = players.length - 1; i >= 0; i--) {
      var p = players[i];
      if (p.dead && now > p.dead) {
        try { p.bus.disconnect(); } catch (e) {}
        players.splice(i, 1);
        continue;
      }
      schedulePlayer(p);
    }
    if (!players.length && musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  function fadeOutPlayer(p) {
    if (p.dead) return;
    var now = ctx.currentTime;
    p.bus.gain.cancelScheduledValues(now);
    p.bus.gain.setValueAtTime(p.bus.gain.value, now);
    p.bus.gain.linearRampToValueAtTime(0, now + XFADE);
    p.dead = now + XFADE + 0.1;
  }

  function startMusic() {
    if (!ctx || ctx.state !== 'running') return;
    var name = TRACKS.hasOwnProperty(_track) ? _track : 'menu';
    var now = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setTargetAtTime(MUSIC_LEVEL, now, 0.05);
    if (curName === name) {
      for (var k = 0; k < players.length; k++) if (!players[k].dead && players[k].name === name) return;
    }
    for (var i = 0; i < players.length; i++) fadeOutPlayer(players[i]);
    var bus = ctx.createGain();
    bus.gain.setValueAtTime(0, now);
    bus.gain.linearRampToValueAtTime(1, now + XFADE);
    bus.connect(musicBus);
    players.push({ name: name, tr: TRACKS[name], bus: bus, step: 0, nextT: now + 0.06, dead: 0 });
    curName = name;
    if (!musicTimer) musicTimer = setInterval(tick, 25);
    tick();
  }

  function stopMusic() {
    if (!ctx) return;
    for (var i = 0; i < players.length; i++) fadeOutPlayer(players[i]);
    curName = null;
  }

  function music(on, track) {
    _musicOn = !!on;
    if (_musicOn) _track = (track != null && TRACKS.hasOwnProperty(track)) ? String(track) : 'menu';
    if (!ctx || ctx.state !== 'running') return;       // до unlock запомним и включим позже
    if (_musicOn) startMusic(); else stopMusic();
  }

  window.SFX = {
    unlock: unlock,
    play: play,
    music: music,
    tracks: Object.keys(TRACKS),
    names: Object.keys(SOUNDS),
    onstate: null,                                       // (state) => — звук ожил или уснул
    rush: function (on) { rushK = on ? 1.2 : 1; },       // поторопить музыку
    get state() { return ctx ? ctx.state : 'none'; },    // для отладки: none / suspended / running
    get volume() { return _volume; },
    set volume(v) {
      v = Number(v);
      if (!isFinite(v)) v = 0.7;
      _volume = Math.max(0, Math.min(1, v));
      applyMaster();
    },
    get muted() { return _muted; },
    set muted(m) {
      _muted = !!m;
      applyMaster();
    }
  };
})();
