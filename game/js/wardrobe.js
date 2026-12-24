/* ЖЕЛЕЙКИ — гардероб: вкусы, формы, глаза, рты, шапки, аксессуары, начинки.
   Всё бесплатно. Рисует это всё js/jelly.js. */
(function () {
  'use strict';

  var flavors = [
    { id: 'strawberry', name: 'Клубника',  color: '#FF4F79' },
    { id: 'lime',       name: 'Лайм',      color: '#8EDB4F' },
    { id: 'bilberry',   name: 'Черника',   color: '#4D6BFE' },
    { id: 'mango',      name: 'Манго',     color: '#FFB627' },
    { id: 'grape',      name: 'Виноград',  color: '#9B5DE5' },
    { id: 'mint',       name: 'Мята',      color: '#2EC4B6' },
    { id: 'orange',     name: 'Апельсин',  color: '#FF7F32' },
    { id: 'cola',       name: 'Кола',      color: '#7A3B2E' },
    { id: 'lemon',      name: 'Лимон',     color: '#FFE14D' },
    { id: 'watermelon', name: 'Арбуз',     color: '#FF6F91' },
    { id: 'blueberry',  name: 'Голубика',  color: '#5BC0EB' },
    { id: 'milk',       name: 'Молоко',    color: '#F4F1F8' }
  ];

  var categories = [
    { id: 'flavor',  name: 'Вкус' },
    { id: 'shape',   name: 'Форма' },
    { id: 'eyes',    name: 'Глаза' },
    { id: 'mouth',   name: 'Рот' },
    { id: 'hat',     name: 'Шапка' },
    { id: 'acc',     name: 'Аксессуар' },
    { id: 'filling', name: 'Начинка' }
  ];

  var items = {
    shape: [
      { id: 'dome',  name: 'Бабушкина формочка' },
      { id: 'tower', name: 'Башенка' },
      { id: 'bean',  name: 'Фасолька' },
      { id: 'cube',  name: 'Кубик' },
      { id: 'drop',  name: 'Капелька' },
      { id: 'flan',  name: 'Пудинг с сиропом' }
    ],
    eyes: [
      { id: 'big',     name: 'Блестяшки' },
      { id: 'dots',    name: 'Бусинки' },
      { id: 'sleepy',  name: 'Не выспался' },
      { id: 'angry',   name: 'Сердитые' },
      { id: 'wow',     name: 'Ого!' },
      { id: 'stars',   name: 'Звезда кухни' },
      { id: 'happy',   name: 'Довольные' },
      { id: 'cyclops', name: 'Циклоп' },
      { id: 'lashes',  name: 'Реснички' },
      { id: 'hearts',  name: 'Влюблён в еду' },
      { id: 'spiral',  name: 'Голова кругом' }
    ],
    mouth: [
      { id: 'smile',  name: 'Улыбка' },
      { id: 'grin',   name: 'Зубастик' },
      { id: 'beam',   name: 'Во весь рот' },
      { id: 'o',      name: 'Ой' },
      { id: 'cat',    name: 'Котик' },
      { id: 'tongue', name: 'Бе-бе-бе' },
      { id: 'flat',   name: 'Ну такое' },
      { id: 'fang',   name: 'Клычок' },
      { id: 'wavy',   name: 'Волнуюсь' },
      { id: 'kiss',   name: 'Чмок' },
      { id: 'frown',  name: 'Грустинка' }
    ],
    hat: [
      { id: 'none',      name: 'Без шапки' },
      { id: 'cherry',    name: 'Вишенка' },
      { id: 'cream',     name: 'Взбитые сливки' },
      { id: 'mint',      name: 'Листик мяты' },
      { id: 'chef',      name: 'Колпак шефа' },
      { id: 'crown',     name: 'Корона из фольги' },
      { id: 'cap',       name: 'Кепка' },
      { id: 'cowboy',    name: 'Шериф десертов' },
      { id: 'bow',       name: 'Бантик' },
      { id: 'beanie',    name: 'Шапка с помпоном' },
      { id: 'propeller', name: 'Пропеллер' },
      { id: 'horns',     name: 'Рожки' },
      { id: 'umbrella',  name: 'Зонтик из коктейля' },
      { id: 'candle',    name: 'Свечка' },
      { id: 'pot',       name: 'Кастрюля' },
      { id: 'eggshell',  name: 'Скорлупка' },
      { id: 'santa',     name: 'Колпак Мороза' },
      { id: 'antlers',   name: 'Оленьи рога' },
      { id: 'tree',      name: 'Ёлочка' },
      // need — сколько наклеек собрать, чтобы открыть на своём телефоне (js/stickers.js)
      { id: 'goldcherry', name: 'Золотая вишня', need: 4 },
      { id: 'bagel',     name: 'Нимб-баранка', need: 8 },
      { id: 'cake',      name: 'Кусок торта', need: 13 },
      { id: 'donut',     name: 'Пончик' },
      { id: 'pancakes',  name: 'Стопка блинов' },
      { id: 'icecream',  name: 'Упавший рожок' },
      { id: 'chick',     name: 'Цыплёнок' },
      { id: 'teapot',    name: 'Чайник' },
      { id: 'wizard',    name: 'Колпак звездочёта' }
    ],
    acc: [
      { id: 'none',       name: 'Без аксессуара' },
      { id: 'glasses',    name: 'Очки отличника' },
      { id: 'shades',     name: 'Крутые очки' },
      { id: 'mustache',   name: 'Усы шефа' },
      { id: 'bowtie',     name: 'Бабочка' },
      { id: 'scarf',      name: 'Шарф в клетку' },
      { id: 'monocle',    name: 'Монокль' },
      { id: 'blush',      name: 'Румянец' },
      { id: 'bandaid',    name: 'Пластырь' },
      { id: 'headphones', name: 'Наушники' },
      { id: 'bib',        name: 'Слюнявчик' },
      { id: 'beads',      name: 'Ягодные бусы' },
      { id: 'freckles',   name: 'Веснушки' },
      { id: 'tomato',     name: 'Нос-помидор' },
      { id: 'patch',      name: 'Пиратская повязка' },
      { id: 'slices',     name: 'Очки-апельсинки' },
      { id: 'medal',      name: 'Медаль-печенье' }
    ],
    filling: [
      { id: 'none',      name: 'Без начинки' },
      { id: 'fruit',     name: 'Фруктовый салат' },
      { id: 'berries',   name: 'Ягодки' },
      { id: 'layers',    name: 'Два слоя' },
      { id: 'sprinkles', name: 'Посыпка' },
      { id: 'bears',     name: 'Мишки внутри' },
      { id: 'cherries',  name: 'Вишни' },
      { id: 'fstars',    name: 'Звёздочки' },
      { id: 'goldfish',  name: 'Золотая рыбка' }
    ]
  };

  var DEFAULT = {
    flavor: 'strawberry', shape: 'dome', eyes: 'big', mouth: 'smile',
    hat: 'cherry', acc: 'none', filling: 'none'
  };
  var KEYS = ['flavor', 'shape', 'eyes', 'mouth', 'hat', 'acc', 'filling'];

  function list(cat) { return cat === 'flavor' ? flavors : (items[cat] || []); }

  function has(cat, id) {
    var l = list(cat);
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return true;
    return false;
  }

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  var WARDROBE = {
    flavors: flavors,
    categories: categories,
    items: items,

    defaultLook: function () {
      var o = {};
      for (var k in DEFAULT) o[k] = DEFAULT[k];
      return o;
    },

    // allow(item) — необязательный отсев: на телефоне закрытые шапки не выпадают
    randomLook: function (allow) {
      var o = {};
      for (var i = 0; i < KEYS.length; i++) {
        var k = KEYS[i], l = list(k);
        // шапка почти всегда есть — так веселее
        if (k === 'hat' && Math.random() < 0.85) l = l.slice(1);
        if (k === 'acc' && Math.random() < 0.3) { o[k] = 'none'; continue; }
        if (allow) l = l.filter(allow);
        o[k] = pick(l).id;
      }
      return o;
    },

    validateLook: function (obj) {
      var o = {};
      for (var i = 0; i < KEYS.length; i++) {
        var k = KEYS[i];
        var v = obj && typeof obj === 'object' ? obj[k] : undefined;
        o[k] = (typeof v === 'string' && has(k, v)) ? v : DEFAULT[k];
      }
      return o;
    },

    /* дополнительные помощники */
    list: list,
    get: function (cat, id) {
      var l = list(cat);
      for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
      return null;
    },
    flavorColor: function (id) {
      for (var i = 0; i < flavors.length; i++) if (flavors[i].id === id) return flavors[i].color;
      return flavors[0].color;
    }
  };

  window.WARDROBE = WARDROBE;
})();
