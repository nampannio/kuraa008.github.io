/* Мини-игра «Вишнёвый футбол»: две команды желе гоняют вишню по столу.
   Ворота — банки с джемом, лежащие на боку по краям стола. Вишня в чужой банке — гол. */
ZH.registerGame({
  id: 'cherryball',
  name: 'Вишнёвый футбол',
  goal: 'Закати вишню в банку соперников! Твоя команда — по цвету кружка под ногами. Больше голов — победа всей команде.',
  controls: 'Джойстик — бег, «Прыжок», «Толчок» — сильный удар по вишне (джойстик вверх — навесом)',
  pad: { layout: 'move', a: 'Прыжок', b: 'Толчок' },
  time: 75,
  team: true,                 // очки за место команды (5 победителям, 2 проигравшим, ничья — по 3), а не «5-е место» всей проигравшей четвёрке

  create(G) {
    const FLOOR = 800;
    const JAR_W = 200, JAR_H = 212;          // банка лежит на боку, горлышком к полю
    const GOAL_DEPTH = 182;                  // вишня глубже этого — гол
    const BALL_R = 30;
    const BALL_TAG = { ball: true, bot: true, name: 'вишня' };   // bot:true — чтобы не слать вибрацию
    const TEAMS = [
      { name: 'Клубничные', color: '#D7263D', light: '#FF6F91', home: 'L' },
      { name: 'Черничные', color: '#4D6BFE', light: '#5BC0EB', home: 'R' },
    ];

    const score = [0, 0];
    const members = [[], []];
    let ball = null;
    let ballRot = 0;
    let ballPrevVy = 0;
    let lastTouch = null;
    let heatSaidT = 0;
    let pause = 0;          // пауза после гола
    let goalShow = null;    // { team, own, t }
    let shownScore = [0, 0];
    let jarWobble = [0, 0];
    let stuckT = 0;
    let heatT = 0;          // таймер «вишню понесло»: к концу матча вишня разгоняется

    function addBall(x, y, vx) {
      ball = G.w.addBody({ x, y, r: BALL_R, mass: 0.45, restitution: 0.72, drag: 0.7, tag: BALL_TAG, vx: vx || 0 });
      ball.px = x; ball.py = y;
      lastTouch = null;
    }

    // команда атакует: 0 — вправо, 1 — влево
    const atkDir = (team) => (team === 0 ? 1 : -1);
    const ownGoalX = (team) => (team === 0 ? JAR_W : 1600 - JAR_W);

    function splitTeams() {
      const humans = G.players.filter((p) => !p.bot);
      const bots = G.players.filter((p) => p.bot);
      humans.forEach((p, i) => { p.data.team = i % 2; members[i % 2].push(p); });
      for (const p of bots) {
        const t = members[0].length <= members[1].length ? 0 : 1;
        p.data.team = t; members[t].push(p);
      }
    }

    function goal(jar) {
      // jar: 0 — левая банка (её защищают Клубничные), 1 — правая
      const team = jar === 0 ? 1 : 0;           // кто забил
      score[team]++;
      const own = !!(lastTouch && lastTouch.data.team !== team);
      if (lastTouch && !own && lastTouch.body) G.addScore(lastTouch, 1, lastTouch.body.x, lastTouch.body.y - 110);
      const gx = jar === 0 ? JAR_W - 40 : 1600 - JAR_W + 40;
      const gy = FLOOR - 70;
      G.burst('drops', gx, gy, { color: '#B81D35', n: 34, power: 1 });
      G.burst('drops', gx, gy, { color: '#D7263D', n: 16, power: 0.8 });
      G.burst('confetti', 800, -10, { n: 60, power: 1, colors: [TEAMS[team].color, TEAMS[team].light, '#FFFFFF', '#FFE14D'] });
      G.burst('ring', gx, FLOOR, { color: TEAMS[team].light, radius: 160 });
      G.sfx('goal', { vol: 0.9 });
      G.sfx('splat', { vol: 0.7, pitch: 0.7 });
      G.shake(12);
      jarWobble[jar] = 1;
      for (const p of members[team]) { G.buzz(p, 160); if (p.jelly && p.jelly.celebrate) p.jelly.celebrate(); }
      for (const p of members[1 - team]) if (p.jelly) p.jelly.poke(0, 1, 0.65);
      goalShow = { team, own, t: 0, who: lastTouch && !own ? lastTouch.name : '' };
      G.w.removeBody(ball);
      ball = null;
      pause = 1.8;
    }

    function touch(p) { if (p && !p.out && p.data.team != null) lastTouch = p; }

    // хуки столкновений: удар «Толчком» по вишне
    G.onHit = (pa, pb) => {
      if (!ball) return;
      let pl = null;
      if (pa === BALL_TAG && pb && pb.body) pl = pb;
      else if (pb === BALL_TAG && pa && pa.body) pl = pa;
      if (!pl) return;
      touch(pl);
      const b = pl.body;
      if (b.pushing && b.pushHit && b.pushHit.indexOf(ball) >= 0 && pl.data.kick !== b.pushHit) {
        pl.data.kick = b.pushHit;
        const dx = b.pushDirX || (ball.x > b.x ? 1 : -1);
        const up = pl.inp.y < -0.4, down = pl.inp.y > 0.4;
        ball.vx = Math.sign(dx || 1) * (up ? 1150 : 1550) * (1 + Math.min(0.25, G.time / 75 * 0.25));   // к концу удар сильнее
        ball.vy = up ? -1300 : down ? -160 : -560;
        G.burst('stars', ball.x, ball.y, { n: 6, power: 0.9, angle: dx > 0 ? 0 : Math.PI });
        G.sfx('pop', { vol: 0.8, pitch: 0.75 });
        G.shake(4);
        G.buzz(pl, 60);
      }
    };

    function drawFeetMark(ctx, p) {
      if (!p.jelly || p.out) return;
      const t = TEAMS[p.data.team || 0];
      const x = p.jelly.x, y = FLOOR;
      const air = p.body ? Math.max(0, Math.min(1, (FLOOR - (p.body.y + p.body.r)) / 300)) : 0;
      const w = 62 * (1 - air * 0.4);
      ctx.beginPath(); ctx.ellipse(x, y + 2, w, 15 * (1 - air * 0.4), 0, 0, Math.PI * 2);
      ctx.fillStyle = t.color; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
    }

    return {
      start() {
        G.world({ walls: true, floorY: FLOOR });
        G.w.addSolid({ x: -400, y: FLOOR, w: 2400, h: 200, kind: 'solid', tag: 'table' });
        G.w.addSolid({ x: -400, y: -400, w: 2400, h: 440, kind: 'solid', tag: 'ceil' });
        // верхние стенки банок
        G.w.addSolid({ x: 0, y: FLOOR - JAR_H, w: JAR_W, h: 24, kind: 'solid', tag: 'jartop' });
        G.w.addSolid({ x: 1600 - JAR_W, y: FLOOR - JAR_H, w: JAR_W, h: 24, kind: 'solid', tag: 'jartop' });
        splitTeams();
        for (let t = 0; t < 2; t++) {
          const m = members[t];
          m.forEach((p, i) => {
            const k = (i + 1) / (m.length + 1);
            const x = t === 0 ? 300 + k * 420 : 1300 - k * 420;
            G.spawn(p, x, FLOOR - 200 - (i % 2) * 40, { runSpeed: 560, pushSpeed: 820, pushCooldown: 0.55 });
            p.data.homeX = x;
            if (p.ctrl) p.ctrl.facing = atkDir(t);
          });
        }
        addBall(800, 260, 0);
        G.status('');
      },

      idle(dt) {
        G.step(dt);
        if (goalShow) goalShow.t += dt;
        for (let i = 0; i < 2; i++) jarWobble[i] = Math.max(0, jarWobble[i] - dt * 1.5);
        if (ball) ballRot += ball.vx * dt / BALL_R;
      },

      update(dt) {
        G.step(dt);
        for (let i = 0; i < 2; i++) { jarWobble[i] = Math.max(0, jarWobble[i] - dt * 1.5); shownScore[i] += (score[i] - shownScore[i]) * Math.min(1, dt * 6); }
        if (goalShow) { goalShow.t += dt; if (goalShow.t > 2.2) goalShow = null; }

        // банка скользкая: желе не могут засесть в ней вратарём
        for (const p of G.players) {
          const b = p.body;
          if (!b || p.out) continue;
          // (раньше скорость лишь подталкивали, а тормоз контроллера гасил толчок — стоящий без дела игрок оставался вратарём)
          if (b.x < JAR_W - 30 && b.y > FLOOR - JAR_H) b.vx = Math.max(b.vx, 420);
          if (b.x > 1600 - JAR_W + 30 && b.y > FLOOR - JAR_H) b.vx = Math.min(b.vx, -420);
          // стеклянный бок банки скользкий — на нём не устоять
          if (b.ground && b.ground.tag === 'jartop') b.x += (b.x < 800 ? 1 : -1) * 260 * dt;
          if (p.jelly && ball) p.jelly.lookAt(ball.x, ball.y);
        }

        if (pause > 0) {
          pause -= dt;
          if (pause <= 0) {
            addBall(800, 200, G.rand(-90, 90));
            G.sfx('plop', { vol: 0.6 });
            G.burst('ring', 800, FLOOR, { color: '#FFE9A8', radius: 70 });
          }
          return;
        }
        if (!ball) return;

        ballRot += ball.vx * dt / BALL_R;
        // подскок вишни
        if (ballPrevVy > 380 && ball.vy < 50) G.sfx('plop', { vol: Math.min(0.5, ballPrevVy / 2400), pitch: 1.3 });
        ballPrevVy = ball.vy;
        // кто касается вишни
        for (const p of G.players) {
          const b = p.body;
          if (!b || p.out) continue;
          const dx = ball.x - b.x, dy = ball.y - b.y, rr = b.r + BALL_R + 6;
          if (dx * dx + dy * dy < rr * rr) touch(p);
        }
        // вишня на банке — скатывается на поле
        if (ball.ground && ball.ground.tag === 'jartop') ball.vx = (ball.x < 800 ? 1 : -1) * Math.max(320, Math.abs(ball.vx));
        // вишня застряла (зажали или лежит без дела) — подпрыгивает к центру
        const sp = Math.abs(ball.vx) + Math.abs(ball.vy);
        stuckT = sp < 60 ? stuckT + dt : 0;
        if (stuckT > 2.5) {
          stuckT = 0;
          ball.vy = -1100; ball.vx = (800 - ball.x) * 0.9;
          G.sfx('boing', { vol: 0.5, pitch: 1.4 });
          G.burst('dust', ball.x, ball.y + BALL_R, { n: 6, power: 0.6 });
        }
        // гол
        // вишню разгоняет, пока счёт маленький: через 6-11 с — рывок к одной из банок
        heatT += dt;
        const lowScore = score[0] + score[1] < 1 + G.time / 25;
        if (G.time > 18 && heatT > (lowScore ? 6 : 11)) {
          heatT = 0;
          const dir = Math.random() < 0.5 ? -1 : 1;
          ball.vx = dir * G.rand(1100, 1400); ball.vy = -G.rand(500, 800);
          G.sfx('boing', { vol: 0.6, pitch: 1.1 }); G.shake(3);
          G.burst('stars', ball.x, ball.y, { n: 8, power: 0.8, angle: dir > 0 ? 0 : Math.PI });
          G.status('Вишню понесло!');
          heatSaidT = 2;
        }
        // подсказка не висит до конца раунда (раньше оставалась и на экране итогов)
        if (heatSaidT > 0 && (heatSaidT -= dt) <= 0 && G.statusText === 'Вишню понесло!') G.status('');
        if (ball.y > FLOOR - JAR_H + 20) {
          if (ball.x < GOAL_DEPTH) goal(0);
          else if (ball.x > 1600 - GOAL_DEPTH) goal(1);
        }
      },

      timeUp() {
        const A = members[0], B = members[1];
        if (score[0] > score[1]) G.finish([A, B]);
        else if (score[1] > score[0]) G.finish([B, A]);
        else G.finish([G.players.slice()]);
      },

      // боты: ближайший к вишне бот команды атакует, остальные держат середину и защищают банку
      bot(p, dt) {
        const b = p.body;
        if (!b) return;
        const d = p.data, L = G.level;
        const team = d.team || 0, atk = atkDir(team), own = ownGoalX(team);
        d.think = (d.think || 0) - dt;
        if (d.hold > 0) d.hold -= dt;
        if (d.kickCd > 0) d.kickCd -= dt;
        if (d.think <= 0) {
          d.think = 0.08 + (1 - L) * 0.3 + Math.random() * 0.06;
          d.noise = (Math.random() - 0.5) * (1 - L) * 140;
          if (d.lane == null) {
            const m = members[team], k = m.indexOf(p);
            d.lane = (G.players.length > 4 ? (k - (m.length - 1) / 2) * 190 + G.rand(-30, 30) : G.rand(-120, 60)) * atk;
          }
          // роль
          const bots = members[team].filter((q) => (q.bot || q.offline) && q.body && !q.out);
          if (!ball) d.role = 'home';
          else {
            let near = null, nd = 1e9;
            for (const q of bots) { const dd = Math.abs(q.body.x - ball.x) + Math.abs(q.body.y - ball.y) * 0.5; if (dd < nd) { nd = dd; near = q; } }
            if (near === p) d.role = 'atk';
            else {
              let back = null, bd = 1e9;
              for (const q of bots) { if (q === near) continue; const dd = Math.abs(q.body.x - own); if (dd < bd) { bd = dd; back = q; } }
              d.role = back === p ? 'def' : 'mid';
            }
          }
        }

        let tx = d.homeX || 800;
        let want = false;
        p.inp.b = false; p.inp.y = 0;
        if (ball && d.role !== 'home') {
          // дальний прогноз вредил: сильные забегали не с той стороны и забивали себе чаще слабых
          const look = 0.06;
          const bx = ball.x + ball.vx * look, by = ball.y;
          const danger = Math.abs(bx - own) < 480;     // вишня у нашей банки
          let role = d.role;
          if (role === 'def' && danger) role = 'atk';
          if (role === 'atk') {
            const ahead = (b.x - bx) * atk > -12;      // стою между вишней и чужой банкой — надо обежать
            if (ahead) {
              tx = bx - atk * (b.r + BALL_R + 70);
              if (Math.abs(b.x - bx) < 150 && by > FLOOR - 140) want = true;     // перепрыгнуть вишню
            } else {
              tx = bx - atk * (b.r + BALL_R - 6);
              const dist = Math.abs(b.x - bx);
              if (dist < 150 && Math.abs(by - b.y) < 100 && !(d.kickCd > 0) && Math.random() < 0.25 + L * 0.6) {
                p.inp.x = atk; p.inp.b = true;
                // соперник прямо впереди — навесом через него; издалека тоже иногда навесом
                let blocked = false;
                for (const o of G.players) {
                  if (o.out || !o.body || o.data.team === team) continue;
                  const ahead2 = (o.body.x - b.x) * atk;
                  if (ahead2 > 0 && ahead2 < 340 && Math.abs(o.body.y - b.y) < 130) blocked = true;
                }
                const far = Math.abs(1600 - own - b.x) > 650;
                if ((blocked && Math.random() < 0.45 + L * 0.5) || (far && Math.random() < 0.25)) p.inp.y = -1;
                // слабые иногда бьют не туда
                if (Math.random() < (1 - L) * 0.18) p.inp.x = -atk;
                d.kickCd = 0.45 + (1 - L) * 0.9;
                return;
              }
            }
            // нарочно головой не играют: толпой держали вишню в воздухе, и голов почти не было
          } else if (role === 'def') {
            // своя половина — у банки; вишня у соперников — выходим к центру
            const ourHalf = (bx - 800) * atk < 0;
            tx = ourHalf ? own + atk * (190 + L * 80) + (bx - own) * 0.15 : own + atk * 420;
          } else {
            // полузащита: держится позади атаки, не лезет в кучу
            tx = own + (bx - own) * 0.5 + d.lane;
          }
          tx += d.noise * (d.role === 'atk' ? 0.25 : 1);
          // стою на вишне — слезаю
          if (b.groundBody === ball) { tx = b.x + atk * 100; }
        }
        tx = G.clamp(tx, JAR_W + 40, 1600 - JAR_W - 40);
        const dx = tx - b.x;
        p.inp.x = Math.abs(dx) < 16 ? 0 : G.clamp(dx / 70, -1, 1) * (0.7 + 0.3 * L);
        // впереди кто-то мешает — иногда перепрыгнуть
        if (Math.abs(dx) > 120) {
          for (const o of G.players) {
            if (o === p || o.out || !o.body) continue;
            if (Math.abs(o.body.y - b.y) < 40 && (o.body.x - b.x) * Math.sign(dx) > 0 && Math.abs(o.body.x - b.x) < 110 && Math.random() < dt * 4) want = true;
          }
        }
        if (want && !p.inp.a && b.grounded) { p.inp.a = true; d.hold = 0.35 + L * 0.1; }
        else if (p.inp.a && d.hold <= 0) p.inp.a = false;
      },

      draw(ctx) {
        G.draw.table(ctx, FLOOR);
        drawMidline(ctx);
        drawJar(ctx, 0);
        drawJar(ctx, 1);
        for (const p of G.players) drawFeetMark(ctx, p);
        if (ball) drawBallShadow(ctx);
        // после гола забившие радуются, пропустившие вздыхают (реплика над головой ~1.6 с)
        const cheer = goalShow && goalShow.t < 1.6 ? goalShow : null;
        for (const p of G.players) {
          if (p.out || !p.jelly) continue;
          let emote = null;
          if (cheer && p.data.team != null) {
            if (p.data.team === cheer.team) emote = cheer.own ? 'Спасибо!' : (G.players.indexOf(p) % 2 ? 'Гол!' : 'Ура!');
            else emote = cheer.own ? 'Ой-ой…' : 'Эх…';
          }
          G.drawJelly(ctx, p, { emote });
        }
        if (ball) drawCherry(ctx);
        drawJarFront(ctx, 0);
        drawJarFront(ctx, 1);
        drawScoreboard(ctx);
        if (goalShow) drawGoal(ctx);
      },
    };

    /* ---------------- рисование ---------------- */
    function drawMidline(ctx) {
      // зубочистка с флажком посередине стола
      ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(800, FLOOR + 2); ctx.lineTo(800, FLOOR - 90); ctx.stroke();
      ctx.strokeStyle = '#F6D39A'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(800, FLOOR - 90); ctx.lineTo(842, FLOOR - 78); ctx.lineTo(800, FLOOR - 64); ctx.closePath();
      ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
      ctx.setLineDash([14, 12]); ctx.strokeStyle = 'rgba(43,26,61,0.25)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(800, FLOOR + 8); ctx.lineTo(800, FLOOR + 24); ctx.stroke();
      ctx.setLineDash([]);
    }

    function jarGeom(jar) {
      const x0 = jar === 0 ? 0 : 1600 - JAR_W;
      return { x0, x1: x0 + JAR_W, y0: FLOOR - JAR_H, y1: FLOOR, mouth: jar === 0 ? x0 + JAR_W : x0, back: jar === 0 ? x0 : x0 + JAR_W };
    }

    // задняя часть банки: стекло и джем внутри
    function drawJar(ctx, jar) {
      const g = jarGeom(jar);
      const wob = Math.sin(G.time * 30) * jarWobble[jar] * 6;
      ctx.save();
      ctx.translate(0, wob * 0.3);
      // тень
      ctx.fillStyle = 'rgba(43,26,61,0.22)';
      G.draw.rr(ctx, g.x0 + 8, g.y0 + 10, JAR_W, JAR_H, 26); ctx.fill();
      // стекло (сзади)
      G.draw.rr(ctx, g.x0, g.y0, JAR_W, JAR_H, 26);
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
      // джем на дне (банка лежит на боку — джем у стола)
      ctx.save();
      G.draw.rr(ctx, g.x0, g.y0, JAR_W, JAR_H, 26); ctx.clip();
      ctx.beginPath();
      ctx.moveTo(g.x0 - 10, FLOOR);
      for (let x = g.x0 - 10; x <= g.x1 + 10; x += 12) ctx.lineTo(x, FLOOR - 52 + Math.sin(x * 0.06 + G.time * 2) * 3 - jarWobble[jar] * 14 * Math.sin(x * 0.1 + G.time * 20));
      ctx.lineTo(g.x1 + 10, FLOOR + 10); ctx.lineTo(g.x0 - 10, FLOOR + 10); ctx.closePath();
      ctx.fillStyle = '#B81D35'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
      ctx.restore();
      ctx.restore();
    }

    // передняя часть банки: обводка, блик, горлышко, этикетка со счётом
    function drawJarFront(ctx, jar) {
      const g = jarGeom(jar), T = TEAMS[jar];
      const wob = Math.sin(G.time * 30) * jarWobble[jar] * 6;
      ctx.save();
      ctx.translate(0, wob * 0.3);
      G.draw.rr(ctx, g.x0, g.y0, JAR_W, JAR_H, 26);
      ctx.lineWidth = 5; ctx.strokeStyle = G.INK; ctx.stroke();
      // блик
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(g.x0 + 40, g.y0 + 22); ctx.lineTo(g.x1 - 50, g.y0 + 22); ctx.stroke();
      // горлышко (открыто к полю)
      const nx = jar === 0 ? g.mouth - 14 : g.mouth - 10;
      G.draw.rr(ctx, nx, g.y0 - 8, 24, JAR_H + 6, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = G.INK; ctx.stroke();
      // этикетка цвета команды-хозяйки и её счёт (цвет = команда, как на табло)
      const lx = g.x0 + JAR_W / 2 - 58 + (jar === 0 ? -8 : 8), ly = g.y0 + 46;
      ctx.save();
      ctx.translate(lx + 58, ly + 46); ctx.rotate(jar === 0 ? -0.04 : 0.04);
      G.draw.panel(ctx, -58, -46, 116, 92, { r: 10, fill: '#FFF8E7', lw: 4 });
      ctx.fillStyle = T.color; ctx.fillRect(-55, -43, 110, 18);
      ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.beginPath(); ctx.moveTo(-56, -25); ctx.lineTo(56, -25); ctx.stroke();
      G.draw.text(ctx, String(score[jar]), 0, 14, { size: 52, color: G.INK });
      ctx.restore();
      ctx.restore();
    }

    function drawBallShadow(ctx) {
      const h = Math.max(0, FLOOR - (ball.y + BALL_R));
      const k = Math.max(0.25, 1 - h / 500);
      ctx.fillStyle = 'rgba(43,26,61,0.25)';
      ctx.beginPath(); ctx.ellipse(ball.x, FLOOR + 2, BALL_R * 1.1 * k, 8 * k, 0, 0, Math.PI * 2); ctx.fill();
    }

    function drawCherry(ctx) {
      const q = G.w.lerp(ball);
      const x = q.x, y = q.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ballRot);
      // хвостик и листик
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -BALL_R + 4); ctx.quadraticCurveTo(6, -BALL_R - 22, 20, -BALL_R - 34);
      ctx.strokeStyle = G.INK; ctx.lineWidth = 8; ctx.stroke();
      ctx.strokeStyle = '#6B8E23'; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(28, -BALL_R - 30, 13, 7, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#8EDB4F'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
      // ягода
      ctx.beginPath(); ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
      ctx.fillStyle = '#C8102E'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-4, -BALL_R + 3); ctx.quadraticCurveTo(0, -BALL_R + 9, 4, -BALL_R + 3);
      ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
      // блик не крутится
      ctx.beginPath(); ctx.ellipse(x - 10, y - 10, 8, 5, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
    }

    function drawScoreboard(ctx) {
      const y = 150;
      for (let t = 0; t < 2; t++) {
        const T = TEAMS[t];
        const cx = t === 0 ? 800 - 150 : 800 + 150;
        ctx.save();
        ctx.translate(cx, y); ctx.rotate(t === 0 ? -0.03 : 0.03);
        G.draw.panel(ctx, -130, -40, 260, 80, { r: 18, fill: T.color, lw: 4 });
        ctx.font = '26px Pangolin, cursive';
        G.draw.text(ctx, T.name, -34, 0, { size: Math.min(26, 26 * 168 / ctx.measureText(T.name).width), font: 'hand', color: '#FFFFFF' });
        ctx.beginPath(); ctx.arc(88, 0, 30, 0, Math.PI * 2); ctx.fillStyle = '#FFF8E7'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
        G.draw.text(ctx, String(score[t]), 88, 2, { size: 36 * (goalShow && goalShow.team === t && goalShow.t < 0.5 ? 1.35 - goalShow.t * 0.7 : 1) });
        ctx.restore();
      }
      G.draw.text(ctx, ':', 800, y, { size: 44 });
    }

    function drawGoal(ctx) {
      const g = goalShow, T = TEAMS[g.team];
      const k = g.t < 0.35 ? G.ease(g.t / 0.35) : g.t > 1.8 ? Math.max(0, 1 - (g.t - 1.8) / 0.4) : 1;
      if (k <= 0) return;
      ctx.save();
      ctx.translate(800, 420); ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k); ctx.rotate(-0.05 + Math.sin(g.t * 12) * 0.02 * (1 - Math.min(1, g.t)));
      ctx.globalAlpha = Math.min(1, k * 1.5);
      G.draw.text(ctx, g.own ? 'Автогол!' : 'Гол!', 0, 0, { size: 150, color: T.color, outline: 16 });
      G.draw.text(ctx, g.own ? 'зато в счёт идёт: ' + T.name : (g.who ? 'забил ' + g.who : T.name), 0, 100, { size: 40, font: 'hand', color: '#FFFFFF', outline: 9 });
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  },
});
