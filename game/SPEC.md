# ЖЕЛЕЙКИ — техническая спецификация

Чистый HTML/CSS/JS без сборки и без npm. Глобальные объекты в `window`. Работает на GitHub Pages.
Связь — PeerJS 1.5.4 с CDN (`https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js`).
Шрифты: `https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Pangolin&display=swap`.
Весь текст интерфейса — на русском.

## Файлы и владельцы (чужие файлы НЕ трогать)
| Файл | Владелец |
|---|---|
| `DESIGN.md`, `SPEC.md`, `PLAN.md`, `css/kitchen.css`, `index.html`, `css/host.css`, `js/host.js` | Ведущий (арт-директор) |
| `js/physics.js`, `dev/physics.html` | Физик |
| `js/jelly.js`, `js/wardrobe.js`, `dev/jelly.html` | Художник персонажей |
| `js/net.js`, `dev/net.html` | Сетевик |
| `play.html`, `css/pad.css`, `js/pad.js` | Пульт |
| `js/sfx.js`, `dev/sfx.html` | Звуковик |

Порядок подключения скриптов: peerjs → `sfx.js` → `physics.js` → `wardrobe.js` → `jelly.js` → `fx.js` (только экран) → `net.js` → `host.js`/`pad.js`.

---

## js/wardrobe.js → `window.WARDROBE`
```js
WARDROBE.flavors   // [{id:'strawberry', name:'Клубника', color:'#FF4F79'}, ...] 12 штук из DESIGN.md
WARDROBE.categories // [{id:'flavor', name:'Вкус'}, {id:'shape', name:'Форма'}, {id:'eyes', name:'Глаза'},
                    //  {id:'mouth', name:'Рот'}, {id:'hat', name:'Шапка'}, {id:'acc', name:'Аксессуар'},
                    //  {id:'filling', name:'Начинка'}]
WARDROBE.items      // { shape:[{id,name}], eyes:[...], mouth:[...], hat:[...], acc:[...], filling:[...] }
                    // у hat/acc/filling первый пункт {id:'none', name:'Без …'}
WARDROBE.defaultLook()  // {flavor,shape,eyes,mouth,hat,acc,filling}
WARDROBE.randomLook()
WARDROBE.validateLook(obj) // вернуть корректный look: неизвестные/отсутствующие поля -> по умолчанию
```
Всё бесплатно, никаких замков. Минимум: 5 форм, 8 глаз, 8 ртов, 12 шапок, 10 аксессуаров, 6 начинок.

## js/jelly.js → `window.Jelly` (класс) и `window.JELLY` (помощники)
```js
const j = new Jelly(look, { r: 34 });   // r — радиус тела в px (как у физического тела)
j.setLook(look)
j.update(dt, { x, y, vx, vy, grounded, facing })  // каждый кадр: мягкое тело реагирует на движение
j.squash(amount)          // 0..1 — шлёпнулся (приземление), сплющить
j.poke(nx, ny, power)     // удар с направления (нормаль), power 0..1 — трясётся
j.draw(ctx, { name, alpha, emote, ready, scale })
   // рисует в точке, переданной в последнем update; name — бирка над головой,
   // emote — текст в облачке ('Ура!' и т.п.) или null, ready — мятная галочка у бирки
JELLY.drawPortrait(ctx, look, cx, cy, size, t)  // статичный портрет для иконок/гардероба; t — время для лёгкого дыхания
JELLY.drawItemIcon(ctx, category, itemId, look, cx, cy, size) // иконка вещи для сетки гардероба
```
Мягкое тело: 16–20 точек по кругу на пружинах к центру и к соседям, инерция от ускорения тела.
Рисует только в пределах r*1.6 вокруг центра (плюс бирка и облачко сверху).

## js/physics.js → `window.PHYS`
Мир в виртуальных единицах (поле 1600×900). Платформер вид сбоку; `topDown:true` — вид сверху без гравитации (на будущее).
```js
const world = new PHYS.World({ width:1600, height:900, gravity:2600, topDown:false, walls:true }); // walls: стены слева/справа и пол
const s = world.addSolid({ x, y, w, h, kind:'solid'|'oneway'|'bouncy', bounce:1400, tag })  // AABB
world.removeSolid(s)
const b = world.addBody({ x, y, r:34, mass:1, restitution:0.2, tag })   // круг
world.removeBody(b)
world.step(dt)   // внутри фиксированные подшаги 1/120
world.on('land',   (body, speed, solid) => {})   // приземление, speed — вертикальная скорость удара
world.on('hit',    (a, b, impulse, nx, ny) => {}) // столкновение двух тел
world.on('bounce', (body, solid) => {})           // батут
// поля тела: x,y,vx,vy,r,mass,grounded,ground(solid|null)
const c = new PHYS.Controller(body, world, { runSpeed:520, accel:4200, airAccel:2400, jumpSpeed:1050,
          coyote:0.1, buffer:0.12, pushSpeed:900, pushCooldown:0.7 });
c.update(dt, { x, y, jump, jumpPressed, push })  // ДО world.step; x,y -1..1; jump — держит; *Pressed/push — нажали в этом кадре
c.facing   // -1 | 1
c.state    // 'idle'|'run'|'jump'|'fall'|'push'
c.onJump = () => {}; c.onPush = () => {}
```
Высота прыжка зависит от удержания. oneway — проходишь снизу, спрыгнуть вниз: джойстик вниз + прыжок.
Толчок (push) — рывок по направлению джойстика (или взгляда), тела, в которые врезался во время рывка, отлетают сильнее.

## js/sfx.js → `window.SFX`
Только синтез WebAudio, без файлов.
```js
SFX.unlock()                 // вызвать на первом клике/касании
SFX.play(name, { vol, pitch }) // pitch 1 = как есть
SFX.volume = 0..1; SFX.muted = bool
SFX.music(on)                // лёгкая кухонная мелодия по кругу (маримба/щипки), тихо
```
Звуки: `pop` вход игрока, `boing` прыжок, `splat` тяжёлое приземление, `bump` столкновение, `whoosh` толчок,
`wobble` тряска, `blip` движение по меню, `select` выбор, `back` назад, `ready` готов, `unready`, `tick` отсчёт,
`fanfare` все готовы, `emote` облачко, `cloth` смена одежды.

## js/net.js → `window.NET`
```js
NET.PREFIX = 'zheleyki-v1-'
NET.makeCode()          // 4 буквы без I/O
NET.joinUrl(code)       // .../play.html?r=CODE рядом с текущей страницей
NET.loadProfile()       // {pid,name,look} из localStorage 'zheleyki-profile' (pid создаётся, если нет)
NET.saveProfile(p)

const host = NET.createHost({ maxPlayers:8, onOpen(code){}, onJoin(p, isNew){}, onLeave(p){}, onMessage(p, msg){}, onStatus(text, ok){} })
host.code; host.players  // Map pid -> {pid,name,look,online,joinedAt}
host.send(p, msg); host.broadcast(msg); host.vip()  // первый по времени входа из онлайн
host.kick(p)

const cl = NET.createClient({ code, profile, onWelcome(msg){}, onMessage(msg){}, onStatus(text, kind){}, onClose(reason){} })
   // kind: 'connecting'|'ok'|'lost'|'error'; reason: 'not-found'|'full'|'kicked'|'lost'
cl.send(msg); cl.close()
```
Внутри net.js: `hello`/`welcome`, пинг каждые 2 с, нет ответа 6 с → игрок offline (onLeave), удаление через 60 с,
переподключение с тем же pid возвращает того же игрока (onJoin(p,false)), клиент сам пробует переподключиться 3 раза.
Имя: обрезать до 14 символов. look: прогонять через `WARDROBE.validateLook`, если он есть.

## Протокол (JSON, поле `t`)
Телефон → экран:
- `hello {pid, name, look}` (делает net.js)
- `look {look}` — сменил одежду
- `in {x, y}` — джойстик, не чаще 30 раз/с, отпускание шлётся всегда
- `btn {b:'jump'|'push', d:true|false}`
- `emote {id}` — id из списка эмоций
- `ready {v:true|false}`
- `cmd {c:'start'}` | `cmd {c:'set', key, value}` — только от главного (VIP)
Экран → телефон:
- `welcome {pid, name}` (делает net.js)
- `screen {s, vip, ready, settings}` — s: `'title'|'lobby'|'settings'|'howto'|'oven'`
- `buzz {ms}` — вибрация
- `toast {text}`

Главный (VIP) управляет меню экрана своим пультом: джойстик вверх/вниз — выбор, «Прыжок» — ОК, «Толчок» — назад.
Экран сам переводит его `in`/`btn` в навигацию, когда открыт не лобби-экран.

Эмоции (id → текст в облачке): `hi` «Привет!», `lol` «Ха-ха», `oops` «Ой», `go` «Погнали!», `hmm` «Хм…», `love` «Обожаю», `boo` «Фу», `wait` «Ждите!».

Настройки (`settings`): `{ rounds:3|5|7, bots:'auto'|0..7, botLevel:'easy'|'normal'|'hard', shake:true, sfx:0..1, music:true }`.

---

## Живость желеек (js/jelly.js, дополнение)
```js
j.lookAt(x, y)      // смотреть на точку в мировых координатах; j.lookAt(null) — снова смотрит по ходу движения/facing
j.spawn()           // появление ~0.6 с: из плоской лужицы вырастает с перелётом пружины, шапка и бирка «выпрыгивают» следом
j.celebrate()       // радость ~0.85 с: присел, подскок с оборотом, шлёп. Только картинка — физику не трогает
j.spawning, j.celebrating   // true, пока идёт анимация
```
Само по себе (без вызовов): моргание раз в 2–5 с (иногда двойное), случайные взгляды в покое, дыхание и покачивание,
дрожь на бегу, сильное вытягивание при отрыве, растекание при жёстком приземлении, рот открывается в прыжке и когда
показано облачко. `poke(…, p≥0.6)` → лицо «ой» ~0.5 с (p≥0.85 — глаза-крестики), `squash(≥0.55)` и средний толчок → зажмурился.
Все размеры (обводка, лицо, бирка, облачко, галочка) считаются от `r`; при r=48 шрифт бирки 24px, облачка ~27px в мире 1600×900.

## js/fx.js → `window.FX` (частицы; подключать после jelly.js)
```js
const fx = FX.create();          // fx.floorY = 820 по умолчанию — пол стола
fx.surfaces = [{ x, y, w }];     // необязательно: верх досок/полок, капли и посыпка ложатся и на них
fx.burst(kind, x, y, { n, power, color, colors, dir, angle, radius, flat, scale });
   // kind: 'drops'    капли желе цвета color, разлёт с гравитацией, шлёпаются лепёшкой и тают
   //       'dust'     мучная пыль при приземлении, dir -1|1 (0 — в обе стороны)
   //       'confetti' кондитерская посыпка (colors — свой набор), падает медленно, крутится, тает на полу
   //       'stars'    звёздочки при сильном ударе (angle — направление веером, иначе во все стороны)
   //       'ring'     круг-волна по столу (radius, flat — сплюснутость 0.35, color)
   //       'hearts'   сердечки вверх (эмоция love)
   // n — количество (есть разумное по умолчанию), power 0..1 — сила/скорость/размер, scale — размер (1 = под r=48)
fx.update(dt); fx.draw(ctx);     // ctx уже в мировых координатах
fx.count; fx.clear();            // не больше FX.MAX = 600 частиц, при переполнении старые заменяются
```

---

## Мини-игры (js/party.js → `ZH`, игры в js/games/*.js)
Файлы: `js/party.js` (Ведущий) — партия, общий API, заставки; `js/games/<id>.js` — одна игра = один файл;
`js/games/list.js` — список файлов игр (добавить строку `'<id>'`). Порядок: … `fx.js` → `party.js` → `games/list.js` → `net.js` → `host.js`.
Проверка одной игры без телефона: `dev/game.html?game=<id>` (клавиатура: стрелки/WASD, Пробел/J = A, Shift/K = B; боты; «я тоже бот»).
Образец игры: `js/games/sumo.js`.

```js
ZH.registerGame({
  id: 'sumo', name: 'Тарелка-сумо',
  goal: 'Одна-две фразы: что сделать, чтобы победить',     // крупно на заставке
  controls: 'Чем управлять',                               // мелко на заставке
  pad: { layout: 'move', a: 'Прыжок', b: 'Толчок' },       // схема пульта на телефоне (см. ниже) и подписи кнопок
  time: 60,              // секунд; по таймеру раунд кончается (game.timeUp(), потом итог по очкам)
  elimination: true,     // игра на выбывание: когда остался 1 — раунд кончается сам
  showScores: true,      // показать полоску очков игроков внизу экрана
  noTimer: false,
  create(G) { return { start(){}, update(dt){}, draw(ctx){}, bot(p, dt){}, idle(dt){}, timeUp(){} }; },
});
```
Схемы пульта `pad.layout`: `'move'` джойстик + A + B · `'run'` джойстик + A · `'stick'` только джойстик ·
`'tap'` одна большая кнопка A · `'mash'` две большие кнопки рядом: левая = B, правая = A (жать по очереди).
A = кнопка `jump` протокола, B = `push`.

Игрок `p` (в `G.players`): `id, name, look, color, bot, offline, inp, score, out, outAt, body, ctrl, jelly, data, stun`.
`p.inp = { x, y (-1..1), a, b (держит), aPressed, bPressed (нажал в этом кадре), aTaps, bTaps (счётчики нажатий) }`.
`p.data` — место для своих полей игры. `p.stun > 0` — оглушён (ввод не идёт в контроллер).
Боты и ушедшие игроки: `bot(p, dt)` выставляет `p.inp.x/y/a/b` (нажатия party посчитает сама). `G.level` 0..1 — сила ботов.

`G` (API для игры):
- `G.world(opts)` — PHYS.World (+ готовые реакции: шлепки, звёзды, тряска). `opts.floorY` — пол для частиц. `G.w` — мир.
- `G.spawn(p, x, y, ctrlOpts|false, {r, mass, spawnAnim})` — тело r=48 + PHYS.Controller + Jelly. `G.despawn(p)`.
- `G.step(dt)` — контроллеры → физика → желе (плавно, с интерполяцией). Вызывать в `update`.
- `G.place(p, x, y, {grounded, facing, r})` — желе без физики: просто поставить в точку (свой код движения).
- `G.drawJellies(ctx, {skipOut, name})`, `G.drawJelly(ctx, p, {alpha, emote, scale, name})`.
- `G.eliminate(p, {fx, remove})` — выбыл. `G.addScore(p, n, x, y)` — очки и всплывающее «+n». `G.popup(text, x, y, color)`.
- `G.finish(order?)` — конец раунда; `order` — от лучшего к худшему (игрок или массив-ничья). Без него — по очкам, потом по выбыванию.
- `G.status(text)` — плашка под таймером. `G.sfx(name, {vol,pitch})`, `G.burst(kind, x, y, opts)`, `G.shake(n)`, `G.buzz(p, ms)`.
- `G.time` (с начала игры), `G.left` (осталось), `G.frozen` (true на заставке/итогах), `G.alive()`, `G.humans()`.
- Рисовалки `G.draw`: `table(ctx, y)`, `slab(ctx,x,y,w,h,fill,r)`, `panel(ctx,x,y,w,h,{fill,r})`, `text(ctx,s,x,y,{size,font:'hand',color,align,outline})`,
  `wrap(ctx,s,x,y,maxW,lh,opts)`, `portrait(ctx,look,cx,cy,size,t)`, `rr(ctx,x,y,w,h,r)`. Цвета `G.INK, G.PAPER, G.BUTTER, G.MINT, G.CLOTH, G.WOOD`.
Мир 1600×900; фон-скатерть рисует страница (CSS), игра рисует всё остальное. Шрифты: "Dela Gothic One", Pangolin.
Партия сама рисует заставку, таймер, «Раунд N из M», итоги раунда, банки с очками и пьедестал. Очки за места: 5, 3, 2, 1.

Протокол во время партии (экран → телефон): `screen {s:'game', …}`, `pad {layout, a, b, title, goal, phase}` —
phase: `'intro'|'play'|'results'|'final'|'off'`; layout `'none'` — просто смотреть. `result {place, points, total, of, final?}`.
