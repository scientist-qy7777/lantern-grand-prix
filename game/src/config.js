// Lantern Grand Prix - shared constants, track layouts, racer roster and text.
// Everything here is data: the simulation (sim.js) and the painter (render.js)
// both read from this module, so a new track is just a new entry in TRACKS.

export const VIEW = { w: 1280, h: 720 };
export const LAPS = 5;
export const RACER_COUNT = 8;
export const ROAD_HALF = 34;          // half the asphalt width, world units
export const KART_R = 11;             // kart collision radius
export const ITEM_BOX_FRACTIONS = [0.16, 0.38, 0.58, 0.8];
export const ITEM_BOX_LANES = [-16, 0, 16];

export const ITEMS = ['turbo', 'banana', 'shield', 'star'];

// Two hand-laid circuits. Points are the centreline control polygon; track.js
// smooths them into a closed Catmull-Rom spline. `decor` seeds the scenery
// (pond, grandstand, lantern strings) so each circuit feels like a place.
export const TRACKS = [
  {
    id: 'lantern-bay',
    name: { en: 'Lantern Bay Circuit', zh: '灯笼湾赛道' },
    tagline: {
      en: 'Wide sweepers around the festival pond. Kind to beginners, cruel to the careless.',
      zh: '环绕节庆池塘的宽弯赛道，对新手友好，对大意者无情。',
    },
    sky: ['#7ec8e3', '#dff4fb'],
    grass: ['#58a84c', '#4c9a42'],
    pond: { x: 30, y: -10, rx: 150, ry: 105 },
    points: [
      [-140, 235], [80, 225], [265, 175], [355, 70],
      [320, -60], [185, -95], [150, -205], [20, -260], [-150, -235],
      [-255, -140], [-215, -30], [-330, 40], [-380, 120], [-330, 190],
    ],
  },
  {
    id: 'pine-ridge',
    name: { en: 'Pine Ridge Circuit', zh: '松岭赛道' },
    tagline: {
      en: 'A tight ridge road through the pines: hairpins, a chicane and no room for pride.',
      zh: '穿行松林的山脊窄路：发夹弯、连续弯，容不得半点自负。',
    },
    sky: ['#f2b879', '#fdeeda'],
    grass: ['#4d8f57', '#427f4b'],
    pond: { x: -40, y: 150, rx: 105, ry: 70 },
    points: [
      [-90, 240], [120, 205], [300, 230], [375, 120],
      [255, 45], [300, -70], [170, -130], [205, -245], [40, -275],
      [-90, -190], [-215, -235], [-330, -150], [-265, -40],
      [-360, 60], [-385, 150], [-300, 200],
    ],
  },
];

// The grid: one player plus seven rivals, each with a driving personality.
// skill scales top speed and cornering; aggression scales item use and
// how hard they defend a line; wobble is how much their line wanders.
export const RACERS = [
  { name: { en: 'You', zh: '你' }, color: '#e33f3f', suit: '#ffd23f', skill: 1.0, aggression: 0.5, wobble: 0 },
  { name: { en: 'Momo', zh: '桃桃' }, color: '#ff8fb2', suit: '#fff3f6', skill: 0.985, aggression: 0.55, wobble: 5 },
  { name: { en: 'Captain Bram', zh: '布拉姆船长' }, color: '#3f7fe3', suit: '#ffe9b8', skill: 1.0, aggression: 0.8, wobble: 3 },
  { name: { en: 'Juniper', zh: '杜松' }, color: '#37b06b', suit: '#eafff1', skill: 0.965, aggression: 0.4, wobble: 7 },
  { name: { en: 'Vex', zh: '维克斯' }, color: '#8b5cf6', suit: '#efe7ff', skill: 1.005, aggression: 0.95, wobble: 4 },
  { name: { en: 'Old Chen', zh: '老陈' }, color: '#f59e0b', suit: '#5b3a1e', skill: 0.975, aggression: 0.35, wobble: 2 },
  { name: { en: 'Pico', zh: '皮可' }, color: '#14b8c4', suit: '#e6fbff', skill: 0.955, aggression: 0.65, wobble: 8 },
  { name: { en: 'Madame Luz', zh: '卢兹夫人' }, color: '#e3c53f', suit: '#7c2d12', skill: 0.99, aggression: 0.6, wobble: 4 },
];

export const TEXT = {
  en: {
    title: 'LANTERN GRAND PRIX',
    subtitle: 'Five laps, eight karts, one very smug trophy.',
    pressStart: 'Press ENTER to race',
    chooseTrack: '1 / 2  choose circuit',
    controls: [
      ['↑ ↓ ← → / W A S D', 'drive & steer'],
      ['SPACE', 'drift through corners'],
      ['E / SHIFT', 'use item'],
      ['R', 'back on track'],
      ['P pause · M mute · L 中文', ''],
    ],
    itemsLegend: 'Item boxes hide: TURBO boost · BANANA peel · SHIELD bubble · STAR power',
    lap: 'LAP',
    position: 'POS',
    time: 'TIME',
    best: 'BEST',
    speed: 'km/h',
    finalLap: 'FINAL LAP!',
    lapBanner: (n) => `LAP ${n}`,
    wrongWay: 'WRONG WAY!',
    finished: 'FINISH!',
    results: 'RESULTS',
    yourTime: 'Your time',
    bestLap: 'Best lap',
    pressAgain: 'ENTER race again · T title screen',
    paused: 'PAUSED — P to resume',
    countdownGo: 'GO!',
    itemNames: { turbo: 'TURBO', banana: 'BANANA', shield: 'SHIELD', star: 'STAR' },
    trophy: ['Champion of the Lanterns!', 'So close — silver lantern!', 'Bronze lantern, well driven!', 'The crowd still loves you.'],
    gridNote: 'On the grid — watch the lights…',
  },
  zh: {
    title: '灯笼大奖赛',
    subtitle: '五圈、八辆卡丁车、一座得意洋洋的奖杯。',
    pressStart: '按回车开始比赛',
    chooseTrack: '1 / 2  选择赛道',
    controls: [
      ['↑ ↓ ← → / W A S D', '驾驶与转向'],
      ['空格', '漂移（过弯时按住）'],
      ['E / SHIFT', '使用道具'],
      ['R', '回到赛道'],
      ['P 暂停 · M 静音 · L English', ''],
    ],
    itemsLegend: '道具箱藏着：涡轮加速 · 香蕉皮 · 护盾泡泡 · 星星无敌',
    lap: '圈数',
    position: '名次',
    time: '用时',
    best: '最快圈',
    speed: 'km/h',
    finalLap: '最后一圈！',
    lapBanner: (n) => `第 ${n} 圈`,
    wrongWay: '方向反了！',
    finished: '冲线！',
    results: '比赛结果',
    yourTime: '你的用时',
    bestLap: '最快单圈',
    pressAgain: '回车再来一局 · T 回到标题',
    paused: '已暂停 — 按 P 继续',
    countdownGo: '出发！',
    itemNames: { turbo: '涡轮', banana: '香蕉皮', shield: '护盾', star: '星星' },
    trophy: ['灯笼冠军！', '只差一点——银灯笼！', '铜灯笼，开得漂亮！', '观众依然爱你。'],
    gridNote: '已就位发车格——盯紧信号灯…',
  },
};

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds == null) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

// Small deterministic RNG so screenshots and tests are reproducible.
export function makeRng(seed = 1) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
