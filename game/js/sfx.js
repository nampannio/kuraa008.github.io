/*
 * SFX — синтезированные звуки «желейного» мира (только WebAudio, без файлов).
 *
 *   SFX.unlock()                    — вызвать на первом жесте пользователя (click/touch)
 *   SFX.play(name, { vol, pitch })  — pitch 1 = как есть; вокруг него случайный разброс ±4%
 *   SFX.volume  (0..1, по умолч. 0.7)
 *   SFX.muted   (bool)
 *   SFX.music(on)                   — тихая кухонная мелодия по кругу (маримба), вкл/выкл плавно
 *
 * До unlock() play() молча ничего не делает и не падает.
 */
(function () {
  'use strict';

  var ctx = null;          // единственный AudioContext, создаётся лениво в unlock()
  var master = null;       // мастер-громкость (volume / muted)
  var sfxBus = null;       // шина эффектов
  var musicBus = null;     // шина музыки (уровень ~0.15)
  var noiseBuf = null;     // общий буфер белого шума

  var _volume = 0.7;
  var _muted = false;
  var _musicOn = false;

  var MUSIC_LEVEL = 0.15;
  var MAX_SAME = 4;        // не больше N одинаковых звуков...
  var WINDOW = 0.1;        // ...за это время (сек)
  var recent = {};         // name -> [времена старта]

  // ---------- базовые узлы ----------

  function effVol() { return _muted ? 0 : _volume; }

  function applyMaster() {
    if (!ctx) return;
    master.gain.setTargetAtTime(effVol(), ctx.currentTime, 0.03);
  }

  function ensureContext() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }

    master = ctx.createGain();
    master.gain.value = effVol();
    master.connect(ctx.destination);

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
  function noise(dest, t, dur, peak, filterType, f0, f1, q) {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    var flt = ctx.createBiquadFilter();
    flt.type = filterType || 'lowpass';
    flt.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    flt.Q.value = q || 0.7;
    var g = ctx.createGain();
    envelope(g, t, 0.01, peak, dur);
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
    }
  };

  // ---------- публичное API ----------

  function play(name, opts) {
    if (!ctx || ctx.state !== 'running') return;     // до unlock — тишина
    if (!SOUNDS.hasOwnProperty(name)) return;
    if (_muted || _volume <= 0) return;

    var now = ctx.currentTime;
    var arr = recent[name] || (recent[name] = []);
    while (arr.length && arr[0] < now - WINDOW) arr.shift();
    if (arr.length >= MAX_SAME) return;              // ограничение одинаковых
    arr.push(now);

    opts = opts || {};
    var vol = opts.vol == null ? 1 : opts.vol;
    var pitch = (opts.pitch == null ? 1 : opts.pitch) * (1 + (Math.random() * 2 - 1) * 0.04);

    var bus = ctx.createGain();
    bus.gain.value = vol;
    bus.connect(sfxBus);
    SOUNDS[name](now + 0.01, pitch, bus);
  }

  function unlock() {
    if (!ensureContext()) return;
    if (ctx.state !== 'running') {
      var p = ctx.resume();
      if (p && p.catch) p.catch(function () {});
    }
    if (_musicOn) startMusic();
  }

  // ---------- музыка ----------
  // Пентатоника до мажор: C D E G A (+ октава). Индексы 0..9 — две октавы.
  var SCALE = [0, 2, 4, 7, 9];
  var ROOT = 261.63;                                  // C4
  function degFreq(idx, octaveShift) {
    var oct = Math.floor(idx / 5) + (octaveShift || 0);
    return ROOT * Math.pow(2, oct) * Math.pow(2, SCALE[idx % 5] / 12);
  }

  // 32 восьмых = 2 такта по 4/4 ... шаг = восьмая
  var MELODY = [
    4, null, 5, null,  6, 5, 4, null,   2, null, 3, null,  4, null, 2, null,
    4, null, 5, null,  7, 6, 5, null,   4, 3, 2, null,     1, null, 0, null
  ];
  var BASS = [0, 0, 4, 3, 0, 0, 2, 3];                 // по одной ноте на четверть, цикл из 8
  var BPM = 100;
  var STEP = 60 / BPM / 2;                             // длительность восьмой
  var LOOP = 32;

  var musicTimer = null, musicStopTimer = null;
  var musicNextT = 0, musicStep = 0;

  function pluck(t, freq, dur, peak, dest) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    envelope(g, t, 0.004, peak, dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    // лёгкий «деревянный» обертон — маримба
    var h = ctx.createOscillator();
    var hg = ctx.createGain();
    h.type = 'sine';
    h.frequency.setValueAtTime(freq * 4, t);
    envelope(hg, t, 0.002, peak * 0.25, dur * 0.35);
    h.connect(hg);
    hg.connect(dest);
    h.start(t);
    h.stop(t + dur * 0.4 + 0.05);
  }

  function musicStepAt(step, t) {
    var m = MELODY[step % LOOP];
    if (m != null) pluck(t, degFreq(m, 0), 0.7, 0.22, musicBus);
    if (step % 4 === 0) {
      var b = BASS[(step / 4) % BASS.length];
      pluck(t, degFreq(b, -1), 0.9, 0.16, musicBus);
    }
  }

  function scheduleMusic() {
    if (!ctx) return;
    var horizon = ctx.currentTime + 0.12;                // lookahead
    while (musicNextT < horizon) {
      musicStepAt(musicStep, musicNextT);
      musicNextT += STEP;
      musicStep = (musicStep + 1) % LOOP;
    }
  }

  function startMusic() {
    if (!ctx || ctx.state !== 'running') return;
    clearTimeout(musicStopTimer);
    musicStopTimer = null;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(MUSIC_LEVEL, ctx.currentTime, 0.25);
    if (!musicTimer) {
      musicNextT = ctx.currentTime + 0.05;
      musicStep = 0;
      musicTimer = setInterval(scheduleMusic, 25);
      scheduleMusic();
    }
  }

  function stopMusic() {
    if (!ctx) return;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    clearTimeout(musicStopTimer);
    musicStopTimer = setTimeout(function () {
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
      musicStopTimer = null;
    }, 900);
  }

  function music(on) {
    _musicOn = !!on;
    if (!ctx || ctx.state !== 'running') return;     // до unlock запомним и включим позже
    if (_musicOn) startMusic(); else stopMusic();
  }

  window.SFX = {
    unlock: unlock,
    play: play,
    music: music,
    names: Object.keys(SOUNDS),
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
