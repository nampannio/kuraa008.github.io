/* ЖЕЛЕЙКИ — задний фон: стена кухни.
   Рисуется процедурно на canvas под размер окна и ставится в background-image элемента.
   Мир игры — прямоугольник 1600×900, вписанный в окно по центру (как в host.js);
   декор привязан к миру, стена и плитка тянутся на всё окно, поля по бокам получают свой декор.
   Стол не рисуем — каждая игра рисует его сама.

   BACKDROP.apply(el)  — поставить фон элементу (обычно document.body) и перерисовывать при resize
   BACKDROP.render(w, h[, dpr]) → canvas
*/
(function () {
  'use strict';

  const VW = 1600, VH = 900;
  const MAX_W = 2560;

  // приглушённая палитра фона: всё светлее и мягче, чем персонажи
  const C = {
    wall: '#FBE7CF',
    wallStripe: '#F7DDC0',
    cornice: '#FFF5E6',
    ink: 'rgba(43,26,61,0.42)', // мягкие «чернила» фона
    inkSoft: 'rgba(43,26,61,0.22)',
    shadow: 'rgba(43,26,61,0.09)', // жёсткая смещённая тень, едва заметная
    tile: ['#E4F2EA', '#E1EFE7', '#E7F4ED', '#DFEEE6'],
    grout: '#CBDFD4',
    trim: '#F4C2B4',
    trimDot: '#FBE3DA',
    wood: '#E2B88E',
    woodDark: '#C99A6F',
    shelf: '#D6EDE2',
    shelfDark: '#BFDDD0',
    paper: '#FFFAF0',
    cloth: 'rgba(222,96,110,0.34)', // клетка занавесок — бледная
    sky: '#CBE9F3',
    skyLow: '#E2F4F2',
    cloud: '#FFFFFF',
    hill: '#C3E3AE',
    hill2: '#AED89C',
    sun: '#FFE9A0',
    cherry: '#EC9A9C',
    apricot: '#F6C08B',
    mint: '#A8DCCD',
    berry: '#B4B3E6',
    lemon: '#F6E19A',
    plum: '#CDA8DE',
    metal: '#D9D4DD',
    leaf: '#A9D597',
    leafDark: '#8EC67E',
    pot: '#EFA98E',
  };

  const TILE_TOP = 604; // где начинается плиточный фартук (в координатах мира)

  // ---------------- утилиты ----------------
  function rr(c, x, y, w, h, r) {
    const R = Array.isArray(r) ? r : [r, r, r, r];
    c.beginPath();
    c.moveTo(x + R[0], y);
    c.lineTo(x + w - R[1], y);
    c.quadraticCurveTo(x + w, y, x + w, y + R[1]);
    c.lineTo(x + w, y + h - R[2]);
    c.quadraticCurveTo(x + w, y + h, x + w - R[2], y + h);
    c.lineTo(x + R[3], y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - R[3]);
    c.lineTo(x, y + R[0]);
    c.quadraticCurveTo(x, y, x + R[0], y);
    c.closePath();
  }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); }
  function ink(c, w) { c.lineWidth = w || 2.5; c.strokeStyle = C.ink; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
  function fillInk(c, fill, w) { c.fillStyle = fill; c.fill(); ink(c, w); }
  // жёсткая тень: та же фигура, сдвинутая вправо-вниз
  function shade(c, pathFn, dx, dy) {
    c.save(); c.translate(dx || 6, dy || 6); pathFn(); c.fillStyle = C.shadow; c.fill(); c.restore();
  }
  function hash(a, b) {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // клетка: заливает текущую область (вызывать внутри clip)
  function gingham(c, x0, y0, x1, y1, cell, col) {
    c.fillStyle = '#FFFDF8';
    c.fillRect(x0, y0, x1 - x0, y1 - y0);
    c.fillStyle = col;
    for (let x = x0; x < x1; x += cell * 2) c.fillRect(x, y0, cell, y1 - y0);
    for (let y = y0; y < y1; y += cell * 2) c.fillRect(x0, y, x1 - x0, cell);
  }

  // ---------------- стена ----------------
  function drawWall(c, L) {
    const h = TILE_TOP - L.y0;
    c.fillStyle = C.wall;
    c.fillRect(L.x0, L.y0, L.x1 - L.x0, h);
    // обои: широкие мягкие полосы + тонкий пунктир между ними
    const P = 72;
    c.fillStyle = C.wallStripe;
    for (let x = Math.floor(L.x0 / P) * P; x < L.x1; x += P) c.fillRect(x, L.y0, P / 2, h);
    c.fillStyle = 'rgba(236,150,120,0.16)';
    for (let x = Math.floor(L.x0 / P) * P + P * 0.75; x < L.x1; x += P) {
      for (let y = Math.floor(L.y0 / 36) * 36 + 18; y < TILE_TOP - 12; y += 36) {
        circle(c, x, y, 2.6); c.fill();
      }
    }
    // карниз под потолком
    const top = L.y0;
    c.fillStyle = C.shadow;
    c.fillRect(L.x0, top + 18, L.x1 - L.x0, 6);
    c.fillStyle = C.cornice;
    c.fillRect(L.x0, top, L.x1 - L.x0, 18);
    c.beginPath(); c.moveTo(L.x0, top + 18); c.lineTo(L.x1, top + 18); ink(c, 2.5);
    c.beginPath(); c.moveTo(L.x0, top + 9); c.lineTo(L.x1, top + 9);
    c.lineWidth = 1.5; c.strokeStyle = C.inkSoft; c.stroke();
  }

  // ---------------- плиточный фартук ----------------
  const MOTIFS = ['cherry', 'flower', 'lemon', 'drop'];
  function tileMotif(c, kind, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.globalAlpha = 0.55;
    if (kind === 'cherry') {
      c.beginPath(); c.moveTo(-5, 2); c.quadraticCurveTo(-2, -10, 4, -13); c.moveTo(6, 3); c.quadraticCurveTo(5, -6, 4, -13);
      c.lineWidth = 1.6; c.strokeStyle = '#9CC48C'; c.stroke();
      c.fillStyle = C.cherry; circle(c, -6, 6, 5); c.fill(); circle(c, 6, 7, 5); c.fill();
    } else if (kind === 'flower') {
      c.fillStyle = '#B9C9EC';
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; circle(c, Math.cos(a) * 6, Math.sin(a) * 6, 5); c.fill(); }
      c.fillStyle = C.lemon; circle(c, 0, 0, 3.5); c.fill();
    } else if (kind === 'lemon') {
      c.fillStyle = C.lemon; circle(c, 0, 0, 9); c.fill();
      c.strokeStyle = '#FFF8D6'; c.lineWidth = 1.4; c.beginPath();
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.moveTo(0, 0); c.lineTo(Math.cos(a) * 7, Math.sin(a) * 7); }
      c.stroke();
    } else {
      c.fillStyle = '#F3B6C4';
      c.beginPath(); c.moveTo(0, -10); c.quadraticCurveTo(8, 0, 6, 5); c.arc(0, 4, 6, 0.2, Math.PI - 0.2); c.quadraticCurveTo(-8, 0, 0, -10); c.fill();
    }
    c.restore();
  }

  function drawTiles(c, L) {
    const T = 56, y0 = TILE_TOP + 24;
    c.fillStyle = C.grout;
    c.fillRect(L.x0, y0, L.x1 - L.x0, L.y1 - y0);
    const ix0 = Math.floor(L.x0 / T) - 1, ix1 = Math.ceil(L.x1 / T);
    for (let j = 0; y0 + j * T < L.y1; j++) {
      for (let i = ix0; i <= ix1; i++) {
        const x = i * T + 2, y = y0 + j * T + 2, s = T - 4;
        const r = hash(i, j);
        c.fillStyle = C.tile[(r * 4) | 0];
        rr(c, x, y, s, s, 5); c.fill();
        // блик глазури
        c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x + 7, y + s - 12); c.lineTo(x + 7, y + 7); c.lineTo(x + s - 14, y + 7); c.stroke();
        // изредка — расписная плитка
        const m = hash(i + 91, j + 17);
        if (m < 0.11 && (i + j) % 2 === 0) tileMotif(c, MOTIFS[(m * 400 | 0) % 4], x + s / 2, y + s / 2, 1.05);
      }
    }
    // бордюр над плиткой: розовая полоса с горошком и фестоном
    const by = TILE_TOP;
    c.fillStyle = C.shadow; c.fillRect(L.x0, by + 24, L.x1 - L.x0, 6);
    c.fillStyle = C.trim; c.fillRect(L.x0, by, L.x1 - L.x0, 24);
    c.fillStyle = C.trimDot;
    for (let x = Math.floor(L.x0 / 28) * 28 + 14; x < L.x1; x += 28) { circle(c, x, by + 12, 3.2); c.fill(); }
    c.beginPath(); c.moveTo(L.x0, by); c.lineTo(L.x1, by); c.moveTo(L.x0, by + 24); c.lineTo(L.x1, by + 24); ink(c, 2.5);
    // фестончики под бордюром
    c.fillStyle = C.trim;
    c.beginPath();
    for (let x = Math.floor(L.x0 / 28) * 28; x < L.x1; x += 28) { c.moveTo(x, by + 24); c.arc(x + 14, by + 24, 14, 0, Math.PI); }
    c.fill();
    c.beginPath();
    for (let x = Math.floor(L.x0 / 28) * 28; x < L.x1; x += 28) { c.moveTo(x + 28, by + 24); c.arc(x + 14, by + 24, 14, 0, Math.PI); }
    ink(c, 2);
  }

  // ---------------- окно с занавесками ----------------
  // вечером (с 18 до 7) за окном ночь, а в меню горит тёплый свет
  function isEvening() { const h = BACKDROP.hour != null ? BACKDROP.hour : new Date().getHours(); return h >= 18 || h < 7; }
  let eveG = null, eveC = null;
  function drawEvening(c) {
    if (!isEvening()) return;
    if (eveC !== c) {
      eveC = c; eveG = c.createRadialGradient(830, 380, 120, 830, 420, 980);
      eveG.addColorStop(0, 'rgba(255,190,90,0.16)'); eveG.addColorStop(0.45, 'rgba(150,80,90,0.16)'); eveG.addColorStop(1, 'rgba(43,26,80,0.46)');
    }
    c.fillStyle = eveG; c.fillRect(-900, -600, 3400, 2100);
  }

  function drawWindow(c) {
    const X = 644, Y = 58, W = 312, H = 206, cx = X + W / 2;
    // тень рамы
    shade(c, () => rr(c, X - 14, Y - 14, W + 28, H + 28, [30, 30, 6, 6]), 8, 8);
    // рама
    rr(c, X - 14, Y - 14, W + 28, H + 28, [30, 30, 6, 6]); fillInk(c, C.paper, 2.5);
    // небо
    c.save();
    rr(c, X, Y, W, H, [20, 20, 2, 2]); c.clip();
    const ny = BACKDROP.season === 'ny';
    const eve = isEvening();
    c.fillStyle = eve ? '#4B4A8C' : ny ? '#BFD7EE' : C.sky; c.fillRect(X, Y, W, H);
    c.fillStyle = eve ? '#8A6BA8' : ny ? '#D9E8F6' : C.skyLow; c.fillRect(X, Y + H * 0.55, W, H * 0.45);
    if (eve) {   // звёзды и месяц
      c.fillStyle = '#FFF3C4';
      for (const [sx, sy, sr] of [[28, 26, 2.4], [74, 44, 1.8], [112, 20, 2.6], [176, 58, 1.8], [150, 32, 2.2], [208, 78, 2], [286, 96, 2.2], [48, 88, 2], [290, 26, 1.8]]) { circle(c, X + sx, Y + sy, sr); c.fill(); }
      c.fillStyle = 'rgba(255,243,196,0.25)'; circle(c, X + W - 66, Y + 52, 34); c.fill();
      c.fillStyle = '#FFF0B0'; circle(c, X + W - 66, Y + 52, 22); c.fill();
      c.fillStyle = 'rgba(214,178,120,0.45)'; circle(c, X + W - 73, Y + 46, 5); c.fill(); circle(c, X + W - 59, Y + 60, 3.5); c.fill();
    } else {
      // солнце
      c.fillStyle = 'rgba(255,233,160,0.45)'; circle(c, X + W - 66, Y + 52, 34); c.fill();
      c.fillStyle = C.sun; circle(c, X + W - 66, Y + 52, 22); c.fill();
    }
    // облака
    const cloud = (x, y, s) => {
      c.fillStyle = eve ? 'rgba(255,255,255,0.28)' : C.cloud;
      c.beginPath();
      c.arc(x, y, 14 * s, Math.PI * 0.5, Math.PI * 1.5);
      c.arc(x + 16 * s, y - 12 * s, 16 * s, Math.PI, Math.PI * 2);
      c.arc(x + 38 * s, y - 4 * s, 12 * s, Math.PI * 1.3, Math.PI * 0.5);
      c.closePath(); c.fill();
    };
    cloud(X + 40, Y + 66, 1);
    cloud(X + 150, Y + 104, 0.8);
    cloud(X + 186, Y + 30, 0.55);
    // холмы и деревце
    c.fillStyle = ny ? '#EAF3FB' : C.hill;
    c.beginPath(); c.moveTo(X, Y + H); c.lineTo(X, Y + H - 40);
    c.quadraticCurveTo(X + 90, Y + H - 86, X + 190, Y + H - 44);
    c.quadraticCurveTo(X + 260, Y + H - 20, X + W, Y + H - 52);
    c.lineTo(X + W, Y + H); c.fill();
    c.fillStyle = ny ? '#FFFFFF' : C.hill2;
    c.beginPath(); c.moveTo(X, Y + H); c.lineTo(X, Y + H - 14);
    c.quadraticCurveTo(X + 160, Y + H - 50, X + W, Y + H - 10); c.lineTo(X + W, Y + H); c.fill();
    if (ny) {
      fir(c, X + 96, Y + H - 34, 84, true); fir(c, X + 214, Y + H - 26, 58, true); fir(c, X + 134, Y + H - 28, 46, true);
      c.fillStyle = '#FFFFFF';
      for (let i = 0; i < 34; i++) { circle(c, X + hash(i, 3) * W, Y + hash(i, 7) * (H - 30), 1.6 + hash(i, 11) * 2); c.fill(); }
    } else {
      c.fillStyle = '#C9A27E'; c.fillRect(X + 92, Y + H - 92, 6, 30);
      c.fillStyle = C.leafDark; circle(c, X + 95, Y + H - 98, 17); c.fill();
      c.fillStyle = C.leaf; circle(c, X + 90, Y + H - 102, 10); c.fill();
    }
    // блики на стекле
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(X + 22, Y + 74); c.lineTo(X + 64, Y + 26); c.moveTo(X + 22, Y + 98); c.lineTo(X + 34, Y + 84); c.stroke();
    c.restore();
    rr(c, X, Y, W, H, [20, 20, 2, 2]); ink(c, 2.5);
    // переплёт
    c.fillStyle = C.paper;
    c.fillRect(cx - 5, Y, 10, H); c.fillRect(X, Y + H * 0.46 - 5, W, 10);
    c.beginPath();
    c.rect(cx - 5, Y, 10, H); c.rect(X, Y + H * 0.46 - 5, W, 10);
    ink(c, 2);
    c.fillStyle = C.paper;
    c.fillRect(cx - 3.8, Y + H * 0.46 - 3.8, 7.6, 7.6);

    // подоконник
    const sy = Y + H + 14;
    shade(c, () => rr(c, X - 36, sy, W + 72, 16, 4), 6, 6);
    rr(c, X - 36, sy, W + 72, 16, 4); fillInk(c, C.paper, 2.5);
    c.fillStyle = 'rgba(43,26,61,0.06)'; c.fillRect(X - 30, sy + 4, W + 40, 3);

    // цветочки на подоконнике
    if (ny) { pottedFir(c, X + 18, sy, 58); pottedFir(c, X + W - 18, sy, 48); }
    else { pottedPlant(c, X + 18, sy, 0); pottedPlant(c, X + W - 18, sy, 1); }

    // карниз и занавески
    curtain(c, X - 52, -1);
    curtain(c, X + W + 52, 1);
    // штанга
    c.fillStyle = C.woodDark;
    rr(c, X - 80, Y - 40, W + 160, 8, 4); fillInk(c, C.woodDark, 2);
    circle(c, X - 84, Y - 36, 9); fillInk(c, C.wood, 2);
    circle(c, X + W + 84, Y - 36, 9); fillInk(c, C.wood, 2);
    // ламбрекен с фестонами
    const vx0 = X - 56, vx1 = X + W + 56, vy = Y - 36, vh = 38, n = 9, step = (vx1 - vx0) / n;
    const valance = () => {
      c.beginPath(); c.moveTo(vx0, vy); c.lineTo(vx1, vy); c.lineTo(vx1, vy + vh - 10);
      for (let i = n; i > 0; i--) c.quadraticCurveTo(vx0 + (i - 0.5) * step, vy + vh + 10, vx0 + (i - 1) * step, vy + vh - 10);
      c.closePath();
    };
    shade(c, valance, 5, 6);
    c.save(); valance(); c.clip(); gingham(c, vx0, vy, vx1, vy + vh + 12, 11, C.cloth); c.restore();
    valance(); ink(c, 2.5);
    c.beginPath(); for (let i = 1; i < n; i++) { const x = vx0 + i * step; c.moveTo(x, vy + 6); c.lineTo(x, vy + vh - 12); }
    c.lineWidth = 1.5; c.strokeStyle = C.inkSoft; c.stroke();
  }

  // занавеска: x — внешний край, dir = -1 (левая) / 1 (правая)
  function curtain(c, xo, dir) {
    const top = 26, tie = 196, bot = 316;
    const w0 = 92, wTie = 30, wBot = 64;
    const xi = (w) => xo - dir * w; // внутренняя кромка
    const path = () => {
      c.beginPath();
      c.moveTo(xo, top);
      c.lineTo(xi(w0), top);
      c.bezierCurveTo(xi(w0 - 6), top + 80, xi(wTie + 10), tie - 30, xi(wTie), tie);
      c.bezierCurveTo(xi(wTie + 4), tie + 40, xi(wBot + 4), bot - 30, xi(wBot), bot);
      // волнистый подол
      const k = 4;
      for (let i = k; i > 0; i--) {
        const x1 = xi(wBot * (i - 1) / k), xm = xi(wBot * (i - 0.5) / k);
        c.quadraticCurveTo(xm, bot + (i % 2 ? 10 : 4), x1, bot);
      }
      c.lineTo(xo, top);
      c.closePath();
    };
    shade(c, path, 6, 6);
    c.save(); path(); c.clip();
    gingham(c, Math.min(xo, xi(w0)) - 2, top, Math.max(xo, xi(w0)) + 2, bot + 14, 12, C.cloth);
    // складки
    c.strokeStyle = 'rgba(43,26,61,0.12)'; c.lineWidth = 2.5; c.lineCap = 'round';
    c.beginPath();
    for (let k = 1; k <= 2; k++) {
      const f = k / 3;
      c.moveTo(xi(w0 * f), top + 4); c.quadraticCurveTo(xi(wTie * f + 4), tie - 40, xi(wTie * f), tie);
      c.moveTo(xi(wTie * f), tie + 6); c.quadraticCurveTo(xi(wBot * f), tie + 70, xi(wBot * f), bot - 4);
    }
    c.stroke();
    c.restore();
    path(); ink(c, 2.5);
    // подхват
    rr(c, Math.min(xo, xi(wTie + 8)) - 2, tie - 7, wTie + 12, 14, 7); fillInk(c, C.trim, 2);
  }

  function pottedPlant(c, x, y, kind) {
    // листики / цветок
    if (kind === 0) {
      c.fillStyle = C.leaf;
      const leaf = (a, l) => {
        c.save(); c.translate(x, y - 22); c.rotate(a);
        c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(8, -l * 0.5, 0, -l); c.quadraticCurveTo(-8, -l * 0.5, 0, 0);
        c.fillStyle = C.leaf; c.fill(); ink(c, 1.8); c.restore();
      };
      leaf(-0.7, 26); leaf(0.6, 28); leaf(-0.15, 36); leaf(0.25, 30);
    } else {
      c.beginPath(); c.moveTo(x, y - 22); c.quadraticCurveTo(x + 4, y - 40, x, y - 52); ink(c, 2);
      c.save(); c.translate(x, y - 56);
      for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; circle(c, Math.cos(a) * 8, Math.sin(a) * 8, 6.5); fillInk(c, '#F6B8C8', 1.8); }
      circle(c, 0, 0, 5); fillInk(c, C.lemon, 1.8);
      c.restore();
      c.save(); c.translate(x + 2, y - 34); c.rotate(0.9);
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(6, -8, 0, -16); c.quadraticCurveTo(-6, -8, 0, 0); fillInk(c, C.leaf, 1.6);
      c.restore();
    }
    // горшок
    const pot = () => { c.beginPath(); c.moveTo(x - 17, y - 24); c.lineTo(x + 17, y - 24); c.lineTo(x + 12, y); c.lineTo(x - 12, y); c.closePath(); };
    shade(c, pot, 4, 4);
    pot(); fillInk(c, C.pot, 2);
    rr(c, x - 19, y - 28, 38, 8, 3); fillInk(c, '#F4BDA6', 2);
  }

  // ---------------- полки ----------------
  function shelf(c, x, y, w) {
    // кронштейны
    for (const bx of [x + 40, x + w - 52]) {
      const br = () => { c.beginPath(); c.moveTo(bx, y + 14); c.lineTo(bx + 12, y + 14); c.lineTo(bx + 12, y + 56); c.quadraticCurveTo(bx + 10, y + 26, bx, y + 22); c.closePath(); };
      shade(c, br, 5, 5); br(); fillInk(c, C.shelfDark, 2);
    }
    // полка крашеная, а не деревянная — чтобы не путать с игровыми полками-платформами
    shade(c, () => rr(c, x, y, w, 15, 4), 6, 6);
    rr(c, x, y, w, 15, 4); fillInk(c, C.shelf, 2.2);
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(x + 6, y + 4, w - 12, 3);
  }

  function jar(c, x, y, w, h, fill, cap, fruit) {
    const top = y - h;
    shade(c, () => rr(c, x, top + 8, w, h - 8, [12, 12, 10, 10]), 6, 6);
    // стекло
    rr(c, x, top + 8, w, h - 8, [12, 12, 10, 10]);
    c.fillStyle = '#F6F1EE'; c.fill();
    c.save(); rr(c, x, top + 8, w, h - 8, [12, 12, 10, 10]); c.clip();
    const jy = top + 8 + (h - 8) * 0.24;
    c.fillStyle = fill; c.fillRect(x, jy, w, y - jy);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(x, jy, w, 4);
    c.restore();
    rr(c, x, top + 8, w, h - 8, [12, 12, 10, 10]); ink(c, 2.2);
    // блик
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x + 8, top + 22); c.lineTo(x + 8, y - 14); c.stroke();
    // этикетка
    const lw = w * 0.62, lh = Math.min(26, h * 0.3), lx = x + (w - lw) / 2, ly = top + h * 0.52;
    rr(c, lx, ly, lw, lh, 4); fillInk(c, C.paper, 1.8);
    if (fruit) {
      const fx = lx + lw / 2, fy = ly + lh / 2 + 2, fr = lh * 0.17;
      c.beginPath(); c.moveTo(fx - fr, fy - 1); c.quadraticCurveTo(fx - fr * 0.4, fy - lh * 0.42, fx + fr * 0.6, fy - lh * 0.4);
      c.moveTo(fx + fr, fy); c.lineTo(fx + fr * 0.6, fy - lh * 0.4);
      c.lineWidth = 1.4; c.strokeStyle = 'rgba(110,160,100,0.9)'; c.stroke();
      c.fillStyle = fruit; circle(c, fx - fr, fy + 1, fr); c.fill(); circle(c, fx + fr, fy + 2, fr); c.fill();
    }
    // крышка с тряпочкой в клетку
    const cw = w + 8, cx0 = x - 4;
    const capPath = () => {
      c.beginPath(); c.moveTo(cx0 + 6, top); c.lineTo(cx0 + cw - 6, top);
      c.lineTo(cx0 + cw, top + 18);
      const k = 4, st = cw / k;
      for (let i = k; i > 0; i--) c.quadraticCurveTo(cx0 + (i - 0.5) * st, top + 25, cx0 + (i - 1) * st, top + 18);
      c.closePath();
    };
    c.save(); capPath(); c.clip(); gingham(c, cx0, top, cx0 + cw, top + 28, 7, cap); c.restore();
    capPath(); ink(c, 2);
    c.beginPath(); c.moveTo(cx0 + 3, top + 12); c.lineTo(cx0 + cw - 3, top + 12);
    c.lineWidth = 2; c.strokeStyle = 'rgba(43,26,61,0.35)'; c.stroke();
  }

  function books(c, x, y) {
    const B = [[0, 22, 74, '#B9C9EC'], [24, 18, 66, '#F3C1B4'], [44, 24, 80, '#BFE0C9']];
    for (const [dx, w, h, col] of B) {
      shade(c, () => rr(c, x + dx, y - h, w, h, 3), 5, 5);
      rr(c, x + dx, y - h, w, h, 3); fillInk(c, col, 2);
      c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(x + dx + 4, y - h + 12, w - 8, 4); c.fillRect(x + dx + 4, y - 18, w - 8, 4);
    }
    // наклонённая книжка
    c.save(); c.translate(x + 70, y); c.rotate(0.32);
    shade(c, () => rr(c, 0, -70, 20, 70, 3), 5, 5);
    rr(c, 0, -70, 20, 70, 3); fillInk(c, C.lemon, 2);
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(4, -58, 12, 4);
    c.restore();
  }

  function teapot(c, x, y) {
    const body = () => { c.beginPath(); c.ellipse(x, y - 34, 44, 34, 0, Math.PI, 0); c.quadraticCurveTo(x + 44, y, x + 30, y); c.lineTo(x - 30, y); c.quadraticCurveTo(x - 44, y, x - 44, y - 34); c.closePath(); };
    shade(c, body, 6, 6);
    // носик и ручка
    c.beginPath(); c.moveTo(x + 36, y - 26); c.quadraticCurveTo(x + 58, y - 30, x + 66, y - 56); c.lineTo(x + 72, y - 54);
    c.quadraticCurveTo(x + 66, y - 18, x + 40, y - 10); c.closePath(); fillInk(c, '#B7D3EE', 2);
    c.beginPath(); c.ellipse(x - 46, y - 36, 16, 20, 0, Math.PI * 0.5, Math.PI * 1.5); c.lineWidth = 9; c.strokeStyle = C.ink; c.stroke();
    c.lineWidth = 5; c.strokeStyle = '#B7D3EE'; c.stroke();
    body(); fillInk(c, '#B7D3EE', 2.4);
    // горошек
    c.save(); body(); c.clip();
    c.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = -3; i <= 3; i++) for (let j = 0; j < 4; j++) { circle(c, x + i * 16 + (j % 2) * 8, y - 8 - j * 16, 3.2); c.fill(); }
    c.restore();
    // крышка
    c.beginPath(); c.ellipse(x, y - 68, 22, 7, 0, 0, Math.PI * 2); fillInk(c, '#CDE0F3', 2);
    circle(c, x, y - 78, 6); fillInk(c, C.cherry, 2);
  }

  // ---------------- висящая утварь ----------------
  function utensils(c, x, y, w) {
    // рейлинг
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineWidth = 8; c.strokeStyle = C.ink; c.lineCap = 'round'; c.stroke();
    c.lineWidth = 4.5; c.strokeStyle = C.metal; c.stroke();
    circle(c, x - 2, y, 7); fillInk(c, C.metal, 2); circle(c, x + w + 2, y, 7); fillInk(c, C.metal, 2);
    const hook = (hx) => { c.beginPath(); c.moveTo(hx, y - 3); c.quadraticCurveTo(hx + 8, y + 6, hx, y + 14); c.lineWidth = 2.4; c.strokeStyle = C.ink; c.stroke(); return y + 14; };
    const sway = [0.04, -0.05, 0.03, -0.03];
    // половник
    let hx = x + 46, hy = hook(hx);
    c.save(); c.translate(hx, hy); c.rotate(sway[0]);
    // ручка загибается к краю черпака
    c.beginPath(); c.moveTo(-4, 4); c.lineTo(-4, 84); c.quadraticCurveTo(-4, 100, -18, 102); c.lineTo(-18, 94); c.quadraticCurveTo(4, 92, 4, 84); c.lineTo(4, 4);
    c.arc(0, 4, 4, 0, Math.PI, true); c.closePath(); fillInk(c, C.metal, 2);
    c.beginPath(); c.moveTo(-40, 100); c.lineTo(4, 100); c.arc(-18, 100, 22, 0, Math.PI); c.closePath(); fillInk(c, C.metal, 2.2);
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.ellipse(-26, 108, 5, 3, 0.4, 0, Math.PI * 2); c.fill();
    c.restore();
    // венчик
    hx = x + 112; hy = hook(hx);
    c.save(); c.translate(hx, hy); c.rotate(sway[1]);
    rr(c, -6, 0, 12, 46, 5); fillInk(c, C.cherry, 2);
    c.lineWidth = 2; c.strokeStyle = C.ink;
    for (const k of [8, 15, 22]) { c.beginPath(); c.moveTo(-5, 46); c.bezierCurveTo(-k, 70, -k, 112, 0, 116); c.bezierCurveTo(k, 112, k, 70, 5, 46); c.stroke(); }
    c.restore();
    // деревянная ложка
    hx = x + 176; hy = hook(hx);
    c.save(); c.translate(hx, hy); c.rotate(sway[2]);
    rr(c, -4, 0, 8, 86, 4); fillInk(c, C.wood, 2);
    c.beginPath(); c.ellipse(0, 104, 14, 21, 0, 0, Math.PI * 2); fillInk(c, C.wood, 2);
    c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.ellipse(-4, 100, 4, 10, 0, 0, Math.PI * 2); c.fill();
    c.restore();
    // лопатка
    hx = x + 240; hy = hook(hx);
    c.save(); c.translate(hx, hy); c.rotate(sway[3]);
    rr(c, -5, 0, 10, 62, 4); fillInk(c, C.mint, 2);
    rr(c, -18, 62, 36, 44, [4, 4, 8, 8]); fillInk(c, C.metal, 2);
    c.fillStyle = C.ink;
    for (const sx of [-8, 0, 8]) { rr(c, sx - 1.6, 70, 3.2, 26, 1.6); c.fill(); }
    c.restore();
  }

  // ---------------- часы ----------------
  function clock(c, x, y, r) {
    shade(c, () => circle(c, x, y, r), 7, 7);
    // ножки-колокольчики, как у будильника — нет; кухонные часы-тарелочка с бантиком
    circle(c, x, y, r); fillInk(c, C.cherry, 2.5);
    circle(c, x, y, r - 9); fillInk(c, C.paper, 2);
    c.strokeStyle = C.ink; c.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, l = i % 3 === 0 ? 9 : 4;
      c.lineWidth = i % 3 === 0 ? 3 : 2;
      c.beginPath(); c.moveTo(x + Math.cos(a) * (r - 14), y + Math.sin(a) * (r - 14)); c.lineTo(x + Math.cos(a) * (r - 14 - l), y + Math.sin(a) * (r - 14 - l)); c.stroke();
    }
    // 10:10 — часы «улыбаются»
    const hand = (a, l, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); };
    c.strokeStyle = 'rgba(43,26,61,0.55)';
    hand(-Math.PI / 2 - Math.PI / 3 * 1.0, r * 0.42, 4.5);
    hand(-Math.PI / 2 + Math.PI / 3, r * 0.6, 3);
    circle(c, x, y, 4.5); c.fillStyle = C.cherry; c.fill();
    // вишенки на верхушке
    c.beginPath(); c.moveTo(x - 8, y - r - 8); c.quadraticCurveTo(x - 2, y - r - 26, x + 6, y - r - 30); c.moveTo(x + 9, y - r - 6); c.quadraticCurveTo(x + 8, y - r - 20, x + 6, y - r - 30);
    c.lineWidth = 2.2; c.strokeStyle = C.ink; c.stroke();
    circle(c, x - 9, y - r - 4, 8); fillInk(c, C.cherry, 2);
    circle(c, x + 10, y - r - 2, 8); fillInk(c, C.cherry, 2);
    c.beginPath(); c.moveTo(x + 6, y - r - 30); c.quadraticCurveTo(x + 22, y - r - 38, x + 26, y - r - 24); c.quadraticCurveTo(x + 14, y - r - 22, x + 6, y - r - 30); fillInk(c, C.leaf, 1.8);
  }

  // ---------------- рисунки и карточки на стене ----------------
  function tape(c, x, y, a) {
    c.save(); c.translate(x, y); c.rotate(a);
    c.fillStyle = 'rgba(255,236,160,0.75)'; c.fillRect(-18, -7, 36, 14);
    c.restore();
  }

  function kidDrawing(c, x, y, a) {
    const W = 132, H = 108;
    c.save(); c.translate(x, y); c.rotate(a);
    shade(c, () => { c.beginPath(); c.rect(-W / 2, -H / 2, W, H); }, 6, 6);
    c.beginPath(); c.rect(-W / 2, -H / 2, W, H); fillInk(c, '#FFFFFF', 2);
    // солнышко-каракуля
    c.strokeStyle = 'rgba(246,190,80,0.8)'; c.lineWidth = 3; c.lineCap = 'round';
    circle(c, W / 2 - 22, -H / 2 + 22, 9); c.stroke();
    c.beginPath();
    for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; c.moveTo(W / 2 - 22 + Math.cos(t) * 13, -H / 2 + 22 + Math.sin(t) * 13); c.lineTo(W / 2 - 22 + Math.cos(t) * 18, -H / 2 + 22 + Math.sin(t) * 18); }
    c.stroke();
    // травка
    c.strokeStyle = 'rgba(142,198,126,0.9)'; c.beginPath(); c.moveTo(-W / 2 + 8, H / 2 - 14);
    for (let i = 0; i < 10; i++) c.lineTo(-W / 2 + 8 + i * 12 + 6, H / 2 - (i % 2 ? 14 : 22));
    c.stroke();
    // желейка восковым мелком
    c.beginPath(); c.moveTo(-36, 34); c.quadraticCurveTo(-40, -22, -6, -26); c.quadraticCurveTo(28, -22, 22, 34); c.closePath();
    c.fillStyle = 'rgba(255,111,145,0.55)'; c.fill();
    c.lineWidth = 2.6; c.strokeStyle = 'rgba(214,70,110,0.8)'; c.stroke();
    c.fillStyle = 'rgba(43,26,61,0.7)'; circle(c, -16, 2, 3); c.fill(); circle(c, 2, 2, 3); c.fill();
    c.beginPath(); c.arc(-7, 10, 7, 0.2, Math.PI - 0.2); c.lineWidth = 2.2; c.strokeStyle = 'rgba(43,26,61,0.7)'; c.stroke();
    // сердечко
    c.fillStyle = 'rgba(236,100,110,0.7)';
    c.beginPath(); c.moveTo(44, 10); c.bezierCurveTo(36, 2, 44, -6, 48, 1); c.bezierCurveTo(52, -6, 60, 2, 52, 10); c.lineTo(48, 15); c.closePath(); c.fill();
    tape(c, -W / 2 + 10, -H / 2 + 2, -0.5);
    tape(c, W / 2 - 10, -H / 2 + 2, 0.5);
    c.restore();
  }

  function recipeCard(c, x, y, a) {
    const W = 150, H = 104;
    c.save(); c.translate(x, y); c.rotate(a);
    shade(c, () => rr(c, -W / 2, -H / 2, W, H, 4), 6, 6);
    rr(c, -W / 2, -H / 2, W, H, 4); fillInk(c, C.paper, 2);
    c.strokeStyle = 'rgba(120,170,220,0.45)'; c.lineWidth = 1.5; c.beginPath();
    for (let ly = -H / 2 + 34; ly < H / 2 - 6; ly += 14) { c.moveTo(-W / 2 + 8, ly); c.lineTo(W / 2 - 8, ly); }
    c.stroke();
    c.strokeStyle = 'rgba(236,120,120,0.5)'; c.beginPath(); c.moveTo(-W / 2 + 8, -H / 2 + 26); c.lineTo(W / 2 - 8, -H / 2 + 26); c.stroke();
    // «почерк» — каракули
    c.strokeStyle = 'rgba(43,26,61,0.38)'; c.lineWidth = 2.2; c.lineCap = 'round';
    const scrib = (x0, yy, len) => { c.beginPath(); c.moveTo(x0, yy); for (let i = 1; i <= len; i++) c.quadraticCurveTo(x0 + i * 7 - 3.5, yy - (i % 2 ? 5 : -1), x0 + i * 7, yy); c.stroke(); };
    scrib(-W / 2 + 14, -H / 2 + 18, 10);
    scrib(-W / 2 + 14, -H / 2 + 46, 15); scrib(-W / 2 + 14, -H / 2 + 60, 12); scrib(-W / 2 + 14, -H / 2 + 74, 16); scrib(-W / 2 + 14, -H / 2 + 88, 9);
    // магнит-клубничка
    c.translate(W / 2 - 20, -H / 2 + 4);
    c.beginPath(); c.moveTo(0, 18); c.bezierCurveTo(-16, 8, -14, -8, 0, -6); c.bezierCurveTo(14, -8, 16, 8, 0, 18); fillInk(c, C.cherry, 2);
    c.beginPath(); c.moveTo(-8, -7); c.lineTo(0, -12); c.lineTo(8, -7); c.lineTo(0, -3); c.closePath(); fillInk(c, C.leaf, 1.6);
    c.fillStyle = '#FFF3D0'; circle(c, -4, 3, 1.4); c.fill(); circle(c, 4, 6, 1.4); c.fill(); circle(c, 0, 11, 1.4); c.fill();
    c.restore();
  }

  // ---------------- декор для полей (широкие экраны) ----------------
  function hangingPlant(c, x, topY, len, s) {
    c.beginPath(); c.moveTo(x, topY); c.lineTo(x, topY + len - 30 * s);
    c.moveTo(x, topY + len - 60 * s); c.lineTo(x - 22 * s, topY + len - 18 * s);
    c.moveTo(x, topY + len - 60 * s); c.lineTo(x + 22 * s, topY + len - 18 * s);
    c.lineWidth = 2; c.strokeStyle = C.ink; c.stroke();
    const py = topY + len;
    // плети
    c.save(); c.translate(x, py); c.scale(s, s);
    for (const [dx, l, d] of [[-18, 96, -1], [16, 124, 1], [-4, 72, 1]]) {
      c.beginPath(); c.moveTo(dx, 0); c.quadraticCurveTo(dx + d * 16, l * 0.5, dx - d * 4, l); c.lineWidth = 2; c.strokeStyle = 'rgba(110,160,100,0.8)'; c.stroke();
      for (let t = 0.2; t <= 1.0; t += 0.2) {
        const lx = dx + d * 16 * 2 * t * (1 - t) - d * 4 * t * t, ly = l * t;
        c.save(); c.translate(lx, ly); c.rotate((t * 10 % 2 > 1 ? 1 : -1) * 0.8);
        c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(7, 6, 0, 14); c.quadraticCurveTo(-7, 6, 0, 0); fillInk(c, t * 10 % 4 > 2 ? C.leaf : C.leafDark, 1.5);
        c.restore();
      }
    }
    // горшок
    const pot = () => { c.beginPath(); c.moveTo(-26, -20); c.lineTo(26, -20); c.quadraticCurveTo(26, 12, 0, 14); c.quadraticCurveTo(-26, 12, -26, -20); c.closePath(); };
    shade(c, pot, 5, 5); pot(); fillInk(c, '#F4BDA6', 2.2);
    c.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = -2; i <= 2; i++) { circle(c, i * 10, -6, 2.4); c.fill(); }
    // верхние листья
    for (const [a, l] of [[-0.9, 26], [-0.3, 30], [0.4, 28], [1.0, 22]]) {
      c.save(); c.translate(0, -18); c.rotate(a);
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(8, -l / 2, 0, -l); c.quadraticCurveTo(-8, -l / 2, 0, 0); fillInk(c, C.leaf, 1.6);
      c.restore();
    }
    c.restore();
  }

  function framedPic(c, x, y, s, kind) {
    c.save(); c.translate(x, y); c.scale(s, s);
    const W = 110, H = 130;
    c.beginPath(); c.moveTo(0, -H / 2 - 30); c.lineTo(-30, -H / 2 + 2); c.moveTo(0, -H / 2 - 30); c.lineTo(30, -H / 2 + 2);
    c.lineWidth = 2; c.strokeStyle = C.inkSoft; c.stroke();
    circle(c, 0, -H / 2 - 30, 4); c.fillStyle = C.ink; c.fill();
    shade(c, () => rr(c, -W / 2, -H / 2, W, H, 6), 6, 6);
    rr(c, -W / 2, -H / 2, W, H, 6); fillInk(c, C.wood, 2.2);
    rr(c, -W / 2 + 11, -H / 2 + 11, W - 22, H - 22, 3); fillInk(c, kind ? '#E9F1FB' : '#FFF4DC', 1.8);
    if (kind) {
      // кекс с вишенкой
      c.beginPath(); c.moveTo(-26, 8); c.lineTo(26, 8); c.lineTo(18, 40); c.lineTo(-18, 40); c.closePath(); fillInk(c, '#F3C1B4', 1.8);
      c.beginPath(); c.moveTo(-30, 10); c.quadraticCurveTo(-34, -24, 0, -26); c.quadraticCurveTo(34, -24, 30, 10); c.closePath(); fillInk(c, '#FFFFFF', 1.8);
      circle(c, 0, -32, 8); fillInk(c, C.cherry, 1.8);
      c.beginPath(); c.moveTo(0, -38); c.quadraticCurveTo(4, -48, 10, -50); ink(c, 1.8);
    } else {
      // долька лимона
      circle(c, 0, 0, 34); fillInk(c, C.lemon, 2);
      circle(c, 0, 0, 27); c.fillStyle = '#FFF4C4'; c.fill();
      c.strokeStyle = C.lemon; c.lineWidth = 3; c.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.moveTo(0, 0); c.lineTo(Math.cos(a) * 26, Math.sin(a) * 26); }
      c.stroke();
    }
    c.restore();
  }

  // гирлянда флажков под карнизом: провисает дугами, флажки в клетку и пастельные
  function bunting(c, L, depth) {
    const y0 = L.y0 + 24, span = 400;
    const cols = [C.cherry, C.lemon, C.mint, C.berry, C.apricot];
    let k = 0;
    for (let x = Math.floor(L.x0 / span) * span; x < L.x1; x += span) {
      const sag = depth * 0.62;
      const at = (t) => [x + span * t, y0 + 4 * sag * t * (1 - t)];
      c.beginPath(); c.moveTo(x, y0); c.quadraticCurveTo(x + span / 2, y0 + 2 * sag, x + span, y0);
      c.lineWidth = 2; c.strokeStyle = C.ink; c.stroke();
      circle(c, x, y0, 4); c.fillStyle = C.ink; c.fill();
      for (let i = 1; i < 8; i++) {
        const t = i / 8, [fx, fy] = at(t), h = Math.min(34, depth * 0.55);
        const flag = () => { c.beginPath(); c.moveTo(fx - 13, fy - 1); c.lineTo(fx + 13, fy + 1); c.lineTo(fx, fy + h); c.closePath(); };
        shade(c, flag, 4, 4);
        if ((i + k) % 4 === 0) { c.save(); flag(); c.clip(); gingham(c, fx - 14, fy - 2, fx + 14, fy + h, 6, C.cloth); c.restore(); flag(); ink(c, 1.8); }
        else { flag(); fillInk(c, cols[(i + k) % cols.length], 1.8); }
      }
      k += 3;
    }
  }

  // ---------------- Новый год ----------------
  function fir(c, x, y, h, snow) {          // x, y — низ ствола
    c.fillStyle = '#C9A27E'; c.fillRect(x - h * 0.05, y - h * 0.14, h * 0.1, h * 0.14);
    for (let i = 0; i < 3; i++) {
      const w = h * (0.32 - i * 0.075), b = y - h * (0.1 + i * 0.25), t = b - h * 0.4;
      c.beginPath(); c.moveTo(x, t); c.lineTo(x + w, b); c.quadraticCurveTo(x, b + h * 0.07, x - w, b); c.closePath();
      c.fillStyle = i % 2 ? '#9CCB8F' : '#8ABF80'; c.fill(); ink(c, 1.8);
      if (snow) { c.beginPath(); c.moveTo(x, t); c.lineTo(x + w * 0.42, t + h * 0.17); c.lineTo(x + w * 0.12, t + h * 0.14); c.lineTo(x - w * 0.14, t + h * 0.19); c.lineTo(x - w * 0.42, t + h * 0.17); c.closePath(); c.fillStyle = '#FFFFFF'; c.fill(); }
    }
  }
  function star(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.48 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    c.closePath(); fillInk(c, '#FFD86B', 1.6);
  }
  function pottedFir(c, x, y, h) {
    fir(c, x, y - 16, h, false);
    [[-0.12, 0.28, C.cherry], [0.13, 0.36, C.lemon], [-0.06, 0.52, C.berry], [0.07, 0.68, C.cherry]].forEach((b) => { circle(c, x + b[0] * h, y - 16 - b[1] * h, 3.6); fillInk(c, b[2], 1.2); });
    star(c, x, y - 16 - h * 1.0, 8);
    const pot = () => { c.beginPath(); c.moveTo(x - 15, y - 20); c.lineTo(x + 15, y - 20); c.lineTo(x + 11, y); c.lineTo(x - 11, y); c.closePath(); };
    shade(c, pot, 4, 4); pot(); fillInk(c, '#E99AA0', 2);
    rr(c, x - 17, y - 23, 34, 7, 3); fillInk(c, C.paper, 1.8);
  }
  function paperFlake(c, x, y, r) {         // вырезанная из бумаги снежинка на нитке
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, y - r); c.lineWidth = 1.5; c.strokeStyle = C.inkSoft; c.stroke();
    const path = () => {
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + 0.1, ca = Math.cos(a), sa = Math.sin(a);
        c.moveTo(x, y); c.lineTo(x + ca * r, y + sa * r);
        for (const q of [0.5, 0.75]) for (const d of [-0.9, 0.9]) { const l = r * (q === 0.5 ? 0.34 : 0.24); c.moveTo(x + ca * r * q, y + sa * r * q); c.lineTo(x + ca * r * q + Math.cos(a + d) * l, y + sa * r * q + Math.sin(a + d) * l); }
      }
    };
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); path(); c.lineWidth = 9; c.strokeStyle = C.ink; c.stroke();
    c.beginPath(); path(); c.lineWidth = 5; c.strokeStyle = '#FFFFFF'; c.stroke();
    circle(c, x, y, r * 0.2); c.fillStyle = '#CFE3F3'; c.fill();
  }
  function stocking(c, x, y, col) {
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 10); ink(c, 2);
    const leg = () => { c.beginPath(); c.moveTo(x - 13, y + 14); c.lineTo(x + 13, y + 14); c.lineTo(x + 13, y + 46); c.quadraticCurveTo(x + 14, y + 66, x - 6, y + 66); c.quadraticCurveTo(x - 30, y + 68, x - 28, y + 54); c.quadraticCurveTo(x - 14, y + 50, x - 13, y + 38); c.closePath(); };
    shade(c, leg, 5, 5); leg(); fillInk(c, col, 2);
    rr(c, x - 17, y + 8, 34, 14, 5); fillInk(c, C.paper, 2);
  }
  // отрывной календарь: сколько дней осталось
  function calendar(c, x, y, a) {
    const W = 136, H = 130, d = new Date(), next = d.getMonth() === 11;
    const year = d.getFullYear() + (next ? 1 : 0);
    const left = next ? Math.round((new Date(year, 0, 1) - new Date(d.getFullYear(), 11, d.getDate())) / 864e5) : 0;
    c.save(); c.translate(x, y); c.rotate(a);
    shade(c, () => rr(c, -W / 2, -H / 2, W, H, 6), 6, 6);
    rr(c, -W / 2, -H / 2, W, H, 6); fillInk(c, '#FFFFFF', 2.2);
    rr(c, -W / 2, -H / 2, W, 30, [6, 6, 0, 0]); fillInk(c, C.cherry, 2.2);
    for (const q of [-36, 36]) { circle(c, q, -H / 2 + 3, 5); fillInk(c, C.metal, 1.6); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#FFFFFF';
    c.font = '15px Pangolin, cursive'; c.fillText(next ? 'до Нового года' : 'с Новым годом!', 0, -H / 2 + 17);
    c.fillStyle = 'rgba(43,26,61,0.72)';
    c.font = (next ? 56 : 40) + 'px "Dela Gothic One", sans-serif'; c.fillText(next ? left : year, 0, next ? 8 : 14);
    if (next) { const m = left % 100, n = left % 10; c.font = '18px Pangolin, cursive'; c.fillText(m > 10 && m < 20 ? 'дней' : n === 1 ? 'день' : n > 1 && n < 5 ? 'дня' : 'дней', 0, 48); }
    c.restore();
  }
  // гирлянда: точки лампочек — в координатах мира, в меню они мигают (drawLive)
  const BULB = ['#FF8FA8', '#FFD86B', '#8FD9C6', '#A9B4F5', '#FFB27A'];
  const SWAGS = [[40, 250, 164, 250, 26, 5], [164, 250, 288, 250, 26, 5], [288, 250, 404, 250, 26, 5],
    [588, 66, 729, 66, 24, 5], [729, 66, 871, 66, 24, 5], [871, 66, 1012, 66, 24, 5],
    [1040, 34, 1196, 250, 60, 8], [1196, 250, 1320, 250, 26, 5], [1320, 250, 1444, 250, 26, 5], [1444, 250, 1560, 250, 26, 5]];
  const bulbs = [];
  SWAGS.forEach((w) => {
    for (let i = 1; i <= w[5]; i++) {
      const t = (i - 0.5) / w[5], u = 1 - t, mx = (w[0] + w[2]) / 2, my = (w[1] + w[3]) / 2 + w[4] * 1.4;
      bulbs.push({ x: u * u * w[0] + 2 * u * t * mx + t * t * w[2], y: u * u * w[1] + 2 * u * t * my + t * t * w[3] + 9, c: BULB[bulbs.length % BULB.length] });
    }
  });
  function newYear(c) {
    paperFlake(c, 1072, 170, 28); paperFlake(c, 1142, 78, 24);
    stocking(c, 1226, 252, '#EC9A9C'); stocking(c, 1282, 252, '#A8DCCD');
    c.beginPath();
    SWAGS.forEach((w) => { c.moveTo(w[0], w[1]); c.quadraticCurveTo((w[0] + w[2]) / 2, (w[1] + w[3]) / 2 + w[4] * 1.4, w[2], w[3]); });
    c.lineWidth = 2.6; c.strokeStyle = '#7FA98A'; c.stroke();
    bulbs.forEach((b) => { c.beginPath(); c.ellipse(b.x, b.y, 5.5, 8, 0, 0, Math.PI * 2); fillInk(c, b.c, 1.5); });
    calendar(c, 498, 148, -0.04);
  }
  // меню и лобби: лампочки перемигиваются, за окном идёт снег (в играх этого нет — берегём кадры)
  function drawLive(c, t) {
    if (BACKDROP.season !== 'ny') return;
    c.save();
    for (let i = 0; i < bulbs.length; i++) {
      const k = Math.sin(t * 2.6 + i * 2.1); if (k < 0) continue;
      const b = bulbs[i];
      c.globalAlpha = 0.28 * k; c.fillStyle = b.c; circle(c, b.x, b.y, 17); c.fill();
      c.globalAlpha = k; c.fillStyle = '#FFF6D8'; c.beginPath(); c.ellipse(b.x, b.y, 3, 5, 0, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 0.95; c.fillStyle = '#FFFFFF';
    c.beginPath(); c.rect(706, 100, 89, 48); c.rect(805, 100, 89, 48); c.rect(706, 160, 89, 98); c.rect(805, 160, 89, 98); c.clip();
    c.beginPath();
    for (let i = 0; i < 30; i++) {
      const v = 16 + hash(i, 5) * 20, y = 96 + ((hash(i, 9) * 170 + t * v) % 170), x = 700 + hash(i, 2) * 200 + Math.sin(t * 0.9 + i) * 9, r = 1.6 + hash(i, 4) * 2.2;
      c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2);
    }
    c.fill(); c.restore();
  }
  // в играх: гирлянда по верхнему краю экрана. Две готовые картинки (горят чётные / нечётные), на кадр — пара drawImage
  const GW = 1600, GH = 48, strips = [];
  let stripK = 0;
  function gameGarland(c, t) {
    if (BACKDROP.season !== 'ny') return;
    const m = c.getTransform(), k = Math.min(2, Math.max(0.5, Math.round(m.a * 4) / 4));
    if (k !== stripK) {
      stripK = k;
      for (let n = 0; n < 2; n++) {
        const cv = strips[n] || (strips[n] = document.createElement('canvas'));
        cv.width = GW * k; cv.height = GH * k;
        const g = cv.getContext('2d'); g.scale(k, k);
        g.beginPath();
        for (let i = 0; i < 8; i++) { g.moveTo(i * 200, -2); g.quadraticCurveTo(i * 200 + 100, 46, i * 200 + 200, -2); }
        g.lineWidth = 3; g.strokeStyle = '#5E9470'; g.stroke();
        for (let i = 0; i < 48; i++) {
          const u = (i % 6 + 0.5) / 6, x = Math.floor(i / 6) * 200 + u * 200, y = -2 + 96 * u * (1 - u) + 9, on = i % 2 === n, col = ['#FF5C7A', '#FFC93C', '#4ECDA4', '#5B7BFF', '#FF8A3D', '#B36BE8'][i % 6];
          if (on) { g.globalAlpha = 0.3; g.fillStyle = col; circle(g, x, y + 1, 14); g.fill(); g.globalAlpha = 1; }
          g.beginPath(); g.ellipse(x, y, 6, 8.5, 0, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = '#2B1A3D'; g.stroke();
          if (on) { g.fillStyle = '#FFF6D8'; g.beginPath(); g.ellipse(x - 0.5, y, 3, 5, 0, 0, Math.PI * 2); g.fill(); }
        }
      }
    }
    const y0 = -m.f / m.d, x0 = -m.e / m.a, x1 = x0 + c.canvas.width / m.a, im = strips[Math.floor(t * 1.4) & 1];
    for (let x = x0 < 0 ? -GW : 0; x < x1; x += GW) if (x + GW > x0) c.drawImage(im, x, y0, GW, GH);
  }
  // с 15 декабря по 14 января
  function isNewYear(d) { d = d || new Date(); const m = d.getMonth(), n = d.getDate(); return (m === 11 && n >= 15) || (m === 0 && n <= 14); }

  // ---------------- сборка ----------------
  function paint(c, w, h, k) {
    const S = Math.min(w / VW, h / VH);
    const OX = (w - VW * S) / 2, OY = (h - VH * S) / 2;
    c.setTransform(k * S, 0, 0, k * S, k * OX, k * OY);
    // видимая область окна в координатах мира
    const L = { x0: -OX / S, y0: -OY / S, x1: (w - OX) / S, y1: (h - OY) / S };

    drawWall(c, L);
    drawTiles(c, L);

    // слева вверху: полка с банками и книжками
    shelf(c, 36, 236, 372);
    jar(c, 60, 236, 64, 90, C.cherry, C.cloth, '#E06C78');
    jar(c, 136, 236, 52, 66, C.apricot, 'rgba(120,170,220,0.45)', '#EFA060');
    jar(c, 200, 236, 70, 108, C.mint, 'rgba(140,200,120,0.45)', '#7CC3AE');
    books(c, 290, 236);
    utensils(c, 72, 318, 288);
    recipeCard(c, 166, 516, -0.05);

    // справа вверху: полка с чайником и банками
    shelf(c, 1192, 236, 372);
    teapot(c, 1262, 236);
    jar(c, 1350, 236, 54, 74, C.lemon, 'rgba(120,170,220,0.45)', '#E8C24A');
    jar(c, 1416, 236, 66, 100, C.berry, C.cloth, '#8E8BD6');
    jar(c, 1494, 236, 50, 62, C.plum, 'rgba(140,200,120,0.45)', '#B07FCB');
    clock(c, 1418, 386, 56);
    kidDrawing(c, 1300, 516, 0.06);

    // посередине вверху: окно с занавесками
    drawWindow(c);

    if (BACKDROP.season === 'ny') newYear(c);

    // поле сверху на «квадратных» экранах (4:3, 16:10) — гирлянда флажков
    const ey = OY / S;
    if (ey > 56) bunting(c, L, Math.min(ey - 24, 70));

    // поля на широких экранах
    const ex = OX / S;
    if (ex > 110) {
      const s = Math.min(1.2, ex / 170);
      const lx = -ex / 2, rx = VW + ex / 2;
      hangingPlant(c, lx, L.y0, 170, s);
      hangingPlant(c, rx, L.y0, 120, s * 0.9);
      const ps = Math.min(1, s);
      framedPic(c, lx, 500, ps, 0);
      framedPic(c, rx, 470, ps, 1);
    }

    // лёгкая «дымка» цвета стены: фон отступает на задний план, персонажи читаются ярче
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = 'rgba(251,231,207,0.14)';
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  }

  function render(w, h, dpr) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const d = dpr || window.devicePixelRatio || 1;
    const k = Math.min(d, 2, MAX_W / w);
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * k));
    cv.height = Math.max(1, Math.round(h * k));
    const c = cv.getContext('2d');
    paint(c, w, h, k);
    return cv;
  }

  // ---------------- подключение к элементу ----------------
  let target = null, url = null, gen = 0, timer = 0, lastKey = '';
  function refresh(force) {
    if (!target) return;
    const w = window.innerWidth, h = window.innerHeight, d = window.devicePixelRatio || 1;
    const key = w + 'x' + h + '@' + d + (BACKDROP.season || '') + new Date().getDate();
    if (!force && key === lastKey) return;
    lastKey = key;
    const my = ++gen;
    const t0 = performance.now();
    const cv = render(w, h, d);
    BACKDROP.lastMs = performance.now() - t0;
    const set = (u, isBlob) => {
      // сначала декодируем картинку, потом меняем фон — без белой вспышки при resize
      const img = new Image();
      img.onload = img.onerror = () => {
        if (my !== gen) { if (isBlob) URL.revokeObjectURL(u); return; }
        target.style.backgroundImage = 'url("' + u + '")';
        const old = url; url = isBlob ? u : null;
        if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
      };
      img.src = u;
    };
    if (cv.toBlob) cv.toBlob((b) => { if (b) set(URL.createObjectURL(b), true); else set(cv.toDataURL('image/png'), false); }, 'image/png');
    else set(cv.toDataURL('image/png'), false);
  }

  function apply(el) {
    target = el || document.body;
    target.classList.remove('gingham');
    const st = target.style;
    st.backgroundColor = C.wall;
    st.backgroundRepeat = 'no-repeat';
    st.backgroundPosition = 'center center';
    st.backgroundSize = '100% 100%';
    st.backgroundAttachment = 'fixed';
    if (!apply.bound) {
      apply.bound = true;
      window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => refresh(false), 150); });
    }
    refresh(true);
  }

  const BACKDROP = {
    apply, render, refresh: () => refresh(true), lastMs: 0, colors: C, season: null, isNewYear, drawLive, gameGarland, drawEvening, isEvening, hour: null,
    redraw() { refresh(true); },
    setSeason(s) { s = s || null; if (s === BACKDROP.season) return; BACKDROP.season = s; refresh(true); if (s && document.fonts) Promise.all([document.fonts.load('40px "Dela Gothic One"', '1'), document.fonts.load('18px Pangolin', 'д')]).then(() => refresh(true), () => {}); },
  };
  window.BACKDROP = BACKDROP;
})();
