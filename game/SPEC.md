# ЖЕЛЕЙКИ — техническая спецификация

Чистый HTML/CSS/JS без сборки и без npm. Глобальные объекты в `window`. Работает на GitHub Pages.
Связь — PeerJS 1.5.4 с CDN (`https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js`).
Шрифты: `https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Pangolin&display=swap`.
Весь текст в коде — на русском; казахский подставляется на выходе (js/lang.js, раунд 17). Новая надпись = новая строка в js/lang-kk.js.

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
- `in {x, y}` — джойстик, не чаще 50 раз/с, отпускание шлётся всегда
- `btn {b:'jump'|'push', d:true|false}`
- `emote {id}` — id из списка эмоций
- `ready {v:true|false}`
- `cmd` — больше нет (раунд 10): меню, настройки, старт и пауза — только с компьютера, хост такие сообщения выбрасывает
Экран → телефон:
- `welcome {pid, name}` (делает net.js)
- `screen {s, vip, ready, settings}` — s: `'title'|'lobby'|'settings'|'howto'|'oven'`
- `buzz {ms}` — вибрация
- `toast {text}`

Телефон — только пульт для желейки. Меню экрана он не листает; на паузе ввод с телефонов не принимается.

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

## 3D-игры (раунд 6)

Отдельный класс мини-игр. В книге игр два раздела: «2D» и «3D». 3D рисуется на своём WebGL-холсте `#world3d` **во весь экран** (без полей) под 2D-холстом `#world`; заставка, HUD, итоги, подписи над головами — как раньше на 2D-холсте поверх.

### Библиотека
Three.js r149 (UMD, глобальный `THREE`): `https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js`. Подключается до `stage3d.js`. Без модулей и сборки.

### Файлы и роли
| Файл | Кто | Что |
|---|---|---|
| `js/stage3d.js` → `window.STAGE3D` | Ведущий | WebGL-холст, рендерер, размер, `project()` |
| `js/kit3d.js` → `window.KIT3D` | 3D-художник | 3D-желейка по образу из гардероба, кухонный реквизит, свет, камера, простая 3D-физика, частицы |
| `js/games3d/<id>.js` + строка в `js/games3d/list.js` | Игроделы | одна 3D-игра = один файл |
| `dev/three.html` | 3D-художник | витрина набора: все формы/шапки/глаза, реквизит, физика |

Порядок скриптов: … `party.js` → `games/list.js` → `three.min.js` → `stage3d.js` → `kit3d.js` → `games3d/list.js` → `net.js` → `host.js`.

### STAGE3D (Ведущий)
- `STAGE3D.ok` — есть ли WebGL и THREE. Если нет — 3D-игры не попадают в партию.
- `STAGE3D.renderer` — общий `THREE.WebGLRenderer` (antialias, тени `PCFSoftShadowMap`, `outputEncoding = sRGBEncoding`, toneMapping ACESFilmic). Один на всё время, не создавайте своих.
- `STAGE3D.render(scene, camera)` — рисует кадр; сам ставит `camera.aspect` под размер окна.
- `STAGE3D.project(vec3, camera)` → `{x, y, visible}` в **виртуальных координатах 1600×900** 2D-холста (для подписей, всплывашек `G.popup`, частиц 2D).
- `STAGE3D.show(bool)` — показывает/прячет холст (это делает партия, не игра).

### Регистрация 3D-игры
```js
ZH.registerGame({
  id: 'brawl', dim: '3d', name: 'Желейная потасовка', goal: '…', controls: '…',
  pad: { layout: 'move', a: 'Прыжок', b: 'Удар' }, time: 60, elimination: true, showScores: false,
  create(G) { return { start(){}, update(dt){}, idle(dt){}, bot(p,dt){}, draw(ctx){}, destroy(){} }; },
});
```
- В `create` возьмите `const THREE = G.three.THREE`, создайте свою сцену и камеру и вызовите **`G.three.view(scene, camera)`** — партия сама рендерит её каждый кадр (во время заставки, игры и итогов).
- `update(dt)` — своя физика и логика (2D-мир `G.world/G.spawn/G.step` в 3D не используется). `idle(dt)` — пока заставка/итоги (пусть желе дышат, камера плавно летает).
- `draw(ctx)` — **2D поверх 3D**: имена над головами, счёт, стрелки и т. п. Координаты — через `G.three.project(vec3)`. HUD (таймер, раунд) партия рисует сама.
- `destroy()` — освободить геометрии/материалы/текстуры (`KIT3D.dispose(obj)`). Партия вызывает её при смене игры и остановке.
- Ввод как у 2D: `p.inp = {x, y, a, b, aPressed, bPressed}`; `x/y` джойстика — **относительно экрана** (вправо/вверх на экране), игра сама переводит в мировые оси по направлению камеры. Боты пишут в `p.inp` в `bot(p, dt)` (по `G.level` 0..1).
- Остальной API тот же: `G.players, G.level, G.time, G.left, G.frozen, G.sfx, G.buzz, G.shake, G.status, G.popup(text,x,y,color)` (x,y — виртуальные 2D, берите из `project`), `G.addScore, G.eliminate, G.finish, G.alive(), G.humans()`.
- Мир **большой**: арена заметно больше экрана, камера следует за игроками (`KIT3D.partyCam`) и отъезжает, когда они разбегаются.
- Производительность: на 8 желеек ≤ ~4 мс на кадр на обычном ноутбуке; тени — одна направленная лампа, shadowMap 1024–2048; без постобработки.

### Карты и голосование (раунд 6)
- Игра может объявить `maps: [{ id, name }, …]` — варианты арены/трассы. Выбранная карта — `G.map` (id; задаётся до `create`). Без голосования карта случайная; для проверки — `party.start(..., { map: 'id' })`.
- Перед каждым раундом (настройка «Выбор игры: голосуют игроки») — фаза `vote`: 3 карточки «игра + карта». Телефон получает `pad {layout:'vote', phase:'vote', options:[{name,map,d3}]}` и шлёт `{t:'vote', i}`; клавиатура/джойстик — ← → и «А». Боты голосуют случайно, ничья — жребий.
- Заставка с правилами — 18 с (15 на чтение + отсчёт). Когда все живые игроки нажали «А»/«Б», сразу отсчёт.
- Раундов в партии: 5, 7, 10, 15, 20, 30.

### Пауза (раунд 7)
- Экран: кнопка «Пауза» внизу слева, Esc или P. Меню: Продолжить, Настройки (громкость, мелодия, тряска, сила ботов), Закончить эту игру (`party.skipRound()`), Выйти в лобби, Главное меню. Пока пауза — `party.update` не вызывается, ввод сбрасывается (`party.clearInputs()`).
- Телефон: кнопки паузы нет. Экран рассылает `{t:'pause', on}` — телефон показывает «Пауза. Продолжить можно на компьютере».

### Скорость 3D (раунд 8)
- Материалы — только `KIT3D.lit({...})` (те же параметры, что у MeshStandardMaterial). `MeshStandardMaterial`/`MeshPhysicalMaterial` не использовать: PBR на встроенной видеокарте съедает полкадра.
- Холст, который обновляется во время игры и идёт в текстуру, — `getContext('2d', { willReadFrequently: true })`, без мипмапов, не чаще ~10 раз в секунду. Заливка из обычного холста останавливает видеокарту (было 60 → 34 FPS).
- Полы, стены и подложки `STAGE3D` сам рисует последними (`renderOrder` 10+), обводки — 5. Свой `renderOrder` непрозрачным мешам не ставить.
- Качество: `STAGE3D.setQuality('auto'|'low'|'high')`; auto меняет разрешение 3D под время видеокарты.
- Мелкие портреты (`draw.portrait`, size ≤ 60) берутся из кэша.

### Размер карты по числу игроков (раунд 9)
- `G.roomy` — во сколько раз расширить арену: 1 (до 4 участников вместе с ботами), 1.25 (5–6), 1.45 (7–8). Считается один раз на игру.
- До 4 участников карта точно прежняя. Дальше растёт арена (ширина, полки, дорожки, предметы), а не желейки. Камера отъезжает, желейка на экране не мельче 60 px из 900.
- Боты, точки появления, бонусы, тени (`size` света), подписи и подсчёт считают от настоящих размеров, а не от чисел в коде.
- Проверка тесноты: доля времени, когда до ближайшего соседа меньше 3 радиусов. Цель при 6 и 8 — не выше 45% (в «Тарелке-сумо» толкучка задумана, до 55%).

### Картинки игр (раунд 9)
- `img/games/<id>.webp` и для карт `img/games/<id>-<карта>.webp`, около 480×270. Показываются в книге мини-игр и на карточках голосования; нет файла — карточка рисуется по-старому, со схемой пульта.
- Новой игре нужна картинка: кадр из середины раунда без шторки и итогов.

### Сюрприз раунда (раунд 9)
- Живёт в `party.js` (`TWISTS`, `_pickTwist`, `_applyTwist`) и меняет только очки: золотой раунд (последний, ×2 всем), догоняшки (×2 самым отстающим), охота на корону (+2 тем, кто обошёл лидера). Мини-игры о нём не знают.
- Выключается настройкой «Сюрпризы раундов».

### Живая кухня в меню (раунд 9)
- `js/menufun.js`: буквы-ксилофон, тостер, морозилка, кот за окном, ягодный дождь, верёвка с фото пяти последних чемпионов (`localStorage`, ключ `zheleyki-champs`). Секрет: сыграть слово ЖЕЛЕЙКИ по буквам слева направо.
- При `prefers-reduced-motion` сценки сами не запускаются, клики работают.
- У `brawl` свой коэффициент ширины: ×1.4 (5–6) и ×1.72 (7–8), это драка вплотную. У `splat` и `pies` рост мягче: ×1.125 и ×1.225. В `dash` растёт число дорожек: 3 → 4 → 5.

## Дубли и длина игр (раунд 10)
- `opts.length`: 'short' | 'normal' | 'long' → 35 / 70 / 120 с. Заход закончился раньше — фазы `set` (счёт дублей) → `setgo` (отсчёт) → снова `play`; игра создаётся заново, карта другая.
- Место в раунде — сумма (n − место) за все дубли. `team: true` и `sets: false` дублей не имеют.
- Все живые участники обязаны быть в кадре: отставших держит камера или подтягивает сама игра.

## Опоздавшие и потеря страницы
- Кто вошёл посреди партии, ждёт в `party.joinQ` и садится на место бота (или на свободное) перед следующим раундом: `party.join(p)` → `_seatJoined`. На телефоне до этого «Ты в игре со следующего раунда».
- Вернувшийся на экране итогов снова получает своё место и очки.
- Если какой-то скрипт не загрузился, `index.html` и `play.html` до трёх раз за минуту перезагружаются сами, потом показывают полоску «Обновить».

## Подсказки пульта
- `pad.hint` — надпись над кнопками в раскладке `mash` (по умолчанию «Жми по очереди!»), `pad.about` — описание управления в книге игр.
- `G.sfx(имя, { jitter: 0 })` — без случайного разброса высоты, для мелодий.

## Повтор момента (js/replay.js → `window.REPLAY`, раунд 11)
- Фаза `replay` между `play` и `results`; нет достаточно горячего момента, раунд пропустили или `opts.replay === false` — фазы нет.
- «Накал» поднимают сами вызовы `G`: `shake`, `eliminate`, `buzz` от 80 мс, `addScore` от 2 очков, `burst('confetti')`. Новой игре ничего делать не нужно.
- Кадры 560×315, 14 в секунду, две плёнки по 40 кадров. Пиксели в память процессора не читаем (`getImageData` здесь нельзя): на слабой видеокарте запись не видна в замерах.

## Турнир (js/cup.js, раунд 12)
- `party.start(humans, { cup: true, bots, length })`. Файл подменяет методы `ZH.Party.prototype`, без `cup` всё идёт старым путём.
- Фазы: `bracket` → `duel` → `intro`/`play`/`set`/`setgo` → (`sudden`) → (`replay`) → `results` → `bracket`… → `final`. Во время матча `party.players` — двое, все — `party.cup.all`.
- Хук `pad(spec, who)`: `who(pid)` возвращает свой пульт каждому. Ставка — обычное сообщение `vote {i: 0|1}`. Эмоции зрителей — `party.cheer(pid, text)`.
- `result` с телефона может нести свои слова: `big`, `pts`, `sub`.
- Не дуэльные игры — список `NO_DUEL` в js/cup.js (хор и муравьи).
- Проверка: стресс-прогон с уходами, опоздавшими и пропусками; места всегда 1-2-3-3(-5-5-5-5).

## Раунд 13: общие правила движка
- `p.look`/`p.color` в партии уникальны (`ownFlavor` в party.js). Телефону уходит `{t:'skin', flavor}`, если вкус заменён.
- `opts.botLevel: 'auto'` — `party.level` меняется после каждого раунда (`_tuneBots`), хранится в `ZH.autoLevel` до перезагрузки. В паузе — `party.setLevel(key)`.
- `p.afk` + `p.offline`: 30 с без касаний в фазе play. Для тестов с «сидящим» участником — `opts.afk: false`.
- `opts.skip: [ids]` — игры, убранные в книге (`settings.skip`).
- `NET.createHost({ code })` — попытка вернуть прежний код комнаты (хранится в sessionStorage `zh-code`).
- `window.ZH_LAZY` (index.html): файлы игр добавляются в `<head>` с `async=false`; запуск партии ждёт события load.
- Наклейка «новая» в книге — набор `NEW_GAMES` в host.js.

## Раунд 15: айфон, рывки в 3D, пять новых игр
- Пульт: на iOS (или `play.html?touch=1`) ввод идёт через touch-события (`bindTouch` в pad.js), pointer-события с type=touch пропускаются (`skipPointer`). Android и мышь — прежний путь.
- `zoneAt(x, y)` — касание в любом месте поля достаётся ближайшему джойстику или кнопке.
- `STAGE3D.warm(scene, camera)` — первый кадр сцены рисуется под шторкой вместе со скрытыми предметами, чтобы шейдеры и буферы не собирались посреди игры. Новый материал, созданный по ходу раунда, снова даст рывок: держи всё нужное в сцене с самого начала (`visible = false`).
- `REPLAY.prepare(ctx, gl)` и картинки отсчёта (`countPic`) тоже готовятся под шторкой.
- kit3d: у мягких касаний нет отскока; после сильного удара тело летит по инерции (`flung`), джойстик в это время слабее.
- Новые игры: 3D — `hill`, `volley` (командная), `dive` (три прыжка, без таймера); 2D — `flip` (пульт `tap`), `pool` (залпами).

## Раунд 16: «Начать» — сборка партии (js/setup.js → `window.SETUP`)
- Экран `setup`: `title → setup → lobby → game`. Всё про партию — `PARTY_ROWS` в host.js, в «Настройках» — только `SETTING_ROWS` (звук и картинка). «Турнир» идёт через тот же экран, без режимов и раундов.
- `settings.pick`: `'own'` (свой список `settings.own = [{g: id, m: карта|null}]`, пустые места — случайные), `'random'`, `'vote'`.
- `party.start(..., {own})`; `_fillQueue(from)` собирает `queue` и `qMaps`; на ходу: `setPick(kind, own)`, `nextGame()`, `swapNext()` (пауза).
- За столом внизу `#lobbybar`: «Играть» и кнопка, которая возвращает к сборке.

## Раунд 17: казахский язык, показ игры, 8 новых игр
- **Язык** (`js/lang.js` → `window.LANG`, словарь `js/lang-kk.js`, грузится по требованию): код рисует русские строки, `fillText`/`measureText` и узлы страницы переводятся на выходе. Составные строки — по кусочкам словаря (самый длинный слева направо), поэтому в переводе кусочка сохраняй крайние пробелы и порядок «кусочек + имя». `LANG.miss` — строки без перевода (проверка: прогнать игру и посмотреть). Имена — `LANG.name`. Свой перенос по строкам: сначала `LANG.t(вся строка)`, потом делить, на это время `LANG.off = true`. `translate="no"` — узел не трогать.
- `settings.lang` — язык большого экрана; телефон берёт его из сообщения `screen`, пока игрок не выбрал свой (`zheleyki-lang`). Событие `zh-lang` — язык или шрифт сменился. В казахском режиме под именем «Dela Gothic One» стоит Rubik Black: в Dela нет казахских букв.
- **Показ игры на заставке**: в рамке над правилами идёт настоящая игра с ботами (`_demo`, `_tickDemo`, `_startReal` в party.js), `G.demo === true`; 3D рисуется в окно `STAGE3D.window`. Игра с побочными эффектами должна проверять `G.demo`.
- **3D**: `passZ` в kit3d — проход сквозь платформу снизу; `J3._glide` сглаживает резкое перемещение картинки, спрятанная желейка появляется сразу. Шапки садятся по `HAT_RIM`/`hatSink`.
- **Заготовки игр**: `ZH.topdown(G, …)` (js/games/top.js, вид сверху) и `KIT3D.arena(G, …)` (js/games3d/arena.js, стол с двумя половинами).
- Новые игры: 2D — `blind` (жмурки в темноте), `chairs`, `flag` и `cook` (командные); 3D — `dodge`, `basket`, `boats` (командные), `waffle`. Всего 57.

## Раунд 18: музыка
- Мелодия просится сразу при открытии; если браузер не даёт, её запускает первое нажатие (`ctx.onstatechange` в sfx.js).
- Треки: `hop`/`game` (2D через одну), `arena` (3D), `march` (в правилах есть «команд»), `dark` (`blind`, `ghost`). Выбор — `gameTune()` в host.js. Новый трек: `tune({...}, [[аккорд, мелодия], …])`.
- `SFX.rush(true)` — музыка в 1,2 раза быстрее, host включает её на последних 10 секундах раунда.

## Раунд 19: плавность, желейки, меню
- `evenDt()` в host.js подгоняет шаг кадра под частоту экрана; накопленная разница возвращается долями по 3%. Игры по-прежнему получают `dt` в секундах.
- Джойстик бота сглаживается в party.js (`p._stick`) после `game.bot(p, dt)`: читать `p.inp.x` можно как раньше, мгновенного поворота на 180° больше нет.
- Желейки 2D: переливы `Jelly.prototype._grads` (создаются один раз), контур `pal.line`, румянец `cheeks`. 3D: свет у дна (`jG`) и насыщенность в `wobInject`.
- Меню: `BACKDROP.isEvening()` (18–7 ч) — ночь за окном и тёплый свет `drawEvening`; для проверки `BACKDROP.hour = 21; BACKDROP.refresh()`. «Игра дня» — `gameOfDay()` в host.js, карточка `drawDay` в menufun.js, видна, пока нет ни гостей, ни чемпионов.
