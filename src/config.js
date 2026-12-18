// 《烽火部落：赛博之城》2.0 核心游戏配置、弈子羁绊与多模式关卡生成器
// 纯原生 ES Module，零外部依赖，100% 简体中文文案
//
// 单位约定（供战斗引擎、渲染器与界面统一对齐）：
// - 基地网格：0 .. GRID_SIZE - 1（18x18），建筑坐标 (x, y) 为左上角整数格，占据 [x, x+size-1] x [y, y+size-1]
// - 竞技场网格：ARENA_COLS = 6（列 0..5）× ARENA_ROWS = 4（行 0..3，上方 0..1 为敌方，下方 2..3 为我方）
// - 防御建筑：damage = 单发伤害；fireRate = 每秒开火次数（开火间隔 = 1 / fireRate）；range / minRange / splash = 格数
// - 兵种与弈子：hp = 生命值；dps = 每秒伤害；attackRate = 每秒攻击次数（单次伤害 = dps / attackRate）；speed = 每秒移动格数
// - 法术：radius = 作用半径（格）；durationSec = 持续秒数；power = 超频倍率(1.55) / 纳米修复每秒回血量(68)

export const GRID_SIZE = 18;
export const ARENA_COLS = 6;
export const ARENA_ROWS = 4;

// ==================== 金铲铲式四大职业定位分类 ====================
export const ROLES = {
  tank: {
    id: 'tank',
    name: '肉盾',
    short: '盾',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.18)',
    border: 'rgba(56, 189, 248, 0.58)',
    positionHint: '前排抗伤',
    desc: '高血量与厚护盾，优先顶在最前排吸收炮塔与敌军火力',
  },
  assassin: {
    id: 'assassin',
    name: '突袭',
    short: '袭',
    color: '#fb923c',
    bg: 'rgba(251, 146, 60, 0.18)',
    border: 'rgba(251, 146, 60, 0.58)',
    positionHint: '冲锋破阵',
    desc: '高机动与强爆发，侧翼突进撕开城墙防线与核心建筑',
  },
  marksman: {
    id: 'marksman',
    name: '射手',
    short: '射',
    color: '#f43f5e',
    bg: 'rgba(244, 63, 94, 0.18)',
    border: 'rgba(244, 63, 94, 0.58)',
    positionHint: '后排输出',
    desc: '超远射程与高攻速，躲在肉盾身后持续倾泻致命火力',
  },
  mage: {
    id: 'mage',
    name: '法师',
    short: '法',
    color: '#c084fc',
    bg: 'rgba(192, 132, 252, 0.18)',
    border: 'rgba(192, 132, 252, 0.58)',
    positionHint: '群控增益',
    desc: '范围控制、护盾与团队增幅，一击逆转团战局势',
  },
};

export const ROLE_ORDER = ['tank', 'assassin', 'marksman', 'mage'];

export const HERO_COST_META = {
  1: { cost: 1, label: '1费', tierName: '冷银', color: '#94a3b8', bg: 'rgba(148,163,184,0.16)', goldPrice: 100 },
  2: { cost: 2, label: '2费', tierName: '翠绿', color: '#34d399', bg: 'rgba(52,211,153,0.16)', goldPrice: 180 },
  3: { cost: 3, label: '3费', tierName: '蔚蓝', color: '#38bdf8', bg: 'rgba(56,189,248,0.18)', goldPrice: 300 },
  4: { cost: 4, label: '4费', tierName: '紫晶', color: '#c084fc', bg: 'rgba(192,132,252,0.18)', goldPrice: 480 },
  5: { cost: 5, label: '5费', tierName: '鎏金', color: '#fbbf24', bg: 'rgba(251,191,36,0.20)', goldPrice: 720 },
};

export const BUILDINGS = {
  townhall: {
    id: 'townhall',
    name: '部落大本营',
    category: 'core',
    size: 3,
    unlockTH: 1,
    maxCountByTH: [1, 1, 1, 1, 1],
    desc: '部落领地的核心城堡。升级大本营可扩编出战英雄席位、解锁强力防御塔与高阶兵种。',
    levels: [
      { level: 1, costGold: 0, costElixir: 0, buildTimeSec: 0, hp: 1200, capacity: 1000, spellCapacity: 0 },
      { level: 2, costGold: 1200, costElixir: 0, buildTimeSec: 25, hp: 1750, capacity: 2000, spellCapacity: 2 },
      { level: 3, costGold: 3200, costElixir: 0, buildTimeSec: 55, hp: 2400, capacity: 4000, spellCapacity: 3 },
      { level: 4, costGold: 7500, costElixir: 0, buildTimeSec: 110, hp: 3200, capacity: 7500, spellCapacity: 4 },
      { level: 5, costGold: 15000, costElixir: 0, buildTimeSec: 170, hp: 4200, capacity: 14000, spellCapacity: 5 },
    ],
  },

  goldmine: {
    id: 'goldmine',
    name: '部落金矿',
    category: 'resource',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [2, 3, 4, 5, 5],
    desc: '日夜不停开采部落金币，用于修建城防、升级大本营与酒馆招募英雄。',
    levels: [
      { level: 1, costGold: 0, costElixir: 180, buildTimeSec: 5, hp: 380, prodPerHour: 900, capacity: 900 },
      { level: 2, costGold: 0, costElixir: 420, buildTimeSec: 18, hp: 470, prodPerHour: 1500, capacity: 1600 },
      { level: 3, costGold: 0, costElixir: 1100, buildTimeSec: 45, hp: 580, prodPerHour: 2400, capacity: 2800 },
      { level: 4, costGold: 0, costElixir: 2600, buildTimeSec: 95, hp: 700, prodPerHour: 3600, capacity: 4500 },
      { level: 5, costGold: 0, costElixir: 5200, buildTimeSec: 150, hp: 840, prodPerHour: 5200, capacity: 7000 },
    ],
  },

  collector: {
    id: 'collector',
    name: '圣水收集器',
    category: 'resource',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [2, 3, 4, 5, 5],
    desc: '从地下灵脉源源不断抽取紫色圣水，用于训练士兵与实验室科技升级。',
    levels: [
      { level: 1, costGold: 180, costElixir: 0, buildTimeSec: 5, hp: 380, prodPerHour: 900, capacity: 900 },
      { level: 2, costGold: 420, costElixir: 0, buildTimeSec: 18, hp: 470, prodPerHour: 1500, capacity: 1600 },
      { level: 3, costGold: 1100, costElixir: 0, buildTimeSec: 45, hp: 580, prodPerHour: 2400, capacity: 2800 },
      { level: 4, costGold: 2600, costElixir: 0, buildTimeSec: 95, hp: 700, prodPerHour: 3600, capacity: 4500 },
      { level: 5, costGold: 5200, costElixir: 0, buildTimeSec: 150, hp: 840, prodPerHour: 5200, capacity: 7000 },
    ],
  },

  goldstorage: {
    id: 'goldstorage',
    name: '储金罐',
    category: 'resource',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 2, 2, 3, 3],
    desc: '包铁橡木打造的厚重金库，大幅提高部落金币储备上限以支撑高本升级。',
    levels: [
      { level: 1, costGold: 0, costElixir: 250, buildTimeSec: 6, hp: 550, capacity: 1500 },
      { level: 2, costGold: 0, costElixir: 600, buildTimeSec: 20, hp: 780, capacity: 3200 },
      { level: 3, costGold: 0, costElixir: 1500, buildTimeSec: 50, hp: 1050, capacity: 6500 },
      { level: 4, costGold: 0, costElixir: 3400, buildTimeSec: 100, hp: 1400, capacity: 12000 },
      { level: 5, costGold: 0, costElixir: 6800, buildTimeSec: 160, hp: 1850, capacity: 20000 },
    ],
  },

  elixirstorage: {
    id: 'elixirstorage',
    name: '圣水瓶',
    category: 'resource',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 2, 2, 3, 3],
    desc: '硕大的水晶储液穹顶，扩大紫色圣水储存容量，保障大军持续出征。',
    levels: [
      { level: 1, costGold: 250, costElixir: 0, buildTimeSec: 6, hp: 550, capacity: 1500 },
      { level: 2, costGold: 600, costElixir: 0, buildTimeSec: 20, hp: 780, capacity: 3200 },
      { level: 3, costGold: 1500, costElixir: 0, buildTimeSec: 50, hp: 1050, capacity: 6500 },
      { level: 4, costGold: 3400, costElixir: 0, buildTimeSec: 100, hp: 1400, capacity: 12000 },
      { level: 5, costGold: 6800, costElixir: 0, buildTimeSec: 160, hp: 1850, capacity: 20000 },
    ],
  },

  barracks: {
    id: 'barracks',
    name: '部落兵营',
    category: 'army',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [2, 2, 3, 3, 4],
    desc: '操练勇士的军营与营火校场，建造和升级兵营可显著扩充出征部队人口容量。',
    levels: [
      { level: 1, costGold: 0, costElixir: 300, buildTimeSec: 8, hp: 420, campSpace: 25, unlockTroop: 'barbarian' },
      { level: 2, costGold: 0, costElixir: 800, buildTimeSec: 22, hp: 540, campSpace: 35, unlockTroop: 'giant' },
      { level: 3, costGold: 0, costElixir: 1800, buildTimeSec: 55, hp: 680, campSpace: 45, unlockTroop: 'goblin' },
      { level: 4, costGold: 0, costElixir: 3800, buildTimeSec: 105, hp: 840, campSpace: 55, unlockTroop: 'wallbreaker' },
      { level: 5, costGold: 0, costElixir: 7200, buildTimeSec: 165, hp: 1020, campSpace: 65, unlockTroop: null },
    ],
  },

  lab: {
    id: 'lab',
    name: '奥术实验室',
    category: 'army',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 1, 1, 1, 1],
    desc: '部落法师研习战技的高塔，解锁 3~5 级高阶士兵锻造强化，战力飞跃。',
    levels: [
      { level: 1, costGold: 0, costElixir: 350, buildTimeSec: 8, hp: 450 },
      { level: 2, costGold: 0, costElixir: 1000, buildTimeSec: 25, hp: 580 },
      { level: 3, costGold: 0, costElixir: 2400, buildTimeSec: 55, hp: 720 },
      { level: 4, costGold: 0, costElixir: 5000, buildTimeSec: 105, hp: 880 },
      { level: 5, costGold: 0, costElixir: 9000, buildTimeSec: 165, hp: 1060 },
    ],
  },

  wall: {
    id: 'wall',
    name: '石砌城墙',
    category: 'defense',
    size: 1,
    unlockTH: 1,
    maxCountByTH: [16, 28, 42, 58, 76],
    desc: '坚固厚重的石砌城墙，相邻城墙自动无缝咬合连成防线，1 级瞬间修建方便布阵。',
    levels: [
      { level: 1, costGold: 30, costElixir: 0, buildTimeSec: 0, hp: 260 },
      { level: 2, costGold: 100, costElixir: 0, buildTimeSec: 3, hp: 460 },
      { level: 3, costGold: 280, costElixir: 0, buildTimeSec: 8, hp: 750 },
      { level: 4, costGold: 650, costElixir: 0, buildTimeSec: 15, hp: 1150 },
      { level: 5, costGold: 1400, costElixir: 0, buildTimeSec: 25, hp: 1700 },
    ],
  },

  cannon: {
    id: 'cannon',
    name: '加农炮',
    category: 'defense',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [2, 3, 3, 4, 4],
    desc: '经典黑铁重型加农炮，火力稳健可靠，是拦截敌方突袭与肉盾的核心防线。',
    levels: [
      { level: 1, costGold: 250, costElixir: 0, buildTimeSec: 6, hp: 420, damage: 24, range: 6.2, fireRate: 1.1, splash: 0, minRange: 0 },
      { level: 2, costGold: 650, costElixir: 0, buildTimeSec: 20, hp: 560, damage: 33, range: 6.4, fireRate: 1.15, splash: 0, minRange: 0 },
      { level: 3, costGold: 1600, costElixir: 0, buildTimeSec: 50, hp: 740, damage: 45, range: 6.6, fireRate: 1.2, splash: 0, minRange: 0 },
      { level: 4, costGold: 3600, costElixir: 0, buildTimeSec: 100, hp: 960, damage: 60, range: 6.8, fireRate: 1.25, splash: 0, minRange: 0 },
      { level: 5, costGold: 7200, costElixir: 0, buildTimeSec: 160, hp: 1220, damage: 78, range: 7.0, fireRate: 1.3, splash: 0, minRange: 0 },
    ],
  },

  archertower: {
    id: 'archertower',
    name: '箭塔',
    category: 'defense',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 2, 3, 3, 4],
    desc: '高耸的木石哨塔，射程辽阔、箭矢连发迅速，精准点杀后排脆皮射手。',
    levels: [
      { level: 1, costGold: 350, costElixir: 0, buildTimeSec: 8, hp: 380, damage: 14, range: 7.5, fireRate: 1.6, splash: 0, minRange: 0 },
      { level: 2, costGold: 850, costElixir: 0, buildTimeSec: 24, hp: 500, damage: 20, range: 7.7, fireRate: 1.65, splash: 0, minRange: 0 },
      { level: 3, costGold: 2000, costElixir: 0, buildTimeSec: 55, hp: 660, damage: 28, range: 7.9, fireRate: 1.7, splash: 0, minRange: 0 },
      { level: 4, costGold: 4400, costElixir: 0, buildTimeSec: 110, hp: 860, damage: 38, range: 8.1, fireRate: 1.75, splash: 0, minRange: 0 },
      { level: 5, costGold: 8500, costElixir: 0, buildTimeSec: 165, hp: 1100, damage: 50, range: 8.3, fireRate: 1.8, splash: 0, minRange: 0 },
    ],
  },

  mortar: {
    id: 'mortar',
    name: '迫击炮',
    category: 'defense',
    size: 2,
    unlockTH: 2,
    maxCountByTH: [0, 1, 1, 2, 2],
    desc: '超远射程的重型曲射迫击炮，重弹落地范围轰炸人群，但近身存在盲区。',
    levels: [
      { level: 1, costGold: 900, costElixir: 0, buildTimeSec: 10, hp: 460, damage: 58, range: 9.0, fireRate: 0.28, splash: 1.8, minRange: 2.8 },
      { level: 2, costGold: 2100, costElixir: 0, buildTimeSec: 28, hp: 600, damage: 78, range: 9.2, fireRate: 0.29, splash: 1.85, minRange: 2.8 },
      { level: 3, costGold: 4200, costElixir: 0, buildTimeSec: 65, hp: 780, damage: 102, range: 9.4, fireRate: 0.30, splash: 1.9, minRange: 2.8 },
      { level: 4, costGold: 7800, costElixir: 0, buildTimeSec: 120, hp: 1000, damage: 132, range: 9.6, fireRate: 0.31, splash: 1.95, minRange: 2.8 },
      { level: 5, costGold: 13500, costElixir: 0, buildTimeSec: 175, hp: 1260, damage: 168, range: 9.8, fireRate: 0.32, splash: 2.0, minRange: 2.8 },
    ],
  },

  wizardtower: {
    id: 'wizardtower',
    name: '法师塔',
    category: 'defense',
    size: 2,
    unlockTH: 3,
    maxCountByTH: [0, 0, 1, 2, 2],
    desc: '螺旋石塔顶端的奥术晶球，对密集进攻的敌军持续轰出高爆奥术范围魔法。',
    levels: [
      { level: 1, costGold: 2200, costElixir: 0, buildTimeSec: 10, hp: 540, damage: 30, range: 5.6, fireRate: 0.8, splash: 1.35, minRange: 0 },
      { level: 2, costGold: 4200, costElixir: 0, buildTimeSec: 30, hp: 700, damage: 42, range: 5.8, fireRate: 0.82, splash: 1.4, minRange: 0 },
      { level: 3, costGold: 7600, costElixir: 0, buildTimeSec: 70, hp: 900, damage: 56, range: 6.0, fireRate: 0.85, splash: 1.45, minRange: 0 },
      { level: 4, costGold: 12000, costElixir: 0, buildTimeSec: 125, hp: 1150, damage: 74, range: 6.2, fireRate: 0.88, splash: 1.5, minRange: 0 },
      { level: 5, costGold: 17500, costElixir: 0, buildTimeSec: 180, hp: 1450, damage: 96, range: 6.4, fireRate: 0.9, splash: 1.55, minRange: 0 },
    ],
  },
};

export const BUILDING_LIST = Object.values(BUILDINGS);

export const TROOPS = {
  barbarian: {
    id: 'barbarian',
    name: '狂战野蛮人',
    roleClass: 'assassin',
    roleTag: '近战突袭',
    unlockTH: 1,
    housing: 1,
    trainCostElixir: 25,
    trainTimeSec: 2,
    speed: 2.1,
    range: 0.75,
    attackRate: 1.0,
    preferredTarget: 'any',
    splash: 0,
    wallMultiplier: 1,
    resourceMultiplier: 1,
    desc: '手持重剑的无畏勇士，攻守均衡造价低，适合结队冲锋撕开突破口。',
    levels: [
      { level: 1, hp: 95, dps: 18, upgradeCostElixir: 0 },
      { level: 2, hp: 125, dps: 24, upgradeCostElixir: 600 },
      { level: 3, hp: 165, dps: 32, upgradeCostElixir: 1600 },
      { level: 4, hp: 215, dps: 43, upgradeCostElixir: 3600 },
      { level: 5, hp: 280, dps: 56, upgradeCostElixir: 7200 },
    ],
  },

  archer: {
    id: 'archer',
    name: '精灵弓箭手',
    roleClass: 'marksman',
    roleTag: '远程射手',
    unlockTH: 1,
    housing: 1,
    trainCostElixir: 35,
    trainTimeSec: 2,
    speed: 2.25,
    range: 3.6,
    attackRate: 1.1,
    preferredTarget: 'any',
    splash: 0,
    wallMultiplier: 1,
    resourceMultiplier: 1,
    desc: '百步穿杨的精灵射手，可隔着城墙远程点杀建筑，搭配前排肉盾威力倍增。',
    levels: [
      { level: 1, hp: 52, dps: 16, upgradeCostElixir: 0 },
      { level: 2, hp: 68, dps: 22, upgradeCostElixir: 700 },
      { level: 3, hp: 90, dps: 30, upgradeCostElixir: 1800 },
      { level: 4, hp: 118, dps: 40, upgradeCostElixir: 4000 },
      { level: 5, hp: 155, dps: 52, upgradeCostElixir: 7800 },
    ],
  },

  giant: {
    id: 'giant',
    name: '重甲巨人',
    roleClass: 'tank',
    roleTag: '前排肉盾',
    unlockTH: 2,
    housing: 5,
    trainCostElixir: 180,
    trainTimeSec: 5,
    speed: 1.35,
    range: 0.85,
    attackRate: 0.55,
    preferredTarget: 'defense',
    splash: 0,
    wallMultiplier: 1,
    resourceMultiplier: 1,
    desc: '体格魁梧的钢铁壁垒，血厚防高且优先直扑加农炮与箭塔，为后排扛下火力。',
    levels: [
      { level: 1, hp: 480, dps: 24, upgradeCostElixir: 0 },
      { level: 2, hp: 640, dps: 33, upgradeCostElixir: 1200 },
      { level: 3, hp: 860, dps: 45, upgradeCostElixir: 2800 },
      { level: 4, hp: 1140, dps: 60, upgradeCostElixir: 5600 },
      { level: 5, hp: 1500, dps: 78, upgradeCostElixir: 10000 },
    ],
  },

  goblin: {
    id: 'goblin',
    name: '影刃掠夺者',
    roleClass: 'assassin',
    roleTag: '极速突袭',
    unlockTH: 2,
    housing: 1,
    trainCostElixir: 30,
    trainTimeSec: 2,
    speed: 3.45,
    range: 0.7,
    attackRate: 1.25,
    preferredTarget: 'resource',
    splash: 0,
    wallMultiplier: 1,
    resourceMultiplier: 2,
    desc: '疾风般的哥布林潜行者，直扑金矿与储金罐，对资源建筑造成双倍破坏。',
    levels: [
      { level: 1, hp: 60, dps: 20, upgradeCostElixir: 0 },
      { level: 2, hp: 80, dps: 27, upgradeCostElixir: 800 },
      { level: 3, hp: 108, dps: 36, upgradeCostElixir: 2000 },
      { level: 4, hp: 142, dps: 48, upgradeCostElixir: 4400 },
      { level: 5, hp: 188, dps: 64, upgradeCostElixir: 8500 },
    ],
  },

  wallbreaker: {
    id: 'wallbreaker',
    name: '爆破炸弹人',
    roleClass: 'assassin',
    roleTag: '破墙突袭',
    unlockTH: 2,
    housing: 2,
    trainCostElixir: 120,
    trainTimeSec: 3,
    speed: 2.55,
    range: 0.9,
    attackRate: 1.0,
    preferredTarget: 'wall',
    splash: 1.5,
    wallMultiplier: 14,
    resourceMultiplier: 1,
    desc: '抱着巨型黑铁炸弹冲向城墙，瞬间炸开大缺口引导大军长驱直入。',
    levels: [
      { level: 1, hp: 48, dps: 38, upgradeCostElixir: 0 },
      { level: 2, hp: 64, dps: 54, upgradeCostElixir: 1100 },
      { level: 3, hp: 84, dps: 76, upgradeCostElixir: 2600 },
      { level: 4, hp: 110, dps: 106, upgradeCostElixir: 5200 },
      { level: 5, hp: 145, dps: 145, upgradeCostElixir: 9500 },
    ],
  },
};

export const TROOP_ORDER = ['barbarian', 'archer', 'giant', 'goblin', 'wallbreaker'];

export const SPELLS = {
  rage: {
    id: 'rage',
    name: '狂暴法术',
    unlockTH: 2,
    costElixir: 260,
    radius: 3.6,
    durationSec: 12,
    power: 1.55,
    speedBoost: 0.55,
    attackRateBoost: 0.65,
    damageBoost: 0.35,
    color: '#c084fc',
    desc: '降下紫色狂暴魔法阵，圈内友军移速+55%、攻速+65%、攻击+35%，持续12秒。',
  },
  heal: {
    id: 'heal',
    name: '治疗法术',
    unlockTH: 2,
    costElixir: 260,
    radius: 3.6,
    durationSec: 10,
    power: 68,
    healPerSec: 68,
    color: '#34d399',
    desc: '降下金翠疗愈法阵，每秒为圈内友军持续恢复大量生命值，稳住前排肉盾。',
  },
};

export const SPELL_ORDER = ['rage', 'heal'];

// ==================== 赛博之城 8 大英雄弈子 ====================

export const HEROES = {
  poppy: {
    id: 'poppy',
    name: '铁壁·波比',
    title: '像素壁垒',
    cost: 1,
    color: '#f43f5e',
    accent: '#22d3ee',
    traits: ['cyberboss', 'bastion'],
    roleClass: 'tank',
    role: '肉盾·护盾壁垒',
    range: 0.95,
    speed: 1.95,
    attackRate: 0.85,
    maxMana: 70,
    startMana: 25,
    skillName: '霓虹盾投',
    skillDesc: '掷出回旋全息盾穿刺敌人并获厚重护盾',
    shopWeightByTH: [42, 34, 24, 18, 12],
    stars: [
      { star: 1, hp: 560, dps: 36, skillPower: 145, shield: 220 },
      { star: 2, hp: 1020, dps: 62, skillPower: 260, shield: 400 },
      { star: 3, hp: 1850, dps: 108, skillPower: 460, shield: 740 },
    ],
  },

  jinx: {
    id: 'jinx',
    name: '涂鸦·金克丝',
    title: '霓虹暴走',
    cost: 2,
    color: '#ec4899',
    accent: '#a3e635',
    traits: ['streetdemon', 'rapidfire'],
    roleClass: 'marksman',
    role: '射手·范围爆破',
    range: 4.2,
    speed: 2.25,
    attackRate: 1.15,
    maxMana: 65,
    startMana: 20,
    skillName: '霓虹爆弹',
    skillDesc: '发射高爆涂鸦火箭引爆大范围溅射伤害',
    shopWeightByTH: [32, 30, 26, 20, 14],
    stars: [
      { star: 1, hp: 360, dps: 52, skillPower: 175, shield: 0 },
      { star: 2, hp: 650, dps: 92, skillPower: 315, shield: 0 },
      { star: 3, hp: 1180, dps: 162, skillPower: 560, shield: 0 },
    ],
  },

  vayne: {
    id: 'vayne',
    name: '疾电·薇恩',
    title: '圣银猎手',
    cost: 2,
    color: '#38bdf8',
    accent: '#f8fafc',
    traits: ['animasquad', 'rapidfire'],
    roleClass: 'marksman',
    role: '射手·穿甲真伤',
    range: 4.4,
    speed: 2.4,
    attackRate: 1.25,
    maxMana: 55,
    startMana: 15,
    skillName: '圣银激光弩',
    skillDesc: '战术侧闪并三连圣银激光造成穿甲真伤',
    shopWeightByTH: [20, 24, 24, 20, 14],
    stars: [
      { star: 1, hp: 340, dps: 56, skillPower: 165, shield: 0 },
      { star: 2, hp: 620, dps: 98, skillPower: 295, shield: 0 },
      { star: 3, hp: 1120, dps: 174, skillPower: 530, shield: 0 },
    ],
  },

  leona: {
    id: 'leona',
    name: '光棱·蕾欧娜',
    title: '炽日棱镜',
    cost: 3,
    color: '#f59e0b',
    accent: '#fef08a',
    traits: ['animasquad', 'bastion'],
    roleClass: 'tank',
    role: '肉盾·日炎群控',
    range: 1.0,
    speed: 1.85,
    attackRate: 0.75,
    maxMana: 80,
    startMana: 30,
    skillName: '日炎轨道炮',
    skillDesc: '天降日炎光柱群晕灼烧并获减伤护盾',
    shopWeightByTH: [6, 16, 22, 22, 16],
    stars: [
      { star: 1, hp: 780, dps: 44, skillPower: 210, shield: 320 },
      { star: 2, hp: 1420, dps: 76, skillPower: 380, shield: 580 },
      { star: 3, hp: 2560, dps: 132, skillPower: 680, shield: 1050 },
    ],
  },

  zeri: {
    id: 'zeri',
    name: '脉冲·泽丽',
    title: '高压电弧',
    cost: 3,
    color: '#a3e635',
    accent: '#22d3ee',
    traits: ['exotech', 'rapidfire'],
    roleClass: 'assassin',
    role: '突袭·电弧穿插',
    range: 2.6,
    speed: 2.85,
    attackRate: 1.3,
    maxMana: 60,
    startMana: 20,
    skillName: '超载连锁电弧',
    skillDesc: '超频过载普攻弹射最多3目标高压电链',
    shopWeightByTH: [6, 16, 22, 22, 16],
    stars: [
      { star: 1, hp: 420, dps: 64, skillPower: 185, shield: 0 },
      { star: 2, hp: 760, dps: 114, skillPower: 335, shield: 0 },
      { star: 3, hp: 1380, dps: 202, skillPower: 600, shield: 0 },
    ],
  },

  neeko: {
    id: 'neeko',
    name: '彩焰·妮蔻',
    title: '全息幻彩',
    cost: 4,
    color: '#c084fc',
    accent: '#f472b6',
    traits: ['streetdemon', 'bastion'],
    roleClass: 'mage',
    role: '法师·群控护盾',
    range: 1.35,
    speed: 2.05,
    attackRate: 0.85,
    maxMana: 75,
    startMana: 30,
    skillName: '全息涂鸦怒放',
    skillDesc: '三段扩散荧光花波群晕敌阵并获护盾',
    shopWeightByTH: [0, 6, 14, 20, 20],
    stars: [
      { star: 1, hp: 960, dps: 58, skillPower: 260, shield: 420 },
      { star: 2, hp: 1750, dps: 102, skillPower: 470, shield: 760 },
      { star: 3, hp: 3150, dps: 180, skillPower: 850, shield: 1380 },
    ],
  },

  kobuko: {
    id: 'kobuko',
    name: '超频·可酷伯',
    title: '终极机甲',
    cost: 5,
    color: '#fb7185',
    accent: '#fbbf24',
    traits: ['cyberboss', 'streetdemon'],
    roleClass: 'tank',
    role: '肉盾·终极巨擘',
    range: 1.15,
    speed: 1.95,
    attackRate: 0.9,
    maxMana: 85,
    startMana: 35,
    skillName: '终极BOSS重拳',
    skillDesc: '跃击重砸巨型冲击波，残血触发狂暴护盾',
    shopWeightByTH: [0, 2, 6, 12, 18],
    stars: [
      { star: 1, hp: 1280, dps: 82, skillPower: 340, shield: 520 },
      { star: 2, hp: 2320, dps: 146, skillPower: 610, shield: 940 },
      { star: 3, hp: 4200, dps: 260, skillPower: 1120, shield: 1720 },
    ],
  },

  garen: {
    id: 'garen',
    name: '网神·盖伦',
    title: '网络之神',
    cost: 5,
    color: '#fbbf24',
    accent: '#22d3ee',
    traits: ['godofnet', 'exotech'],
    roleClass: 'assassin',
    role: '突袭·圣剑统帅',
    range: 1.3,
    speed: 2.15,
    attackRate: 0.95,
    maxMana: 80,
    startMana: 35,
    skillName: '封禁数据浪潮',
    skillDesc: '扇形金色数据风暴真伤，全队回蓝加速',
    shopWeightByTH: [0, 2, 6, 12, 18],
    stars: [
      { star: 1, hp: 1220, dps: 88, skillPower: 360, shield: 480 },
      { star: 2, hp: 2220, dps: 158, skillPower: 650, shield: 860 },
      { star: 3, hp: 4000, dps: 280, skillPower: 1180, shield: 1580 },
    ],
  },
};

export const HERO_ORDER = ['poppy', 'jinx', 'vayne', 'leona', 'zeri', 'neeko', 'kobuko', 'garen'];

// ==================== 7 大赛博羁绊系统 ====================

export const TRAITS = {
  exotech: {
    id: 'exotech',
    name: '源计划',
    color: '#22d3ee',
    icon: 'exotech',
    thresholds: [2],
    desc: '源计划弈子攻速+35%，每3秒向周围释放赛博线圈范围电击伤害。',
    tiers: [
      { count: 2, label: '2', effectDesc: '源计划弈子攻速 +35%，每 3 秒释放赛博线圈电击' },
    ],
  },
  streetdemon: {
    id: 'streetdemon',
    name: '街头恶魔',
    color: '#ec4899',
    icon: 'streetdemon',
    thresholds: [2, 3],
    desc: '在战场绘出荧光涂鸦签名格，踏入友军获得攻击与生命增幅（街头恶魔翻倍）。',
    tiers: [
      { count: 2, label: '2', effectDesc: '生成 3 处签名格：攻击 +16%、生命 +16%（街头恶魔翻倍）' },
      { count: 3, label: '3', effectDesc: '生成 5 处签名格：攻击 +28%、生命 +28%（街头恶魔翻倍）' },
    ],
  },
  animasquad: {
    id: 'animasquad',
    name: '幻灵战队',
    color: '#38bdf8',
    icon: 'animasquad',
    thresholds: [2],
    desc: '每4秒召唤幻灵轨道武器精准轰击敌方高威胁目标，威力随战队总星级提升。',
    tiers: [
      { count: 2, label: '2', effectDesc: '每 4 秒召唤幻灵轨道空袭精准打击高威胁目标' },
    ],
  },
  cyberboss: {
    id: 'cyberboss',
    name: '赛博老大',
    color: '#f43f5e',
    icon: 'cyberboss',
    thresholds: [2],
    desc: '最强赛博老大进化终极形态：生命值+40%、体型强化、大招范围+45%。',
    tiers: [
      { count: 2, label: '2', effectDesc: '最强赛博老大进化终极形态：生命 +40%，大招范围 +45%' },
    ],
  },
  godofnet: {
    id: 'godofnet',
    name: '网络之神',
    color: '#fbbf24',
    icon: 'godofnet',
    thresholds: [1],
    desc: '掌控全城数据流，我方全队回蓝速度+25%、攻速+18%。',
    tiers: [
      { count: 1, label: '1', effectDesc: '全队回蓝 +25%、攻速 +18%' },
    ],
  },
  bastion: {
    id: 'bastion',
    name: '重装壁垒',
    color: '#94a3b8',
    icon: 'bastion',
    thresholds: [2],
    desc: '全队获得 18% 伤害减免，重装壁垒弈子登场额外获得 22% 最大生命护盾。',
    tiers: [
      { count: 2, label: '2', effectDesc: '全队减伤 18%，重装弈子开战自带 22% 护盾' },
    ],
  },
  rapidfire: {
    id: 'rapidfire',
    name: '火力狂徒',
    color: '#a3e635',
    icon: 'rapidfire',
    thresholds: [2],
    desc: '火力狂徒每次普攻叠加 8% 攻速（最高 8 层），持续倾泻密集弹幕。',
    tiers: [
      { count: 2, label: '2', effectDesc: '每次普攻叠加 +8% 攻速，最高叠加 8 层' },
    ],
  },
};

export const TRAIT_ORDER = ['godofnet', 'cyberboss', 'streetdemon', 'exotech', 'animasquad', 'bastion', 'rapidfire'];

export function computeActiveTraits(heroList = []) {
  const uniqueHeroBestStar = new Map();
  for (const item of heroList || []) {
    const heroId = typeof item === 'string' ? item : item?.heroId;
    if (!heroId || !HEROES[heroId]) continue;
    const star = typeof item === 'object' && item?.star ? Math.max(1, Math.min(3, item.star)) : 1;
    const prev = uniqueHeroBestStar.get(heroId) || 0;
    if (star > prev) uniqueHeroBestStar.set(heroId, star);
  }

  const counts = Object.create(null);
  const starsMap = Object.create(null);
  for (const [heroId, star] of uniqueHeroBestStar.entries()) {
    const cfg = HEROES[heroId];
    for (const tid of cfg.traits) {
      counts[tid] = (counts[tid] || 0) + 1;
      starsMap[tid] = (starsMap[tid] || 0) + star;
    }
  }

  const list = [];
  for (const tid of TRAIT_ORDER) {
    const count = counts[tid] || 0;
    if (count <= 0) continue;
    const tCfg = TRAITS[tid];
    let tier = 0;
    let nextThreshold = tCfg.thresholds[0];
    for (let i = 0; i < tCfg.thresholds.length; i++) {
      if (count >= tCfg.thresholds[i]) {
        tier = i + 1;
        nextThreshold = tCfg.thresholds[i + 1] || tCfg.thresholds[i];
      }
    }
    list.push({
      id: tCfg.id,
      name: tCfg.name,
      color: tCfg.color,
      icon: tCfg.icon,
      count,
      totalStars: starsMap[tid] || 0,
      active: tier > 0,
      tier,
      nextThreshold,
      thresholds: tCfg.thresholds,
      desc: tCfg.desc,
      tiers: tCfg.tiers,
    });
  }

  list.sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    if (b.tier !== a.tier) return b.tier - a.tier;
    if (b.count !== a.count) return b.count - a.count;
    return TRAIT_ORDER.indexOf(a.id) - TRAIT_ORDER.indexOf(b.id);
  });

  return list;
}

// ==================== 12 个黑客入侵协议强化（肉鸽三选一） ====================

export const HACK_AUGMENTS = [
  {
    id: 'hack_mana_surge',
    name: '蓝量过载',
    tier: 'silver',
    tierLabel: '银阶协议',
    color: '#94a3b8',
    icon: 'mana',
    desc: '所有出战弈子开局额外获得 35 点初始蓝量，闪电起手释放大招。',
    effectKey: 'startManaBoost',
    params: { bonusMana: 35 },
  },
  {
    id: 'hack_holo_clone',
    name: '全息镜像',
    tier: 'prismatic',
    tierLabel: '棱彩协议',
    color: '#f472b6',
    icon: 'clone',
    desc: '最强弈子（优先 2★ 及以上）登场时召唤 1 名半透明全息分身并肩作战！',
    effectKey: 'holoClone',
    params: { hpRatio: 0.58, dpsRatio: 0.62, minStar: 1 },
  },
  {
    id: 'hack_data_swarm',
    name: '暗网虫群',
    tier: 'gold',
    tierLabel: '金阶协议',
    color: '#fbbf24',
    icon: 'swarm',
    desc: '每摧毁 1 座敌方建筑（不含防壁），立即在废墟召唤 2 名数据窃贼继续冲锋！',
    effectKey: 'spawnOnDestroy',
    params: { troopId: 'goblin', count: 2 },
  },
  {
    id: 'hack_neon_graffiti',
    name: '涂鸦狂潮',
    tier: 'silver',
    tierLabel: '银阶协议',
    color: '#ec4899',
    icon: 'graffiti',
    desc: '战场额外绘出 3 个强攻增益符文格，驻足的友军攻击 +25%、生命 +20%。',
    effectKey: 'extraPaintedHexes',
    params: { count: 3, atkBonus: 0.25, hpBonus: 0.2 },
  },
  {
    id: 'hack_emp_blackout',
    name: 'EMP 瘫痪协议',
    tier: 'gold',
    tierLabel: '金阶协议',
    color: '#22d3ee',
    icon: 'emp',
    desc: '开战前 7 秒释放电磁脉冲，直接瘫痪敌方最多 3 座最高威胁防御塔！',
    effectKey: 'openingEmp',
    params: { durationSec: 7, maxTargets: 3 },
  },
  {
    id: 'hack_bounty_double',
    name: '黑市翻倍漏洞',
    tier: 'gold',
    tierLabel: '金阶协议',
    color: '#fbbf24',
    icon: 'bounty',
    desc: '本次远征掠夺金币与圣水提升 75%，每波通关额外掉落 35 枚赛博芯片。',
    effectKey: 'lootMultiplier',
    params: { goldMult: 1.75, elixirMult: 1.75, bonusChips: 35 },
  },
  {
    id: 'hack_vamp_shield',
    name: '纳米汲取护盾',
    tier: 'silver',
    tierLabel: '银阶协议',
    color: '#34d399',
    icon: 'shield',
    desc: '我方英雄弈子获得 25% 伤害吸血，且登场自带最大生命值 25% 的纳米护盾。',
    effectKey: 'heroLifestealShield',
    params: { lifesteal: 0.25, openingShieldPct: 0.25 },
  },
  {
    id: 'hack_chain_arc',
    name: '高压电弧矩阵',
    tier: 'prismatic',
    tierLabel: '棱彩协议',
    color: '#a3e635',
    icon: 'arc',
    desc: '我方英雄每第 3 次攻击触发青蓝连锁闪电，弹射 3 个目标造成 65% 额外伤害！',
    effectKey: 'chainLightning',
    params: { everyHits: 3, bounces: 3, dmgPct: 0.65 },
  },
  {
    id: 'hack_overclock_army',
    name: '全军超频指令',
    tier: 'silver',
    tierLabel: '银阶协议',
    color: '#38bdf8',
    icon: 'haste',
    desc: '全体战术部队与英雄弈子移速 +28%、攻速 +28%，疾速碾压敌方防线。',
    effectKey: 'globalHaste',
    params: { speedBonus: 0.28, atkRateBonus: 0.28 },
  },
  {
    id: 'hack_wall_melter',
    name: '激光熔解病毒',
    tier: 'silver',
    tierLabel: '银阶协议',
    color: '#fb7185',
    icon: 'wallmelt',
    desc: '全军对石砌城墙造成 2.8 倍爆破伤害，且开战免费支援 2 名爆破炸弹人。',
    effectKey: 'wallDamageMult',
    params: { mult: 2.8, bonusWallbreakers: 2 },
  },
  {
    id: 'hack_orbital_strike',
    name: '轨道支援权限',
    tier: 'prismatic',
    tierLabel: '棱彩协议',
    color: '#c084fc',
    icon: 'orbital',
    desc: '每 5.5 秒从近地轨道降下高能离子光柱，精准轰击敌方高威胁防御塔！',
    effectKey: 'periodicOrbital',
    params: { intervalSec: 5.5, damage: 260, radius: 2.2 },
  },
  {
    id: 'hack_cyber_regen',
    name: '量子回能回路',
    tier: 'gold',
    tierLabel: '金阶协议',
    color: '#22d3ee',
    icon: 'regen',
    desc: '我方所有弈子每秒自动回复 8 点蓝量与 22 点生命值，技能连发续航拉满。',
    effectKey: 'manaRegenPerSec',
    params: { manaPerSec: 8, healPerSec: 22 },
  },
];

// ==================== 段位与成长任务 ====================

export const LEAGUES = [
  { id: 'bronze', minTrophies: 0, name: '青铜联赛', badgeColor: '#cd7f32', bonusGold: 180, bonusElixir: 180 },
  { id: 'silver', minTrophies: 300, name: '白银联赛', badgeColor: '#cbd5e1', bonusGold: 420, bonusElixir: 420 },
  { id: 'gold', minTrophies: 700, name: '黄金联赛', badgeColor: '#f59e0b', bonusGold: 850, bonusElixir: 850 },
  { id: 'crystal', minTrophies: 1200, name: '水晶联赛', badgeColor: '#a855f7', bonusGold: 1500, bonusElixir: 1500 },
  { id: 'master', minTrophies: 1800, name: '大师联赛', badgeColor: '#ef4444', bonusGold: 2600, bonusElixir: 2600 },
  { id: 'champion', minTrophies: 2500, name: '赛博王者', badgeColor: '#22d3ee', bonusGold: 4200, bonusElixir: 4200 },
];

export function getLeague(trophies = 0) {
  const value = Math.max(0, Number(trophies) || 0);
  let matched = LEAGUES[0];
  for (let i = 0; i < LEAGUES.length; i++) {
    if (value >= LEAGUES[i].minTrophies) {
      matched = LEAGUES[i];
    }
  }
  return matched;
}

export const QUESTS = [
  {
    id: 'q_collect_1',
    name: '初尝丰收',
    desc: '从部落金矿与圣水收集器累计收取 500 点资源',
    metric: 'resourcesCollected',
    target: 500,
    rewardGold: 220,
    rewardElixir: 220,
    rewardChips: 25,
    rewardGems: 10,
  },
  {
    id: 'q_recruit_hero',
    name: '酒馆招募',
    desc: '在英雄酒馆累计招募 3 名赛博之城英雄',
    metric: 'heroesRecruited',
    target: 3,
    rewardGold: 360,
    rewardElixir: 300,
    rewardChips: 40,
    rewardGems: 15,
  },
  {
    id: 'q_star_up_2',
    name: '三合一升星',
    desc: '集齐 3 张同名同星英雄，合成 1 位 2★ 英雄',
    metric: 'maxHeroStar',
    target: 2,
    rewardGold: 550,
    rewardElixir: 450,
    rewardChips: 60,
    rewardGems: 20,
  },
  {
    id: 'q_train_1',
    name: '整备军团',
    desc: '在部落兵营累计训练 15 名部落士兵',
    metric: 'troopsTrained',
    target: 15,
    rewardGold: 260,
    rewardElixir: 320,
    rewardChips: 25,
    rewardGems: 10,
  },
  {
    id: 'q_first_win',
    name: '初战告捷',
    desc: '在部落战役或随机掠夺中赢得第 1 场攻城胜利',
    metric: 'attacksWon',
    target: 1,
    rewardGold: 400,
    rewardElixir: 400,
    rewardChips: 35,
    rewardGems: 15,
  },
  {
    id: 'q_arena_win_1',
    name: '弈战首胜',
    desc: '在 6×4 弈子竞技场赢得 1 场英雄对决',
    metric: 'arenaWins',
    target: 1,
    rewardGold: 500,
    rewardElixir: 450,
    rewardChips: 55,
    rewardGems: 20,
  },
  {
    id: 'q_hack_clear_1',
    name: '秘境破壁者',
    desc: '完整通关 1 次 5 波「秘境强化」远征',
    metric: 'hackRunsWon',
    target: 1,
    rewardGold: 900,
    rewardElixir: 900,
    rewardChips: 90,
    rewardGems: 30,
  },
  {
    id: 'q_three_star_1',
    name: '完美清场',
    desc: '在攻城战斗中取得 1 次三星完胜',
    metric: 'threeStarWins',
    target: 1,
    rewardGold: 500,
    rewardElixir: 500,
    rewardChips: 40,
    rewardGems: 20,
  },
  {
    id: 'q_build_walls',
    name: '坚壁清野',
    desc: '部落领地中石砌城墙总数达到 16 段',
    metric: 'wallCount',
    target: 16,
    rewardGold: 450,
    rewardElixir: 350,
    rewardChips: 30,
    rewardGems: 15,
  },
  {
    id: 'q_defense_1',
    name: '铜墙铁壁',
    desc: '成功赢得 1 次家园防线守城演练',
    metric: 'defenseWins',
    target: 1,
    rewardGold: 600,
    rewardElixir: 600,
    rewardChips: 45,
    rewardGems: 20,
  },
  {
    id: 'q_th_2',
    name: '主城扩建',
    desc: '将部落大本营升级至 2 级，解锁 3 人英雄编队与法术',
    metric: 'thLevel',
    target: 2,
    rewardGold: 750,
    rewardElixir: 750,
    rewardChips: 50,
    rewardGems: 25,
  },
  {
    id: 'q_upgrade_troop',
    name: '奥术强化',
    desc: '累计完成 1 次部落兵种科技升级',
    metric: 'troopUpgrades',
    target: 1,
    rewardGold: 650,
    rewardElixir: 650,
    rewardChips: 40,
    rewardGems: 20,
  },
  {
    id: 'q_campaign_12',
    name: '横扫绿野',
    desc: '在部落战役中累计获得 12 颗星',
    metric: 'campaignTotalStars',
    target: 12,
    rewardGold: 1300,
    rewardElixir: 1300,
    rewardChips: 80,
    rewardGems: 30,
  },
  {
    id: 'q_th_3',
    name: '雄城崛起',
    desc: '将部落大本营升级至 3 级，解锁法师塔与 4 人编队',
    metric: 'thLevel',
    target: 3,
    rewardGold: 1800,
    rewardElixir: 1800,
    rewardChips: 90,
    rewardGems: 40,
  },
  {
    id: 'q_trophies_300',
    name: '白银统帅',
    desc: '掠夺奖杯数达到 300，晋升白银联赛',
    metric: 'trophies',
    target: 300,
    rewardGold: 1500,
    rewardElixir: 1500,
    rewardChips: 75,
    rewardGems: 35,
  },
  {
    id: 'q_defense_3',
    name: '防线统帅',
    desc: '累计赢得 3 次家园防线守城演练',
    metric: 'defenseWins',
    target: 3,
    rewardGold: 2200,
    rewardElixir: 2200,
    rewardChips: 100,
    rewardGems: 45,
  },
  {
    id: 'q_th_4',
    name: '黄金帝国',
    desc: '将部落大本营升级至 4 级，解锁 5 人英雄编队',
    metric: 'thLevel',
    target: 4,
    rewardGold: 4000,
    rewardElixir: 4000,
    rewardChips: 140,
    rewardGems: 60,
  },
  {
    id: 'q_campaign_30',
    name: '绿野霸主',
    desc: '在部落战役中累计获得 30 颗星',
    metric: 'campaignTotalStars',
    target: 30,
    rewardGold: 6500,
    rewardElixir: 6500,
    rewardChips: 220,
    rewardGems: 100,
  },
];

// ==================== 建筑防重叠布局工具 ====================

function createOccupancyGrid() {
  const grid = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    grid.push(new Array(GRID_SIZE).fill(false));
  }
  return grid;
}

function canOccupy(grid, x, y, size, minPad = 0) {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (x < minPad || y < minPad || x + size > GRID_SIZE - minPad || y + size > GRID_SIZE - minPad) {
    return false;
  }
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      if (grid[y + dy][x + dx]) return false;
    }
  }
  return true;
}

function markOccupy(grid, x, y, size) {
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      grid[y + dy][x + dx] = true;
    }
  }
}

function buildValidatedLayout(prefix, items, wallRects = [], wallPoints = []) {
  const grid = createOccupancyGrid();
  const buildings = [];
  let seq = 1;

  const tryAdd = (type, x, y, level) => {
    const cfg = BUILDINGS[type];
    if (!cfg) return false;
    const clampedLevel = Math.max(1, Math.min(cfg.levels.length, level || 1));
    if (!canOccupy(grid, x, y, cfg.size, 0)) return false;
    markOccupy(grid, x, y, cfg.size);
    buildings.push({ id: `${prefix}_${seq++}`, type, x, y, level: clampedLevel });
    return true;
  };

  for (const item of items) {
    tryAdd(item.type, item.x, item.y, item.level);
  }

  for (const rect of wallRects) {
    const { x1, y1, x2, y2, level = 1, gaps = [] } = rect;
    const gapSet = new Set(gaps.map(([gx, gy]) => `${gx},${gy}`));
    for (let x = x1; x <= x2; x++) {
      if (!gapSet.has(`${x},${y1}`)) tryAdd('wall', x, y1, level);
      if (!gapSet.has(`${x},${y2}`)) tryAdd('wall', x, y2, level);
    }
    for (let y = y1 + 1; y < y2; y++) {
      if (!gapSet.has(`${x1},${y}`)) tryAdd('wall', x1, y, level);
      if (!gapSet.has(`${x2},${y}`)) tryAdd('wall', x2, y, level);
    }
  }

  for (const wp of wallPoints) {
    tryAdd('wall', wp[0], wp[1], wp[2] || 1);
  }

  return buildings;
}

// 12 个手工排布、零重叠零缺口的赛博都市单人战役据点
export const CAMPAIGN_LEVELS = [
  {
    id: 1,
    name: '绿林前哨',
    subtitle: '初入绿野部落，一鼓作气夺下首胜',
    difficulty: '新手',
    thLevel: 1,
    rewardGold: 650,
    rewardElixir: 650,
    rewardChips: 25,
    rewardGems: 10,
    buildings: buildValidatedLayout(
      'c1',
      [
        { type: 'townhall', x: 7, y: 7, level: 1 },
        { type: 'cannon', x: 10, y: 8, level: 1 },
        { type: 'goldmine', x: 5, y: 7, level: 1 },
        { type: 'collector', x: 8, y: 10, level: 1 },
        { type: 'goldstorage', x: 7, y: 5, level: 1 },
      ],
      [],
      [[10, 10, 1], [11, 10, 1], [12, 10, 1], [12, 9, 1]]
    ),
  },
  {
    id: 2,
    name: '双塔渡口',
    subtitle: '加农炮与箭塔协防，分散小队突破',
    difficulty: '简单',
    thLevel: 1,
    rewardGold: 900,
    rewardElixir: 900,
    rewardChips: 30,
    rewardGems: 12,
    buildings: buildValidatedLayout(
      'c2',
      [
        { type: 'townhall', x: 7, y: 7, level: 1 },
        { type: 'cannon', x: 5, y: 8, level: 1 },
        { type: 'archertower', x: 10, y: 7, level: 1 },
        { type: 'goldmine', x: 5, y: 5, level: 1 },
        { type: 'collector', x: 11, y: 10, level: 1 },
        { type: 'goldstorage', x: 8, y: 5, level: 1 },
        { type: 'elixirstorage', x: 7, y: 10, level: 1 },
      ],
      [],
      [
        [4, 7, 1], [4, 8, 1], [4, 9, 1], [4, 10, 1],
        [5, 10, 1], [6, 10, 1], [10, 10, 1], [11, 9, 1], [12, 9, 1], [12, 8, 1],
      ]
    ),
  },
  {
    id: 3,
    name: '石墙营垒',
    subtitle: '石砌城墙初次合围，破门直取大本营',
    difficulty: '简单',
    thLevel: 2,
    rewardGold: 1300,
    rewardElixir: 1300,
    rewardChips: 35,
    rewardGems: 15,
    buildings: buildValidatedLayout(
      'c3',
      [
        { type: 'townhall', x: 7, y: 7, level: 2 },
        { type: 'cannon', x: 5, y: 7, level: 1 },
        { type: 'cannon', x: 10, y: 8, level: 1 },
        { type: 'archertower', x: 8, y: 5, level: 1 },
        { type: 'goldstorage', x: 6, y: 10, level: 1 },
        { type: 'elixirstorage', x: 9, y: 10, level: 1 },
        { type: 'goldmine', x: 1, y: 6, level: 2 },
        { type: 'collector', x: 14, y: 9, level: 2 },
      ],
      [{ x1: 4, y1: 4, x2: 12, y2: 12, level: 1, gaps: [[8, 12]] }]
    ),
  },
  {
    id: 4,
    name: '烽火炮台',
    subtitle: '迫击炮远程轰炸，切忌兵力扎堆',
    difficulty: '普通',
    thLevel: 2,
    rewardGold: 1750,
    rewardElixir: 1750,
    rewardChips: 42,
    rewardGems: 18,
    buildings: buildValidatedLayout(
      'c4',
      [
        { type: 'townhall', x: 7, y: 6, level: 2 },
        { type: 'mortar', x: 8, y: 9, level: 1 },
        { type: 'cannon', x: 5, y: 7, level: 2 },
        { type: 'archertower', x: 10, y: 7, level: 2 },
        { type: 'goldstorage', x: 6, y: 9, level: 2 },
        { type: 'elixirstorage', x: 10, y: 9, level: 2 },
        { type: 'goldmine', x: 1, y: 5, level: 2 },
        { type: 'goldmine', x: 14, y: 5, level: 2 },
        { type: 'collector', x: 1, y: 10, level: 2 },
        { type: 'collector', x: 14, y: 10, level: 2 },
      ],
      [{ x1: 4, y1: 5, x2: 12, y2: 11, level: 2 }]
    ),
  },
  {
    id: 5,
    name: '双门关隘',
    subtitle: '左右双门联防，先拆炮塔再收割',
    difficulty: '普通',
    thLevel: 2,
    rewardGold: 2300,
    rewardElixir: 2300,
    rewardChips: 50,
    rewardGems: 20,
    buildings: buildValidatedLayout(
      'c5',
      [
        { type: 'townhall', x: 7, y: 7, level: 2 },
        { type: 'mortar', x: 8, y: 5, level: 1 },
        { type: 'cannon', x: 5, y: 6, level: 2 },
        { type: 'cannon', x: 10, y: 6, level: 2 },
        { type: 'archertower', x: 5, y: 9, level: 2 },
        { type: 'archertower', x: 10, y: 9, level: 2 },
        { type: 'goldstorage', x: 7, y: 10, level: 2 },
        { type: 'elixirstorage', x: 13, y: 7, level: 2 },
        { type: 'goldmine', x: 2, y: 7, level: 2 },
        { type: 'collector', x: 7, y: 2, level: 2 },
        { type: 'barracks', x: 14, y: 11, level: 2 },
      ],
      [
        { x1: 4, y1: 4, x2: 12, y2: 12, level: 2, gaps: [[4, 8], [12, 8]] },
      ]
    ),
  },
  {
    id: 6,
    name: '奥术高塔',
    subtitle: '法师塔群伤坐镇，肉盾抗伤最稳妥',
    difficulty: '进阶',
    thLevel: 3,
    rewardGold: 3000,
    rewardElixir: 3000,
    rewardChips: 60,
    rewardGems: 25,
    buildings: buildValidatedLayout(
      'c6',
      [
        { type: 'townhall', x: 7, y: 7, level: 3 },
        { type: 'wizardtower', x: 8, y: 10, level: 1 },
        { type: 'mortar', x: 8, y: 5, level: 2 },
        { type: 'cannon', x: 5, y: 7, level: 2 },
        { type: 'cannon', x: 10, y: 7, level: 2 },
        { type: 'archertower', x: 5, y: 10, level: 2 },
        { type: 'archertower', x: 10, y: 10, level: 2 },
        { type: 'goldstorage', x: 5, y: 5, level: 2 },
        { type: 'elixirstorage', x: 10, y: 5, level: 2 },
        { type: 'goldmine', x: 2, y: 5, level: 3 },
        { type: 'goldmine', x: 2, y: 10, level: 3 },
        { type: 'collector', x: 14, y: 5, level: 3 },
        { type: 'collector', x: 14, y: 10, level: 3 },
      ],
      [{ x1: 4, y1: 4, x2: 12, y2: 12, level: 2 }]
    ),
  },
  {
    id: 7,
    name: '十字坚城',
    subtitle: '内城石墙隔断，爆破炸弹人开路显神威',
    difficulty: '进阶',
    thLevel: 3,
    rewardGold: 3900,
    rewardElixir: 3900,
    rewardChips: 72,
    rewardGems: 28,
    buildings: buildValidatedLayout(
      'c7',
      [
        { type: 'townhall', x: 7, y: 7, level: 3 },
        { type: 'wizardtower', x: 5, y: 5, level: 2 },
        { type: 'mortar', x: 10, y: 10, level: 2 },
        { type: 'cannon', x: 10, y: 5, level: 3 },
        { type: 'cannon', x: 5, y: 10, level: 3 },
        { type: 'cannon', x: 8, y: 12, level: 2 },
        { type: 'archertower', x: 7, y: 4, level: 3 },
        { type: 'archertower', x: 12, y: 8, level: 3 },
        { type: 'goldstorage', x: 4, y: 7, level: 3 },
        { type: 'elixirstorage', x: 10, y: 7, level: 3 },
        { type: 'goldmine', x: 1, y: 3, level: 3 },
        { type: 'collector', x: 15, y: 3, level: 3 },
        { type: 'goldmine', x: 1, y: 13, level: 3 },
        { type: 'collector', x: 15, y: 13, level: 3 },
      ],
      [
        { x1: 3, y1: 3, x2: 14, y2: 14, level: 3 },
      ],
      [
        [7, 6, 3], [8, 6, 3], [9, 6, 3],
        [7, 10, 3], [8, 10, 3], [9, 10, 3],
      ]
    ),
  },
  {
    id: 8,
    name: '黑石要塞',
    subtitle: '六塔交叉火力网，双层城墙密不透风',
    difficulty: '困难',
    thLevel: 3,
    rewardGold: 5000,
    rewardElixir: 5000,
    rewardChips: 85,
    rewardGems: 32,
    buildings: buildValidatedLayout(
      'c8',
      [
        { type: 'townhall', x: 7, y: 7, level: 3 },
        { type: 'wizardtower', x: 8, y: 4, level: 2 },
        { type: 'mortar', x: 8, y: 11, level: 3 },
        { type: 'cannon', x: 4, y: 7, level: 3 },
        { type: 'cannon', x: 11, y: 7, level: 3 },
        { type: 'cannon', x: 6, y: 11, level: 3 },
        { type: 'archertower', x: 5, y: 4, level: 3 },
        { type: 'archertower', x: 11, y: 4, level: 3 },
        { type: 'archertower', x: 11, y: 11, level: 3 },
        { type: 'goldstorage', x: 4, y: 10, level: 3 },
        { type: 'elixirstorage', x: 11, y: 9, level: 3 },
        { type: 'goldmine', x: 1, y: 6, level: 3 },
        { type: 'goldmine', x: 1, y: 9, level: 3 },
        { type: 'collector', x: 14, y: 6, level: 3 },
        { type: 'collector', x: 14, y: 9, level: 3 },
      ],
      [
        { x1: 3, y1: 3, x2: 13, y2: 13, level: 3 },
        { x1: 6, y1: 6, x2: 10, y2: 10, level: 3 },
      ]
    ),
  },
  {
    id: 9,
    name: '双炮高地',
    subtitle: '双迫击炮交叉轰炸，配合治疗法术推进',
    difficulty: '困难',
    thLevel: 4,
    rewardGold: 6400,
    rewardElixir: 6400,
    rewardChips: 100,
    rewardGems: 38,
    buildings: buildValidatedLayout(
      'c9',
      [
        { type: 'townhall', x: 7, y: 7, level: 4 },
        { type: 'mortar', x: 4, y: 4, level: 3 },
        { type: 'mortar', x: 10, y: 11, level: 3 },
        { type: 'wizardtower', x: 10, y: 4, level: 3 },
        { type: 'wizardtower', x: 4, y: 11, level: 3 },
        { type: 'cannon', x: 4, y: 6, level: 3 },
        { type: 'cannon', x: 11, y: 6, level: 3 },
        { type: 'cannon', x: 7, y: 11, level: 3 },
        { type: 'archertower', x: 7, y: 4, level: 3 },
        { type: 'archertower', x: 12, y: 4, level: 3 },
        { type: 'archertower', x: 4, y: 8, level: 3 },
        { type: 'goldstorage', x: 12, y: 11, level: 4 },
        { type: 'elixirstorage', x: 11, y: 8, level: 4 },
        { type: 'goldmine', x: 1, y: 7, level: 4 },
        { type: 'collector', x: 15, y: 7, level: 4 },
      ],
      [
        { x1: 3, y1: 3, x2: 14, y2: 14, level: 3 },
        { x1: 6, y1: 6, x2: 10, y2: 10, level: 4 },
      ]
    ),
  },
  {
    id: 10,
    name: '秘法星廊',
    subtitle: '重甲城墙护卫双法师塔，狂暴法术速破',
    difficulty: '精英',
    thLevel: 4,
    rewardGold: 8200,
    rewardElixir: 8200,
    rewardChips: 120,
    rewardGems: 45,
    buildings: buildValidatedLayout(
      'c10',
      [
        { type: 'townhall', x: 7, y: 7, level: 4 },
        { type: 'wizardtower', x: 4, y: 7, level: 3 },
        { type: 'wizardtower', x: 11, y: 7, level: 3 },
        { type: 'mortar', x: 8, y: 4, level: 4 },
        { type: 'mortar', x: 8, y: 11, level: 4 },
        { type: 'cannon', x: 4, y: 4, level: 4 },
        { type: 'cannon', x: 12, y: 4, level: 4 },
        { type: 'cannon', x: 4, y: 11, level: 4 },
        { type: 'cannon', x: 11, y: 11, level: 4 },
        { type: 'archertower', x: 10, y: 4, level: 4 },
        { type: 'archertower', x: 6, y: 11, level: 4 },
        { type: 'archertower', x: 11, y: 9, level: 4 },
        { type: 'goldstorage', x: 4, y: 9, level: 4 },
        { type: 'elixirstorage', x: 6, y: 4, level: 4 },
        { type: 'goldmine', x: 1, y: 7, level: 4 },
        { type: 'collector', x: 15, y: 7, level: 4 },
      ],
      [
        { x1: 3, y1: 3, x2: 14, y2: 14, level: 4 },
        { x1: 6, y1: 6, x2: 10, y2: 10, level: 4 },
      ]
    ),
  },
  {
    id: 11,
    name: '黄金王城',
    subtitle: '五级雄城全面布防，考验顶级羁绊配阵',
    difficulty: '史诗',
    thLevel: 5,
    rewardGold: 10800,
    rewardElixir: 10800,
    rewardChips: 150,
    rewardGems: 55,
    buildings: buildValidatedLayout(
      'c11',
      [
        { type: 'townhall', x: 7, y: 7, level: 5 },
        { type: 'wizardtower', x: 5, y: 3, level: 4 },
        { type: 'wizardtower', x: 10, y: 12, level: 4 },
        { type: 'mortar', x: 11, y: 3, level: 4 },
        { type: 'mortar', x: 4, y: 12, level: 4 },
        { type: 'cannon', x: 3, y: 6, level: 4 },
        { type: 'cannon', x: 12, y: 9, level: 4 },
        { type: 'cannon', x: 7, y: 3, level: 4 },
        { type: 'cannon', x: 8, y: 12, level: 4 },
        { type: 'archertower', x: 3, y: 3, level: 4 },
        { type: 'archertower', x: 12, y: 6, level: 4 },
        { type: 'archertower', x: 3, y: 9, level: 4 },
        { type: 'archertower', x: 12, y: 12, level: 4 },
        { type: 'goldstorage', x: 9, y: 3, level: 4 },
        { type: 'elixirstorage', x: 6, y: 12, level: 4 },
        { type: 'goldmine', x: 0, y: 7, level: 5 },
        { type: 'collector', x: 15, y: 7, level: 5 },
      ],
      [
        { x1: 2, y1: 2, x2: 14, y2: 14, level: 4 },
        { x1: 6, y1: 6, x2: 10, y2: 10, level: 5 },
      ]
    ),
  },
  {
    id: 12,
    name: '圣光王座',
    subtitle: '绿野终极城堡，登顶部落之巅',
    difficulty: '传说',
    thLevel: 5,
    rewardGold: 15000,
    rewardElixir: 15000,
    rewardChips: 220,
    rewardGems: 80,
    buildings: buildValidatedLayout(
      'c12',
      [
        { type: 'townhall', x: 7, y: 7, level: 5 },
        { type: 'wizardtower', x: 3, y: 7, level: 5 },
        { type: 'wizardtower', x: 12, y: 7, level: 5 },
        { type: 'mortar', x: 7, y: 3, level: 5 },
        { type: 'mortar', x: 8, y: 12, level: 5 },
        { type: 'cannon', x: 3, y: 3, level: 5 },
        { type: 'cannon', x: 11, y: 3, level: 5 },
        { type: 'cannon', x: 3, y: 12, level: 5 },
        { type: 'cannon', x: 11, y: 12, level: 5 },
        { type: 'archertower', x: 5, y: 3, level: 5 },
        { type: 'archertower', x: 3, y: 5, level: 5 },
        { type: 'archertower', x: 3, y: 9, level: 5 },
        { type: 'archertower', x: 12, y: 5, level: 5 },
        { type: 'goldstorage', x: 9, y: 3, level: 5 },
        { type: 'elixirstorage', x: 6, y: 12, level: 5 },
        { type: 'lab', x: 12, y: 9, level: 5 },
        { type: 'goldmine', x: 0, y: 7, level: 5 },
        { type: 'collector', x: 15, y: 7, level: 5 },
      ],
      [
        { x1: 2, y1: 2, x2: 14, y2: 14, level: 5 },
        { x1: 6, y1: 6, x2: 10, y2: 10, level: 5 },
      ]
    ),
  },
];

// ==================== 随机掠夺 / 黑客入侵 / 守城 / 竞技场生成器 ====================

const CLAN_PREFIXES = [
  '烈焰', '苍穹', '翡翠', '黄金', '雷霆', '赤岩', '星辰', '雄狮',
  '霜狼', '铁盾', '圣光', '青龙', '风暴', '黑石', '银月', '烽火',
];
const CLAN_SUFFIXES = [
  '部落', '城堡', '要塞', '营地', '王庭', '堡垒', '军团', '领地',
];
const RAID_SUBTITLES = [
  '金库圣水满溢，速战速决劫掠资源',
  '城墙防线严密，推荐携英雄破阵',
  '高赏金部落要塞，胜则斩获丰厚芯片',
  '绿野边境堡垒，防线侧翼存在缺口',
];

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateProceduralBase({ prefix, targetTH, defenseOffset = 0, wallPadding = 2, leaveGateChance = 0.35 }) {
  const grid = createOccupancyGrid();
  const buildings = [];
  let seq = 1;

  const tryPlace = (type, x, y, level, pad = 2) => {
    const cfg = BUILDINGS[type];
    if (!cfg) return false;
    const lv = Math.max(1, Math.min(cfg.levels.length, level));
    if (!canOccupy(grid, x, y, cfg.size, pad)) return false;
    markOccupy(grid, x, y, cfg.size);
    buildings.push({ id: `${prefix}_${seq++}`, type, x, y, level: lv });
    return true;
  };

  const thX = 7 + randInt(0, 1);
  const thY = 7 + randInt(0, 1);
  tryPlace('townhall', thX, thY, targetTH, 2);

  const defLv = (offset = 0) => Math.max(1, Math.min(5, targetTH + defenseOffset + offset));
  const coreDefenses = [];
  const cannonCount = Math.min(4, Math.max(1, 1 + targetTH + (defenseOffset < 0 ? -1 : 0)));
  const archerCount = Math.min(4, Math.max(1, targetTH));
  const mortarCount = targetTH >= 4 ? 2 : (targetTH >= 2 ? 1 : 0);
  const wizardCount = targetTH >= 4 ? 2 : (targetTH >= 3 ? 1 : 0);

  for (let i = 0; i < wizardCount; i++) coreDefenses.push({ type: 'wizardtower', level: defLv(-1) });
  for (let i = 0; i < mortarCount; i++) coreDefenses.push({ type: 'mortar', level: defLv(-1) });
  for (let i = 0; i < cannonCount; i++) coreDefenses.push({ type: 'cannon', level: defLv(i === 0 ? 0 : -1) });
  for (let i = 0; i < archerCount; i++) coreDefenses.push({ type: 'archertower', level: defLv(i === 0 ? 0 : -1) });

  const innerSpots = [
    [thX - 2, thY], [thX + 3, thY], [thX, thY - 2], [thX + 1, thY + 3],
    [thX - 2, thY - 2], [thX + 3, thY - 2], [thX - 2, thY + 3], [thX + 3, thY + 3],
    [thX - 3, thY + 1], [thX + 4, thY + 1], [thX + 1, thY - 3], [thX, thY + 4],
  ];
  for (let i = innerSpots.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [innerSpots[i], innerSpots[j]] = [innerSpots[j], innerSpots[i]];
  }

  const innerBuildings = [
    ...coreDefenses,
    { type: 'goldstorage', level: defLv(0) },
    { type: 'elixirstorage', level: defLv(0) },
  ];
  if (targetTH >= 3) {
    innerBuildings.push({ type: 'goldstorage', level: defLv(-1) });
    innerBuildings.push({ type: 'elixirstorage', level: defLv(-1) });
  }

  for (const b of innerBuildings) {
    let placed = false;
    for (const [sx, sy] of innerSpots) {
      if (tryPlace(b.type, sx, sy, b.level, 2)) {
        placed = true;
        break;
      }
    }
    if (!placed) {
      for (let r = 2; r <= 6 && !placed; r++) {
        for (let dy = -r; dy <= r && !placed; dy++) {
          for (let dx = -r; dx <= r && !placed; dx++) {
            if (tryPlace(b.type, thX + dx, thY + dy, b.level, 2)) {
              placed = true;
            }
          }
        }
      }
    }
  }

  let minX = GRID_SIZE;
  let minY = GRID_SIZE;
  let maxX = 0;
  let maxY = 0;
  for (const b of buildings) {
    const s = BUILDINGS[b.type].size;
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + s - 1 > maxX) maxX = b.x + s - 1;
    if (b.y + s - 1 > maxY) maxY = b.y + s - 1;
  }

  const wx1 = Math.max(wallPadding, minX - 1);
  const wy1 = Math.max(wallPadding, minY - 1);
  const wx2 = Math.min(GRID_SIZE - 1 - wallPadding, maxX + 1);
  const wy2 = Math.min(GRID_SIZE - 1 - wallPadding, maxY + 1);
  const wallLevel = Math.max(1, Math.min(5, targetTH + (defenseOffset < 0 ? -1 : 0)));
  const leaveGate = targetTH === 1 || Math.random() < leaveGateChance;
  const gateX = Math.floor((wx1 + wx2) / 2);

  for (let x = wx1; x <= wx2; x++) {
    tryPlace('wall', x, wy1, wallLevel, 1);
    if (!(leaveGate && x === gateX)) {
      tryPlace('wall', x, wy2, wallLevel, 1);
    }
  }
  for (let y = wy1 + 1; y < wy2; y++) {
    tryPlace('wall', wx1, y, wallLevel, 1);
    tryPlace('wall', wx2, y, wallLevel, 1);
  }

  const outerItems = [
    { type: 'goldmine', level: defLv(0) },
    { type: 'collector', level: defLv(0) },
    { type: 'barracks', level: defLv(0) },
  ];
  if (targetTH >= 2) {
    outerItems.push({ type: 'goldmine', level: defLv(-1) });
    outerItems.push({ type: 'collector', level: defLv(-1) });
  }
  if (targetTH >= 3) {
    outerItems.push({ type: 'lab', level: defLv(-1) });
  }

  const outerCandidates = [
    [1, 1], [15, 1], [1, 15], [15, 15],
    [7, 1], [9, 1], [1, 7], [15, 7],
    [7, 15], [9, 15], [1, 10], [15, 10],
    [4, 1], [12, 1], [4, 15], [12, 15],
  ];
  for (let i = outerCandidates.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [outerCandidates[i], outerCandidates[j]] = [outerCandidates[j], outerCandidates[i]];
  }

  for (const item of outerItems) {
    for (const [ox, oy] of outerCandidates) {
      if (tryPlace(item.type, ox, oy, item.level, 1)) break;
    }
  }

  return buildings;
}

export function generateRaidBase(thLevel = 1, trophies = 0) {
  const clampedTH = Math.max(1, Math.min(5, Math.round(thLevel || 1)));
  const roll = Math.random();
  let targetTH = clampedTH;
  if (roll < 0.22 && clampedTH > 1) targetTH = clampedTH - 1;
  else if (roll > 0.78 && clampedTH < 5) targetTH = clampedTH + 1;

  const buildings = generateProceduralBase({ prefix: 'raid', targetTH, defenseOffset: 0, wallPadding: 2 });

  const baseLoot = [0, 750, 1550, 3100, 5600, 9500][targetTH];
  const variance = 0.85 + Math.random() * 0.4;
  const trophyBonus = Math.min(2500, Math.floor((trophies || 0) * 0.6));
  const rewardGold = Math.round((baseLoot * variance + trophyBonus) / 10) * 10;
  const rewardElixir = Math.round((baseLoot * (0.85 + Math.random() * 0.4) + trophyBonus) / 10) * 10;
  const rewardChips = 18 + targetTH * 8;

  const enemyTrophies = Math.max(
    0,
    (trophies || 0) + randInt(-45, 75) + (targetTH - clampedTH) * 60
  );

  return {
    name: `${pickRandom(CLAN_PREFIXES)}${pickRandom(CLAN_SUFFIXES)}`,
    subtitle: pickRandom(RAID_SUBTITLES),
    thLevel: targetTH,
    trophies: enemyTrophies,
    rewardGold,
    rewardElixir,
    rewardChips,
    trophyGain: 18 + Math.max(0, targetTH - clampedTH) * 6 + randInt(0, 8),
    trophyLoss: 8 + randInt(0, 6),
    buildings,
  };
}

// 创新模式一：黑客入侵协议 5 波远征敌阵生成器（waveIndex: 1..5）
const HACK_WAVE_META = [
  null,
  { name: '边境哨塔阵', subtitle: '第 1 波 · 试探外围防线，叠加首个强化秘技', difficulty: '入门远征' },
  { name: '双桥守备营', subtitle: '第 2 波 · 双强化协同发威，攻破守备阵地', difficulty: '常规远征' },
  { name: '黑铁炮垒群', subtitle: '第 3 波 · 炮塔火力增强，善用英雄大招破壁', difficulty: '高危远征' },
  { name: '秘法内城墙', subtitle: '第 4 波 · 精英级防御网，多强化联动爆发', difficulty: '极危远征' },
  { name: '圣光大本营', subtitle: '第 5 波 · 终极首领城堡，通关狂揽海量芯片与宝石！', difficulty: '终极王城' },
];

export function generateHackWaveBase(waveIndex = 1, thLevel = 1) {
  const wave = Math.max(1, Math.min(5, Math.round(waveIndex || 1)));
  const th = Math.max(1, Math.min(5, Math.round(thLevel || 1)));

  // 波次 1 略轻便于开局起飞，波次 2~3 同本强度，波次 4~5 逐级攀升
  const thOffset = wave === 1 ? -1 : wave <= 3 ? 0 : 1;
  const targetTH = Math.max(1, Math.min(5, th + thOffset));
  const defOffset = wave === 1 ? -1 : wave === 5 ? 1 : 0;

  const buildings = generateProceduralBase({
    prefix: `hack_w${wave}`,
    targetTH,
    defenseOffset: defOffset,
    wallPadding: 2,
    leaveGateChance: wave <= 2 ? 0.65 : 0.25,
  });

  const baseGold = [0, 550, 1050, 2100, 3800, 6200][th];
  const waveMult = [0, 0.65, 0.9, 1.2, 1.55, 2.1][wave];
  const rewardGold = Math.round((baseGold * waveMult) / 10) * 10;
  const rewardElixir = Math.round((baseGold * waveMult * 0.95) / 10) * 10;
  const rewardChips = 20 + wave * 12 + th * 6;
  const rewardGems = wave === 5 ? 20 + th * 4 : (wave === 3 ? 8 : 0);
  const meta = HACK_WAVE_META[wave];

  return {
    waveIndex: wave,
    totalWaves: 5,
    name: meta.name,
    subtitle: meta.subtitle,
    difficulty: meta.difficulty,
    thLevel: targetTH,
    rewardGold,
    rewardElixir,
    rewardChips,
    rewardGems,
    buildings,
  };
}

// 创新模式二：6×4 赛博弈战竞技场对手生成器
const ARENA_PRESET_COMP = [
  { name: '烈焰金铲营', title: '街头恶魔 · 火力狂徒', heroes: ['poppy', 'jinx', 'neeko', 'vayne', 'kobuko', 'zeri'] },
  { name: '幻灵先锋营', title: '幻灵战队 · 重装壁垒', heroes: ['leona', 'vayne', 'poppy', 'zeri', 'garen', 'jinx'] },
  { name: '雷霆重装团', title: '源计划 · 雷霆锋芒', heroes: ['poppy', 'zeri', 'leona', 'garen', 'vayne', 'neeko'] },
  { name: '王庭近卫队', title: '赛博老大 · 街头恶魔', heroes: ['poppy', 'jinx', 'kobuko', 'neeko', 'leona', 'garen'] },
];

export function generateArenaOpponent(thLevel = 1, arenaRating = 1000) {
  const th = Math.max(1, Math.min(5, Math.round(thLevel || 1)));
  const rating = Math.max(800, Math.floor(Number(arenaRating) || 1000));
  const ratingTier = Math.max(0, Math.floor((rating - 1000) / 120));

  // 编队规模随中枢塔等级 2..6 人平滑成长，与玩家出战上限匹配
  const squadSize = Math.min(6, Math.max(2, th + 1));
  const preset = pickRandom(ARENA_PRESET_COMP);

  // 过滤出当前阶段合理出现的英雄池，并优先凑齐羁绊
  const maxCostAllowed = Math.min(5, th + 1 + (ratingTier >= 2 ? 1 : 0));
  const pickedIds = [];
  for (const hid of preset.heroes) {
    if (pickedIds.length >= squadSize) break;
    if (HEROES[hid] && HEROES[hid].cost <= maxCostAllowed) {
      pickedIds.push(hid);
    }
  }
  for (const hid of HERO_ORDER) {
    if (pickedIds.length >= squadSize) break;
    if (!pickedIds.includes(hid) && HEROES[hid].cost <= maxCostAllowed) {
      pickedIds.push(hid);
    }
  }

  // 按近战前排 (row=1) / 远程后排 (row=0) 智能落位在 6×2 敌方半场，绝对不重叠
  const frontCols = [2, 3, 1, 4, 0, 5];
  const backCols = [2, 3, 1, 4, 0, 5];
  const usedCells = new Set();
  const formation = [];

  for (let i = 0; i < pickedIds.length; i++) {
    const heroId = pickedIds[i];
    const hCfg = HEROES[heroId];
    const isRanged = hCfg.range >= 2.5;
    let star = 1;
    if (th >= 3 || ratingTier >= 2) {
      if (i < Math.ceil(squadSize * 0.45)) star = 2;
    }
    if (th >= 5 && ratingTier >= 4 && i === 0) {
      star = 3;
    }

    const preferRow = isRanged ? 0 : 1;
    const altRow = isRanged ? 1 : 0;
    const colOrder = isRanged ? backCols : frontCols;

    let placedCol = 0;
    let placedRow = preferRow;
    let found = false;
    for (const r of [preferRow, altRow]) {
      for (const c of colOrder) {
        const key = `${c},${r}`;
        if (!usedCells.has(key)) {
          usedCells.add(key);
          placedCol = c;
          placedRow = r;
          found = true;
          break;
        }
      }
      if (found) break;
    }

    formation.push({ heroId, star, col: placedCol, row: placedRow });
  }

  const enemyRating = Math.max(850, rating + randInt(-40, 65));
  const rewardGold = Math.round((420 + th * 340 + ratingTier * 120) / 10) * 10;
  const rewardElixir = Math.round((360 + th * 300 + ratingTier * 100) / 10) * 10;
  const rewardChips = 28 + th * 10 + Math.min(40, ratingTier * 6);

  return {
    name: `${pickRandom(CLAN_PREFIXES)}·${preset.name}`,
    title: preset.title,
    rating: enemyRating,
    thLevel: th,
    difficulty: ratingTier <= 0 ? '竞技新秀' : ratingTier === 1 ? '部落好手' : ratingTier === 2 ? '精英统帅' : '传说王者',
    rewardGold,
    rewardElixir,
    rewardChips,
    formation,
    activeTraits: computeActiveTraits(formation),
  };
}

// 家园防线守城演练波次生成器（保留 1 本第 1 波稳胜、第 2 波起施压的精确平衡数值）
export function generateDefenseWave(thLevel = 1, defenseWins = 0) {
  const th = Math.max(1, Math.min(5, Math.round(thLevel || 1)));
  const wins = Math.max(0, Math.floor(defenseWins || 0));
  const waveNumber = wins + 1;
  const troopLv = Math.max(1, Math.min(5, th + (wins >= 5 ? 1 : 0) - (wins === 0 && th > 1 ? 1 : 0)));

  const edges = ['bottom', 'right', 'left', 'top'];
  const pickEdge = (idx) => edges[(idx + wins) % edges.length];

  const enemyWave = [];

  if (th === 1 && wins === 0) {
    // 首次守城体验：9 名敌军分三波拉长间隔来袭，1 本初始阵型可惊险反杀护本
    enemyWave.push(
      { delaySec: 0.6, troopId: 'barbarian', count: 3, level: 1, edge: 'bottom' },
      { delaySec: 5.5, troopId: 'goblin', count: 3, level: 1, edge: 'right' },
      { delaySec: 11.0, troopId: 'archer', count: 3, level: 1, edge: 'left' }
    );
  } else {
    const scale = 1 + Math.min(wins, 6) * 0.14;
    const barbCount = Math.round((2 + th * 2.5) * scale);
    const archerCount = Math.round((2 + th * 1.8) * scale);
    const goblinCount = Math.round((2 + th * 1.6) * scale);
    const giantCount = th >= 2 || wins >= 1 ? Math.max(1, Math.round((th - 0.4) * scale)) : 0;
    const wbCount = th >= 2 || wins >= 2 ? Math.max(1, Math.round(th * 0.85)) : 0;

    if (giantCount > 0) {
      enemyWave.push({ delaySec: 0.6, troopId: 'giant', count: giantCount, level: troopLv, edge: pickEdge(0) });
    }
    enemyWave.push({ delaySec: 1.8, troopId: 'barbarian', count: Math.ceil(barbCount * 0.6), level: troopLv, edge: pickEdge(0) });
    if (wbCount > 0) {
      enemyWave.push({ delaySec: 3.2, troopId: 'wallbreaker', count: wbCount, level: troopLv, edge: pickEdge(0) });
    }
    enemyWave.push({ delaySec: 5.8, troopId: 'goblin', count: goblinCount, level: troopLv, edge: pickEdge(1) });
    enemyWave.push({ delaySec: 8.5, troopId: 'archer', count: archerCount, level: troopLv, edge: pickEdge(2) });
    if (barbCount > 4) {
      enemyWave.push({ delaySec: 11.5, troopId: 'barbarian', count: Math.floor(barbCount * 0.4), level: troopLv, edge: pickEdge(3) });
    }
  }

  const summary = {};
  let totalTroops = 0;
  for (const w of enemyWave) {
    summary[w.troopId] = (summary[w.troopId] || 0) + w.count;
    totalTroops += w.count;
  }

  const baseReward = [0, 520, 1100, 2100, 3800, 6200][th];
  const winFactor = 1 + Math.min(wins, 8) * 0.15;
  const rewardGold = Math.round((baseReward * winFactor) / 10) * 10;
  const rewardElixir = Math.round((baseReward * winFactor) / 10) * 10;
  const rewardChips = 22 + th * 8 + Math.min(wins, 6) * 4;
  const rewardGems = 8 + th * 3 + Math.min(wins, 5) * 2;

  const titles = ['暗网游击队', '街头掠夺团', '重装破壁营', '超频先锋军', '幽灵突袭团'];
  const difficulty = th <= 1 ? '新兵试炼' : th === 2 ? '常规来袭' : th === 3 ? '精锐强攻' : th === 4 ? '重兵压境' : '终极围城';

  return {
    waveNumber,
    title: `第 ${waveNumber} 波 · ${titles[wins % titles.length]}`,
    subtitle: `敌军共 ${totalTroops} 人（${troopLv}级）将从多方向进攻你的霓虹据点`,
    difficulty,
    troopLevel: troopLv,
    totalTroops,
    rewardGold,
    rewardElixir,
    rewardChips,
    rewardGems,
    summary,
    enemyWave,
  };
}
