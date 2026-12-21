/* ЖЕЛЕЙКИ — физика. window.PHYS. Без рендера. См. SPEC.md */
(function (root) {
  'use strict';

  var STEP = 1 / 120;
  var MAX_SPEED = 3200;
  var ITER = 4;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function moveToward(v, t, d) { return v < t ? Math.min(v + d, t) : Math.max(v - d, t); }

  /* ------------------------------------------------------------------ World */
  function World(opts) {
    opts = opts || {};
    this.width = opts.width != null ? opts.width : 1600;
    this.height = opts.height != null ? opts.height : 900;
    this.gravity = opts.gravity != null ? opts.gravity : 2600;
    this.topDown = !!opts.topDown;
    this.walls = opts.walls !== false;
    this.solids = [];
    this.bodies = [];
    this.time = 0;
    this._acc = 0;
    this._ls = { land: [], hit: [], bounce: [] };
    this._edge = [];
    if (this.walls) {
      var W = this.width, H = this.height, T = 400;
      this._edge.push(
        { x: -T, y: H, w: W + 2 * T, h: T, kind: 'solid', bounce: 0, tag: 'floor', edge: true },
        { x: -T, y: -T * 4, w: T, h: H + T * 4 + T, kind: 'solid', bounce: 0, tag: 'wall', edge: true },
        { x: W, y: -T * 4, w: T, h: H + T * 4 + T, kind: 'solid', bounce: 0, tag: 'wall', edge: true }
      );
      if (this.topDown) this._edge.push({ x: -T, y: -T, w: W + 2 * T, h: T, kind: 'solid', bounce: 0, tag: 'ceil', edge: true });
    }
  }

  World.prototype.addSolid = function (o) {
    var s = {
      x: o.x, y: o.y, w: o.w, h: o.h,
      kind: o.kind || 'solid',
      bounce: o.bounce != null ? o.bounce : 1400,
      tag: o.tag
    };
    this.solids.push(s);
    return s;
  };
  World.prototype.removeSolid = function (s) {
    var i = this.solids.indexOf(s);
    if (i >= 0) this.solids.splice(i, 1);
  };
  World.prototype.addBody = function (o) {
    o = o || {};
    var b = {
      x: o.x || 0, y: o.y || 0, vx: o.vx || 0, vy: o.vy || 0,
      r: o.r != null ? o.r : 34,
      mass: o.mass != null ? o.mass : 1,
      restitution: o.restitution != null ? o.restitution : 0.2,
      tag: o.tag,
      grounded: false, ground: null, groundBody: null,
      gravityScale: 1,
      drag: o.drag != null ? o.drag : 3,
      controlled: false,
      pushing: false, pushDirX: 1, pushDirY: 0, pushForce: 0, pushHit: null,
      dropSolid: null, dropTimer: 0,
      _landCd: 0
    };
    this.bodies.push(b);
    return b;
  };
  World.prototype.removeBody = function (b) {
    var i = this.bodies.indexOf(b);
    if (i >= 0) this.bodies.splice(i, 1);
  };
  World.prototype.on = function (name, fn) {
    var l = this._ls[name];
    if (!l) throw new Error('PHYS: unknown event ' + name);
    l.push(fn);
    return function () { var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); };
  };
  World.prototype.off = function (name, fn) {
    var l = this._ls[name]; if (!l) return;
    var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1);
  };
  World.prototype._emit = function (name, a, b, c, d, e) {
    var l = this._ls[name];
    for (var i = 0; i < l.length; i++) l[i](a, b, c, d, e);
  };

  World.prototype.step = function (dt) {
    if (!(dt > 0)) return;
    this._acc += Math.min(dt, 0.05);
    while (this._acc >= STEP) {
      this._acc -= STEP;
      this._sub(STEP);
    }
  };

  // доля текущего подшага 0..1 — для отрисовки между подшагами без рывков
  World.prototype.alpha = function () { return Math.max(0, Math.min(1, this._acc / STEP)); };
  // сглаженная позиция тела для рисования: {x, y}
  World.prototype.lerp = function (b) {
    if (b.px == null) return { x: b.x, y: b.y };
    var dx = b.x - b.px, dy = b.y - b.py;
    if (dx * dx + dy * dy > 200 * 200) return { x: b.x, y: b.y };   // телепорт — без размазывания
    var a = this.alpha();
    return { x: b.px + dx * a, y: b.py + dy * a };
  };

  World.prototype._sub = function (h) {
    var i, b, bodies = this.bodies;
    this.time += h;
    for (i = 0; i < bodies.length; i++) {
      b = bodies[i];
      b.px = b.x; b.py = b.y;   // для плавной отрисовки между подшагами
      b.grounded = false; b.ground = null; b.groundBody = null;
      if (b._landCd > 0) b._landCd -= h;
      if (b.dropTimer > 0) { b.dropTimer -= h; if (b.dropTimer <= 0) b.dropSolid = null; }
      if (this.topDown) {
        if (!b.controlled && b.drag) { var k = 1 / (1 + b.drag * h); b.vx *= k; b.vy *= k; }
      } else {
        b.vy += this.gravity * b.gravityScale * h;
      }
      var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
      b.x += b.vx * h;
      b.y += b.vy * h;
    }
    for (var it = 0; it < ITER; it++) {
      for (i = 0; i < bodies.length; i++) {
        b = bodies[i];
        var j;
        for (j = 0; j < this._edge.length; j++) this._solid(b, this._edge[j]);
        for (j = 0; j < this.solids.length; j++) this._solid(b, this.solids[j]);
      }
      for (i = 0; i < bodies.length; i++)
        for (var k2 = i + 1; k2 < bodies.length; k2++) this._pair(bodies[i], bodies[k2], it === 0);
    }
    // трение о землю для неуправляемых тел
    if (!this.topDown) {
      for (i = 0; i < bodies.length; i++) {
        b = bodies[i];
        if (b.grounded && !b.controlled && b.drag) b.vx *= 1 / (1 + b.drag * h);
      }
    }
  };

  World.prototype._solid = function (b, s) {
    var nx, ny, pen, oneway = s.kind === 'oneway';
    if (oneway) {
      if (b.dropSolid === s && b.dropTimer > 0) return;
      if (b.vy < 0 || b.y > s.y + 4) return;
      var cx0 = clamp(b.x, s.x, s.x + s.w);
      var dx0 = b.x - cx0, dy0 = b.y - s.y;
      var d20 = dx0 * dx0 + dy0 * dy0;
      if (d20 >= b.r * b.r) return;
      var d0 = Math.sqrt(d20);
      if (d0 < 1e-6) { nx = 0; ny = -1; pen = b.r; }
      else { nx = dx0 / d0; ny = dy0 / d0; pen = b.r - d0; }
      if (ny > -0.2) return;
    } else {
      var l = s.x, rr = s.x + s.w, t = s.y, bt = s.y + s.h;
      var cx = clamp(b.x, l, rr), cy = clamp(b.y, t, bt);
      var dx = b.x - cx, dy = b.y - cy;
      var d2 = dx * dx + dy * dy;
      if (d2 >= b.r * b.r) return;
      if (d2 > 1e-8) {
        var d = Math.sqrt(d2);
        nx = dx / d; ny = dy / d; pen = b.r - d;
      } else { // центр внутри
        var pl = b.x - l, pr = rr - b.x, pt = b.y - t, pb = bt - b.y;
        var m = Math.min(pl, pr, pt, pb);
        if (m === pt) { nx = 0; ny = -1; pen = pt + b.r; }
        else if (m === pb) { nx = 0; ny = 1; pen = pb + b.r; }
        else if (m === pl) { nx = -1; ny = 0; pen = pl + b.r; }
        else { nx = 1; ny = 0; pen = pr + b.r; }
      }
    }
    b.x += nx * pen;
    b.y += ny * pen;
    var vn = b.vx * nx + b.vy * ny;
    var preVy = b.vy;
    var support = ny < -0.55;
    if (s.kind === 'bouncy' && support && vn < 0) {
      b.vy = -s.bounce;
      b.grounded = false;
      this._emit('bounce', b, s);
      return;
    }
    if (vn < 0) {
      var e = (-vn > 400) ? b.restitution : 0;
      b.vx -= (1 + e) * vn * nx;
      b.vy -= (1 + e) * vn * ny;
    }
    if (support) {
      b.grounded = true; b.ground = s;
      if (preVy > 150 && b._landCd <= 0) {
        b._landCd = 0.15;
        this._emit('land', b, preVy, s);
      }
    }
  };

  World.prototype._pair = function (a, b, first) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var rs = a.r + b.r;
    var d2 = dx * dx + dy * dy;
    if (d2 >= rs * rs) return;
    var d = Math.sqrt(d2), nx, ny;
    if (d < 1e-6) { nx = 0; ny = 1; d = 0; } else { nx = dx / d; ny = dy / d; }
    var pen = rs - d;
    var ia = 1 / a.mass, ib = 1 / b.mass, isum = ia + ib;
    var slop = 0.3;
    var corr = Math.max(pen - slop, 0) * 0.85 / isum;
    a.x -= nx * corr * ia; a.y -= ny * corr * ia;
    b.x += nx * corr * ib; b.y += ny * corr * ib;

    // опора
    if (ny > 0.7) { a.grounded = true; a.groundBody = b; } // a сверху
    else if (ny < -0.7) { b.grounded = true; b.groundBody = a; }

    var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
    var vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;
    var approach = -vn;
    var e = approach > 120 ? Math.max(a.restitution, b.restitution) : 0;
    var j = -(1 + e) * vn / isum;
    a.vx -= j * nx * ia; a.vy -= j * ny * ia;
    b.vx += j * nx * ib; b.vy += j * ny * ib;
    // трение
    var tx = -ny, ty = nx;
    var vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
    var jt = clamp(-vt / isum, -0.3 * j, 0.3 * j);
    a.vx -= jt * tx * ia; a.vy -= jt * ty * ia;
    b.vx += jt * tx * ib; b.vy += jt * ty * ib;

    var impulse = j;
    // рывок: сильный импульс
    var big = false;
    if (a.pushing && !(a.pushHit && a.pushHit.indexOf(b) >= 0)) { this._shove(a, b); impulse = Math.max(impulse, b.mass * a.pushForce); big = true; }
    if (b.pushing && !(b.pushHit && b.pushHit.indexOf(a) >= 0)) { this._shove(b, a); impulse = Math.max(impulse, a.mass * b.pushForce); big = true; }
    if (big || approach > 80) {
      this._emit('hit', a, b, impulse, nx, ny);
      if (approach > 150 && !big) {
        if (ny > 0.7 && a._landCd <= 0) { a._landCd = 0.15; this._emit('land', a, approach, null); }
        else if (ny < -0.7 && b._landCd <= 0) { b._landCd = 0.15; this._emit('land', b, approach, null); }
      }
    }
  };

  // p — толкающий, v — жертва
  World.prototype._shove = function (p, v) {
    if (!p.pushHit) p.pushHit = [];
    p.pushHit.push(v);
    var f = p.pushForce * 1.25 * Math.min(2, p.mass / v.mass);
    v.vx = p.pushDirX * f * 0.9 + v.vx * 0.2;
    v.vy = p.pushDirY * f * 0.9 - 380;
    p.vx *= 0.35; p.vy *= 0.35;
    v.grounded = false; v.groundBody = null; v.ground = null;
  };

  /* ------------------------------------------------------------- Controller */
  function Controller(body, world, o) {
    o = o || {};
    this.body = body; this.world = world;
    this.runSpeed = o.runSpeed != null ? o.runSpeed : 520;
    this.accel = o.accel != null ? o.accel : 4200;
    this.airAccel = o.airAccel != null ? o.airAccel : 2400;
    this.brake = o.brake != null ? o.brake : 5200;
    this.airBrake = o.airBrake != null ? o.airBrake : 700;
    this.jumpSpeed = o.jumpSpeed != null ? o.jumpSpeed : 1050;
    this.coyote = o.coyote != null ? o.coyote : 0.1;
    this.buffer = o.buffer != null ? o.buffer : 0.12;
    this.pushSpeed = o.pushSpeed != null ? o.pushSpeed : 900;
    this.pushCooldown = o.pushCooldown != null ? o.pushCooldown : 0.7;
    this.pushTime = o.pushTime != null ? o.pushTime : 0.25;
    this.maxFall = o.maxFall != null ? o.maxFall : 1500;
    this.jumpCut = o.jumpCut != null ? o.jumpCut : 3.2;
    this.fallMult = o.fallMult != null ? o.fallMult : 1.2;
    this.facing = 1;
    this.state = 'idle';
    this.onJump = null; this.onPush = null;
    this._coy = 0; this._buf = 0; this._pushT = 0; this._pushCd = 0; this._jumping = false;
    body.controlled = true;
  }

  Controller.prototype.update = function (dt, inp) {
    inp = inp || {};
    var b = this.body, w = this.world;
    var ix = clamp(inp.x || 0, -1, 1), iy = clamp(inp.y || 0, -1, 1);
    if (Math.abs(ix) < 0.12) ix = 0;
    if (Math.abs(iy) < 0.12) iy = 0;
    if (ix !== 0) this.facing = ix > 0 ? 1 : -1;
    if (this._pushCd > 0) this._pushCd -= dt;

    // --- push
    if (inp.push && this._pushCd <= 0 && this._pushT <= 0) {
      var dx = ix, dy = w.topDown ? iy : (iy > 0.5 || iy < -0.5 ? iy * 0.7 : 0);
      var m = Math.sqrt(dx * dx + dy * dy);
      if (m < 0.3) { dx = this.facing; dy = 0; m = 1; }
      dx /= m; dy /= m;
      if (ix === 0 && m === 1 && dy === 0) dx = this.facing;
      b.pushDirX = dx; b.pushDirY = dy;
      b.pushForce = this.pushSpeed;
      b.pushHit = [];
      b.pushing = true;
      this._pushT = this.pushTime;
      this._pushCd = this.pushCooldown;
      b.vx = dx * this.pushSpeed; b.vy = dy * this.pushSpeed;
      if (dx !== 0) this.facing = dx > 0 ? 1 : -1;
      if (this.onPush) this.onPush();
    }
    if (this._pushT > 0) {
      this._pushT -= dt;
      if (this._pushT <= 0) { b.pushing = false; b.pushHit = null; b.gravityScale = 1; }
    }

    if (w.topDown) {
      b.gravityScale = 0;
      if (!b.pushing) {
        var tvx = ix * this.runSpeed, tvy = iy * this.runSpeed;
        var mag = Math.sqrt(tvx * tvx + tvy * tvy);
        if (mag > this.runSpeed) { tvx *= this.runSpeed / mag; tvy *= this.runSpeed / mag; }
        var ax = (tvx === 0 ? this.brake : this.accel) * dt, ay = (tvy === 0 ? this.brake : this.accel) * dt;
        b.vx = moveToward(b.vx, tvx, ax);
        b.vy = moveToward(b.vy, tvy, ay);
      }
      this.state = b.pushing ? 'push' : (Math.abs(b.vx) + Math.abs(b.vy) > 40 ? 'run' : 'idle');
      return;
    }

    // --- платформер
    var grounded = b.grounded;
    if (grounded) { this._coy = this.coyote; this._jumping = false; }
    else if (this._coy > 0) this._coy -= dt;
    if (inp.jumpPressed) this._buf = this.buffer;
    else if (this._buf > 0) this._buf -= dt;

    // спрыгнуть вниз с односторонней платформы
    if (inp.jumpPressed && iy > 0.6 && grounded && b.ground && b.ground.kind === 'oneway') {
      b.dropSolid = b.ground; b.dropTimer = 0.3;
      b.vy = Math.max(b.vy, 220);
      b.grounded = false; grounded = false;
      this._buf = 0; this._coy = 0;
    } else if (this._buf > 0 && this._coy > 0 && !b.pushing) {
      b.vy = -this.jumpSpeed;
      this._buf = 0; this._coy = 0; this._jumping = true;
      b.grounded = false; grounded = false; b.groundBody = null; b.ground = null;
      if (this.onJump) this.onJump();
    }

    // горизонталь
    if (!b.pushing) {
      var target = ix * this.runSpeed;
      var rate;
      if (grounded) {
        if (ix === 0 || (b.vx !== 0 && Math.sign(b.vx) !== Math.sign(ix)) || Math.abs(b.vx) > Math.abs(target)) rate = this.brake;
        else rate = this.accel;
      } else {
        if (ix === 0) rate = this.airBrake;
        else if (Math.abs(b.vx) > Math.abs(target) && Math.sign(b.vx) === Math.sign(ix)) rate = this.airBrake * 0.5;
        else rate = this.airAccel;
      }
      b.vx = moveToward(b.vx, target, rate * dt);
    }

    // гравитация: переменная высота и ограничение падения
    if (b.pushing) b.gravityScale = 0.25;
    else if (b.vy < 0) b.gravityScale = (inp.jump || !this._jumping) ? 1 : this.jumpCut;
    else b.gravityScale = this.fallMult;
    if (b.vy > this.maxFall) b.vy = this.maxFall;

    if (b.pushing) this.state = 'push';
    else if (!b.grounded) this.state = b.vy < 0 ? 'jump' : 'fall';
    else this.state = (ix !== 0 && Math.abs(b.vx) > 40) ? 'run' : 'idle';
  };

  var PHYS = { World: World, Controller: Controller, STEP: STEP, version: 1 };
  root.PHYS = PHYS;
  if (typeof module !== 'undefined' && module.exports) module.exports = PHYS;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
