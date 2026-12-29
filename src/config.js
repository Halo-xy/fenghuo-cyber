// 《烽火部落：赛博之城》5.0 核心游戏配置、1~5级赛博城堡阶梯演进、守城怪物与单主线关卡生成器
// 纯原生 ES Module，零外部依赖，100% 简体中文文案
//
// 单位约定（供战斗引擎、渲染器与界面统一对齐）：
// - 基地网格：0 .. GRID_SIZE - 1（26x26 宽敞大营地），建筑坐标 (x, y) 为左上角整数格，占据 [x, x+size-1] x [y, y+size-1]
// - 防御建筑：damage = 单发伤害；fireRate = 每秒开火次数（开火间隔 = 1 / fireRate）；range / minRange / splash = 格数
// - 兵种、英雄与守城怪物：hp = 生命值；dps = 每秒伤害；attackRate = 每秒攻击次数（单次伤害 = dps / attackRate）；speed = 每秒移动格数
// - 法术：radius = 作用半径（格）；durationSec = 持续秒数；power = 超频倍率(1.55) / 纳米修复每秒回血量(68)

export const LEGACY_GRID_SIZE = 18;
export const PREV_GRID_SIZE = 26;
export const GRID_SIZE = 36;
export const GRID_MIGRATION_OFFSET = Math.floor((GRID_SIZE - PREV_GRID_SIZE) / 2);
export const SCOUT_DURATION_SEC = 30;
export const RAID_REROLL_COST = 80;

// 36×36 精确格子与像素闭环比例尺（以 1 级大本营高度 ≈ 118px 为绝对基准，保证大城配小兵正统观感）
export const UNIT_VISUAL_SCALE = {
  townhallLv1H: 118,
  normalBuildingAvgH: 66,
  heroBaseH: 42,
  heroStarStepH: 2,
  heroBossFinalH: 48,
  troopBaseH: 27,
  wallbreakerBaseH: 27,
  builderBaseH: 26,
  scoutBaseH: 25,
  guardianBaseH: 34,
  bossMechBaseH: 54,
};

// ==================== 1~5 级赛博城堡阶梯演进体系 ====================
export const TOWNHALL_TIERS = {
  1: {
    level: 1,
    name: '赛博前哨',
    tagline: '紧凑亮白钛金与枪灰装甲指挥舱配全息天线，阳光绿野建城的起点',
    unlocks: ['赛博金矿', '晶能收集井', '能源储金罐', '晶能储能瓶', '赛博兵营', '赛博加农炮', '赛博城墙(8段)', '2人英雄编队'],
  },
  2: {
    level: 2,
    name: '合金要塞',
    tagline: '双层加固钛金重装甲堡垒与雷达穹顶，青蓝全息战旗迎风展开',
    unlocks: ['激光箭塔', '第2座金矿与收集井', '狂暴/治疗法术', '爆破拆墙兵', '3人英雄编队'],
  },
  3: {
    level: 3,
    name: '能源堡垒',
    tagline: '双层立体八角要塞矗立中央青蓝能量晶塔，四向护盾发射柱环绕',
    unlocks: ['脉冲迫击炮', '奥术科技所', '高阶士兵锻造', '赛博城墙(36段)', '4人英雄编队'],
  },
  4: {
    level: 4,
    name: '鎏金晶堡',
    tagline: '三层白钛鎏金主堡配双子能量尖塔，顶冠悬浮晶核与鎏金全息光环',
    unlocks: ['奥术法师塔', '双迫击炮交叉防线', '赛博城墙(54段)', '5人英雄编队'],
  },
  5: {
    level: 5,
    name: '霓虹王城',
    tagline: '宏伟多层鎏金白钛赛博王殿，双浮空光环与四翼流光能量光翼加冕',
    unlocks: ['全建筑5级满阶进化', '终极防御满编阵列', '6人王牌英雄满编'],
  },
};

// ==================== 7 幕全阶段零基础手把手新手剧本 ====================
export const TUTORIAL_STEPS = [
  { step: 0, act: 1, title: '小前哨遇袭警报', target: 'alarm', desc: '向导波比欢迎首领上任，树林边缘突然冲出敌方侦察小怪！' },
  { step: 1, act: 2, title: '紧急修建赛博加农炮', target: 'cannon', desc: '点右下「建造」架起第 1 座赛博加农炮，看小工人落成大炮轰飞敌人！' },
  { step: 2, act: 3, title: '复仇首战 · 三连攻城教学', target: 'revenge', desc: '学会红线外绿草放兵、先派蓝色肉盾扛炮再放后排输出，并掌握 1/2/3 星法则！' },
  { step: 3, act: 4, title: '建家、亲手收菜与练兵', target: 'economy', desc: '修建金矿、圣水井并点气泡收菜，再建赛博兵营亲手训练第一批部落士兵！' },
  { step: 4, act: 5, title: '英雄酒馆 · 招将刷牌凑羁绊', target: 'tavern', desc: '建起英雄酒馆招 2 位主力英雄，体验免费刷牌、点亮 2 人羁绊与三合一升星！' },
  { step: 5, act: 6, title: '布阵城墙连铺与清障碍赚宝石', target: 'defense_obs', desc: '体验能量石墙顺手连铺护航，再认识草坪边缘灌木岩石清理白赚 1~3 颗宝石！' },
  { step: 6, act: 7, title: '立碑起名 · 领拓荒大礼包', target: 'naming', desc: '为部落刻下专属名号，领取丰厚拓荒礼包，解锁右上「？」玩法宝典自由经营！' },
];

// ==================== 中后期阶段解锁里程碑微引导（每项一生仅触发 1 次，零强锁） ====================
export const MILESTONE_GUIDES = {
  th2_unlock: {
    id: 'th2_unlock',
    badge: '2 本新解锁',
    title: '恭喜进化【2级·合金要塞】！',
    points: [
      '解锁「狂暴法术 & 治疗法术」：进兵营→法术配制，攻城时扔在英雄和兵堆脚下瞬间爆发或回血！',
      '解锁「爆破拆墙兵」：专炸敌方城墙开缺口，让近战大军直冲大本营！',
      '解锁「激光箭塔」与第 3 位英雄上阵席位：快去酒馆多编 1 位英雄凑强力羁绊！',
    ],
    primaryAction: { label: '去配制法术', action: 'openSpells' },
    secondaryAction: { label: '去英雄酒馆', action: 'openTavern' },
  },
  th3_unlock: {
    id: 'th3_unlock',
    badge: '3 本新解锁',
    title: '恭喜进化【3级·能源堡垒】！',
    points: [
      '解锁「奥术科技所」：建好后可把部落士兵从 1 级一路升到 5 级，攻城战力暴涨！',
      '解锁「脉冲迫击炮」：超远范围轰炸敌群，但近身有盲区，记得摆在大本营内圈、外围用加农炮护着！',
      '解锁第 4 位英雄上阵席位：轻松凑出 4 源计划 / 4 街头恶魔 / 4 幻灵等高阶大羁绊！',
    ],
    primaryAction: { label: '去建科技所', action: 'openShopArmy' },
    secondaryAction: { label: '去英雄酒馆', action: 'openTavern' },
  },
  th4_unlock: {
    id: 'th4_unlock',
    badge: '4 本新解锁',
    title: '恭喜进化【4级·鎏金晶堡】！',
    points: [
      '解锁「奥术法师塔」：群体范围溅射专克成群小兵，守家防线再上一档！',
      '解锁第 5 位英雄上阵席位，酒馆刷出 4/5 费紫金强力英雄的概率大幅提升！',
      '小技巧：刷到心仪的 4/5 费传说英雄暂时钱不够？点酒馆底部「锁定商店」保住下回再买！',
    ],
    primaryAction: { label: '去英雄酒馆', action: 'openTavern' },
    secondaryAction: { label: '去建法师塔', action: 'openShopDefense' },
  },
  th5_unlock: {
    id: 'th5_unlock',
    badge: '5 本满级加冕',
    title: '登顶巅峰【5级·霓虹王城】！',
    points: [
      '解锁满编 6 位王牌英雄同台出战：可玩转 6 重装壁垒、3 魔装机神重炮与双 5 费传说同台！',
      '全套赛博防御与兵种科技上限全开，去冲刺 12 关满星三星与赛博王者高杯段位吧！',
    ],
    primaryAction: { label: '去凑 6 英雄阵容', action: 'openTavern' },
    secondaryAction: { label: '去攻城闯关', action: 'openCampaign' },
  },
  first_storage_limit: {
    id: 'first_storage_limit',
    badge: '资源仓库提醒',
    title: '资源仓库快装满啦！',
    points: [
      '金币或圣水装满后新产出的资源就存不进去了，升级大本营也需要更高的仓库上限。',
      '点「建造 → 资源」修建或升级「能源储金罐 / 圣水储能瓶」，立刻扩大容量！',
    ],
    primaryAction: { label: '去建仓库', action: 'openShopResource' },
  },
  first_builder_limit: {
    id: 'first_builder_limit',
    badge: '建筑工人提醒',
    title: '建筑小工人正在忙着施工！',
    points: [
      '每座正在建造或升级的设施会占用 1 位小工人（顶部正中可查看空闲数量）。',
      '点「建造 → 资源」多建 1 座「建筑工人小屋」，就能永久多出 1 位工人同时开工！',
    ],
    primaryAction: { label: '去建工人小屋', action: 'openShopResource' },
  },
};

// ==================== 阳光草坪边缘可清理障碍物（清理必掉 1~3 颗宝石） ====================
export const OBSTACLES = {
  bush: {
    id: 'bush',
    name: '阳光灌木丛',
    size: 1,
    costGold: 50,
    minGems: 1,
    maxGems: 3,
    xpReward: 10,
    desc: '生长在绿野边缘的翠绿灌木丛，花少量金币清理后可腾出空地并随机发现 1~3 颗宝石。',
  },
  rock: {
    id: 'rock',
    name: '苔藓花岗岩',
    size: 2,
    costGold: 80,
    minGems: 1,
    maxGems: 3,
    xpReward: 14,
    desc: '日晒苔痕的部落风化岩石，清理后可拓展建城空间并随机发现 1~3 颗宝石。',
  },
  ruin: {
    id: 'ruin',
    name: '赛博废墟残骸',
    size: 2,
    costGold: 120,
    minGems: 2,
    maxGems: 3,
    xpReward: 18,
    desc: '旧赛博前哨遗留的金属晶核残骸，拆解清理后可腾出空地并随机回收 2~3 颗宝石。',
  },
};

// 18 处自然障碍物散落在 36×36 草坪最外圈（完整留出中央大片宽敞绿野给玩家扩建大城）
export const DEFAULT_VILLAGE_OBSTACLES = [
  { id: 'obs_1', kind: 'bush', x: 1, y: 1 },
  { id: 'obs_2', kind: 'rock', x: 0, y: 6 },
  { id: 'obs_3', kind: 'bush', x: 1, y: 13 },
  { id: 'obs_4', kind: 'ruin', x: 0, y: 19 },
  { id: 'obs_5', kind: 'rock', x: 1, y: 27 },
  { id: 'obs_6', kind: 'bush', x: 2, y: 33 },
  { id: 'obs_7', kind: 'rock', x: 8, y: 33 },
  { id: 'obs_8', kind: 'bush', x: 15, y: 34 },
  { id: 'obs_9', kind: 'ruin', x: 22, y: 33 },
  { id: 'obs_10', kind: 'bush', x: 30, y: 34 },
  { id: 'obs_11', kind: 'rock', x: 33, y: 29 },
  { id: 'obs_12', kind: 'ruin', x: 33, y: 21 },
  { id: 'obs_13', kind: 'bush', x: 34, y: 14 },
  { id: 'obs_14', kind: 'rock', x: 33, y: 7 },
  { id: 'obs_15', kind: 'bush', x: 32, y: 1 },
  { id: 'obs_16', kind: 'ruin', x: 24, y: 0 },
  { id: 'obs_17', kind: 'bush', x: 17, y: 1 },
  { id: 'obs_18', kind: 'rock', x: 9, y: 0 },
];

// 第 3 幕「复仇首战」专属敌方侦察前哨与临时精锐援军（36×36 居中舒展布局）
export const INTRO_REVENGE_OUTPOST = {
  id: 'intro_revenge',
  name: '侦察者前哨（复仇首战）',
  subtitle: '方才偷袭领地的敌方侦察据点，防御薄弱但满载战利品！',
  thLevel: 1,
  guardians: 2,
  hasBoss: false,
  rewardGold: 1200,
  rewardElixir: 1000,
  rewardChips: 40,
  rewardGems: 10,
  rewardXp: 90,
  buildings: [
    { id: 'ir_th', type: 'townhall', x: 16, y: 16, level: 1 },
    { id: 'ir_cn', type: 'cannon', x: 22, y: 17, level: 1 },
    { id: 'ir_gm', type: 'goldmine', x: 10, y: 17, level: 1 },
    { id: 'ir_cl', type: 'collector', x: 16, y: 10, level: 1 },
    { id: 'ir_w1', type: 'wall', x: 20, y: 15, level: 1 },
    { id: 'ir_w2', type: 'wall', x: 21, y: 15, level: 1 },
    { id: 'ir_w3', type: 'wall', x: 22, y: 15, level: 1 },
    { id: 'ir_w4', type: 'wall', x: 23, y: 15, level: 1 },
    { id: 'ir_w5', type: 'wall', x: 24, y: 15, level: 1 },
    { id: 'ir_w6', type: 'wall', x: 24, y: 16, level: 1 },
    { id: 'ir_w7', type: 'wall', x: 24, y: 17, level: 1 },
    { id: 'ir_w8', type: 'wall', x: 24, y: 18, level: 1 },
    { id: 'ir_w9', type: 'wall', x: 24, y: 19, level: 1 },
  ],
};

export const INTRO_REVENGE_FORCES = {
  heroes: [
    { uid: 'intro_poppy', heroId: 'poppy', star: 1 },
    { uid: 'intro_jinx', heroId: 'jinx', star: 1 },
  ],
  army: {
    barbarian: 6,
    archer: 5,
    wallbreaker: 0,
  },
  spells: {
    rage: 0,
    heal: 0,
  },
};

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
    name: '赛博大本营',
    category: 'core',
    size: 3,
    unlockTH: 1,
    maxCountByTH: [1, 1, 1, 1, 1],
    desc: '领地核心城堡，随 1~5 级逐步进化（拓荒前哨→合金石堡→赛博要塞→霓虹金堡→圣光王城），解锁新建筑、法术与更多出战英雄席位。',
    levels: [
      { level: 1, costGold: 0, costElixir: 0, buildTimeSec: 0, hp: 1200, capacity: 1600, outpostSpace: 0, spellCapacity: 0 },
      { level: 2, costGold: 1200, costElixir: 0, buildTimeSec: 22, hp: 1750, capacity: 2800, outpostSpace: 0, spellCapacity: 2 },
      { level: 3, costGold: 3000, costElixir: 0, buildTimeSec: 50, hp: 2450, capacity: 5000, outpostSpace: 0, spellCapacity: 3 },
      { level: 4, costGold: 7000, costElixir: 0, buildTimeSec: 100, hp: 3300, capacity: 9000, outpostSpace: 0, spellCapacity: 4 },
      { level: 5, costGold: 14000, costElixir: 0, buildTimeSec: 160, hp: 4350, capacity: 16000, outpostSpace: 0, spellCapacity: 5 },
    ],
  },

  builderhut: {
    id: 'builderhut',
    name: '建筑工人小屋',
    category: 'resource',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [2, 3, 4, 4, 5],
    desc: '驻扎迷你建筑工人的阳光赛博工坊，每多建 1 座小屋就会永久多出 1 名小工人同时施工！',
    levels: [
      { level: 1, costGold: 600, costElixir: 0, buildTimeSec: 0, hp: 320, extraBuilder: 1 },
    ],
  },

  tavern: {
    id: 'tavern',
    name: '英雄酒馆',
    category: 'army',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 1, 1, 1, 1],
    desc: '凝聚赛博英灵的荣耀祭坛酒馆，建造后解锁招募与管理金铲铲赛博英雄，上阵英雄会在酒馆周边巡逻。',
    levels: [
      { level: 1, costGold: 180, costElixir: 0, buildTimeSec: 6, hp: 460 },
      { level: 2, costGold: 560, costElixir: 0, buildTimeSec: 18, hp: 620 },
      { level: 3, costGold: 1400, costElixir: 0, buildTimeSec: 45, hp: 820 },
      { level: 4, costGold: 3200, costElixir: 0, buildTimeSec: 90, hp: 1080 },
      { level: 5, costGold: 6500, costElixir: 0, buildTimeSec: 150, hp: 1380 },
    ],
  },

  goldmine: {
    id: 'goldmine',
    name: '赛博金矿',
    category: 'resource',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 2, 3, 4, 5],
    desc: '扎根绿野矿脉的阳光能源钻井，持续开采部落金币，用于修建防御塔、升级大本营与酒馆招贤。',
    levels: [
      { level: 1, costGold: 0, costElixir: 120, buildTimeSec: 5, hp: 380, prodPerHour: 960, capacity: 960 },
      { level: 2, costGold: 0, costElixir: 400, buildTimeSec: 16, hp: 470, prodPerHour: 1550, capacity: 1600 },
      { level: 3, costGold: 0, costElixir: 1050, buildTimeSec: 42, hp: 580, prodPerHour: 2450, capacity: 2800 },
      { level: 4, costGold: 0, costElixir: 2500, buildTimeSec: 90, hp: 700, prodPerHour: 3700, capacity: 4500 },
      { level: 5, costGold: 0, costElixir: 5000, buildTimeSec: 145, hp: 850, prodPerHour: 5400, capacity: 7200 },
    ],
  },

  collector: {
    id: 'collector',
    name: '圣水收集井',
    category: 'resource',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 2, 3, 4, 5],
    desc: '结合石木井座与透明导能管的收集设施，从地下灵脉持续抽取圣水供给兵营与科技所。',
    levels: [
      { level: 1, costGold: 120, costElixir: 0, buildTimeSec: 5, hp: 380, prodPerHour: 960, capacity: 960 },
      { level: 2, costGold: 400, costElixir: 0, buildTimeSec: 16, hp: 470, prodPerHour: 1550, capacity: 1600 },
      { level: 3, costGold: 1050, costElixir: 0, buildTimeSec: 42, hp: 580, prodPerHour: 2450, capacity: 2800 },
      { level: 4, costGold: 2500, costElixir: 0, buildTimeSec: 90, hp: 700, prodPerHour: 3700, capacity: 4500 },
      { level: 5, costGold: 5000, costElixir: 0, buildTimeSec: 145, hp: 850, prodPerHour: 5400, capacity: 7200 },
    ],
  },

  goldstorage: {
    id: 'goldstorage',
    name: '能源储金罐',
    category: 'resource',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 2, 2, 3, 3],
    desc: '合金加固的暖金晶核储库，大幅拓展金币储备上限，支撑 3~5 级城堡宏伟扩建。',
    levels: [
      { level: 1, costGold: 0, costElixir: 180, buildTimeSec: 6, hp: 550, capacity: 1600 },
      { level: 2, costGold: 0, costElixir: 560, buildTimeSec: 18, hp: 780, capacity: 3400 },
      { level: 3, costGold: 0, costElixir: 1450, buildTimeSec: 46, hp: 1050, capacity: 6800 },
      { level: 4, costGold: 0, costElixir: 3200, buildTimeSec: 95, hp: 1420, capacity: 12500 },
      { level: 5, costGold: 0, costElixir: 6500, buildTimeSec: 155, hp: 1900, capacity: 21000 },
    ],
  },

  elixirstorage: {
    id: 'elixirstorage',
    name: '圣水储能瓶',
    category: 'resource',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 2, 2, 3, 3],
    desc: '高强度钛框水晶穹顶，大幅扩充圣水存储上限，保障大军持续整备出征。',
    levels: [
      { level: 1, costGold: 180, costElixir: 0, buildTimeSec: 6, hp: 550, capacity: 1600 },
      { level: 2, costGold: 560, costElixir: 0, buildTimeSec: 18, hp: 780, capacity: 3400 },
      { level: 3, costGold: 1450, costElixir: 0, buildTimeSec: 46, hp: 1050, capacity: 6800 },
      { level: 4, costGold: 3200, costElixir: 0, buildTimeSec: 95, hp: 1420, capacity: 12500 },
      { level: 5, costGold: 6500, costElixir: 0, buildTimeSec: 155, hp: 1900, capacity: 21000 },
    ],
  },

  barracks: {
    id: 'barracks',
    name: '赛博兵营',
    category: 'army',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 2, 3, 3, 4],
    desc: '全息沙盘与石木校场结合的训练营地，建造与升级可显著扩充部落出征兵力上限。',
    levels: [
      { level: 1, costGold: 0, costElixir: 220, buildTimeSec: 6, hp: 420, campSpace: 25, unlockTroop: 'barbarian' },
      { level: 2, costGold: 0, costElixir: 720, buildTimeSec: 20, hp: 540, campSpace: 35, unlockTroop: 'wallbreaker' },
      { level: 3, costGold: 0, costElixir: 1700, buildTimeSec: 50, hp: 680, campSpace: 45, unlockTroop: null },
      { level: 4, costGold: 0, costElixir: 3600, buildTimeSec: 100, hp: 840, campSpace: 55, unlockTroop: null },
      { level: 5, costGold: 0, costElixir: 7000, buildTimeSec: 160, hp: 1020, campSpace: 65, unlockTroop: null },
    ],
  },

  lab: {
    id: 'lab',
    name: '奥术科技所',
    category: 'army',
    size: 2,
    unlockTH: 3,
    maxCountByTH: [0, 0, 1, 1, 1],
    desc: '3 级【赛博要塞】解锁的能源研习塔，可对全兵种进行 3~5 级高阶晶核锻造强化。',
    levels: [
      { level: 1, costGold: 0, costElixir: 900, buildTimeSec: 10, hp: 480 },
      { level: 2, costGold: 0, costElixir: 1800, buildTimeSec: 25, hp: 610 },
      { level: 3, costGold: 0, costElixir: 3200, buildTimeSec: 55, hp: 760 },
      { level: 4, costGold: 0, costElixir: 5600, buildTimeSec: 105, hp: 920 },
      { level: 5, costGold: 0, costElixir: 9200, buildTimeSec: 165, hp: 1100 },
    ],
  },

  wall: {
    id: 'wall',
    name: '能量石墙',
    category: 'defense',
    size: 1,
    unlockTH: 1,
    maxCountByTH: [8, 20, 36, 54, 76],
    desc: '暖岩基座嵌青蓝能量晶棱，相邻城墙自动咬合连成防线，1 级瞬间秒建方便拓荒布阵。',
    levels: [
      { level: 1, costGold: 25, costElixir: 0, buildTimeSec: 0, hp: 260 },
      { level: 2, costGold: 90, costElixir: 0, buildTimeSec: 3, hp: 460 },
      { level: 3, costGold: 260, costElixir: 0, buildTimeSec: 8, hp: 750 },
      { level: 4, costGold: 620, costElixir: 0, buildTimeSec: 15, hp: 1150 },
      { level: 5, costGold: 1350, costElixir: 0, buildTimeSec: 25, hp: 1700 },
    ],
  },

  cannon: {
    id: 'cannon',
    name: '赛博加农炮',
    category: 'defense',
    size: 2,
    unlockTH: 1,
    maxCountByTH: [1, 2, 3, 4, 4],
    desc: '石台架设的白钛重型电磁加农炮，火力稳健扎实，是拓荒前哨守卫城防的第一主力。',
    levels: [
      { level: 1, costGold: 200, costElixir: 0, buildTimeSec: 6, hp: 440, damage: 26, range: 8.8, fireRate: 1.15, splash: 0, minRange: 0 },
      { level: 2, costGold: 620, costElixir: 0, buildTimeSec: 18, hp: 580, damage: 35, range: 9.1, fireRate: 1.18, splash: 0, minRange: 0 },
      { level: 3, costGold: 1550, costElixir: 0, buildTimeSec: 48, hp: 760, damage: 47, range: 9.4, fireRate: 1.22, splash: 0, minRange: 0 },
      { level: 4, costGold: 3500, costElixir: 0, buildTimeSec: 96, hp: 980, damage: 62, range: 9.7, fireRate: 1.26, splash: 0, minRange: 0 },
      { level: 5, costGold: 7000, costElixir: 0, buildTimeSec: 155, hp: 1240, damage: 80, range: 10.0, fireRate: 1.32, splash: 0, minRange: 0 },
    ],
  },

  archertower: {
    id: 'archertower',
    name: '激光箭塔',
    category: 'defense',
    size: 2,
    unlockTH: 2,
    maxCountByTH: [0, 1, 2, 3, 4],
    desc: '2 级【合金石堡】解锁的高耸光弩哨塔，射程辽阔连发迅捷，精准点射敌方脆皮输出。',
    levels: [
      { level: 1, costGold: 350, costElixir: 0, buildTimeSec: 8, hp: 390, damage: 15, range: 10.4, fireRate: 1.6, splash: 0, minRange: 0 },
      { level: 2, costGold: 850, costElixir: 0, buildTimeSec: 22, hp: 510, damage: 21, range: 10.7, fireRate: 1.65, splash: 0, minRange: 0 },
      { level: 3, costGold: 1950, costElixir: 0, buildTimeSec: 52, hp: 670, damage: 29, range: 11.0, fireRate: 1.7, splash: 0, minRange: 0 },
      { level: 4, costGold: 4300, costElixir: 0, buildTimeSec: 105, hp: 870, damage: 39, range: 11.3, fireRate: 1.75, splash: 0, minRange: 0 },
      { level: 5, costGold: 8400, costElixir: 0, buildTimeSec: 160, hp: 1120, damage: 52, range: 11.6, fireRate: 1.8, splash: 0, minRange: 0 },
    ],
  },

  mortar: {
    id: 'mortar',
    name: '脉冲迫击炮',
    category: 'defense',
    size: 2,
    unlockTH: 3,
    maxCountByTH: [0, 0, 1, 2, 2],
    desc: '3 级【赛博要塞】解锁的重型曲射脉冲炮，超远距离范围轰炸密集敌群，近身存在盲区。',
    levels: [
      { level: 1, costGold: 950, costElixir: 0, buildTimeSec: 10, hp: 470, damage: 58, range: 12.4, fireRate: 0.28, splash: 2.3, minRange: 3.6 },
      { level: 2, costGold: 2100, costElixir: 0, buildTimeSec: 26, hp: 610, damage: 78, range: 12.7, fireRate: 0.29, splash: 2.4, minRange: 3.6 },
      { level: 3, costGold: 4200, costElixir: 0, buildTimeSec: 62, hp: 790, damage: 102, range: 13.0, fireRate: 0.30, splash: 2.45, minRange: 3.6 },
      { level: 4, costGold: 7800, costElixir: 0, buildTimeSec: 115, hp: 1010, damage: 132, range: 13.3, fireRate: 0.31, splash: 2.55, minRange: 3.6 },
      { level: 5, costGold: 13500, costElixir: 0, buildTimeSec: 170, hp: 1280, damage: 168, range: 13.6, fireRate: 0.32, splash: 2.65, minRange: 3.6 },
    ],
  },

  wizardtower: {
    id: 'wizardtower',
    name: '奥术法师塔',
    category: 'defense',
    size: 2,
    unlockTH: 4,
    maxCountByTH: [0, 0, 0, 1, 2],
    desc: '4 级【霓虹金堡】解锁的晶球高塔，向逼近的敌军连环释放高爆奥术能量溅射。',
    levels: [
      { level: 1, costGold: 2200, costElixir: 0, buildTimeSec: 10, hp: 550, damage: 30, range: 7.8, fireRate: 0.8, splash: 1.8, minRange: 0 },
      { level: 2, costGold: 4200, costElixir: 0, buildTimeSec: 28, hp: 710, damage: 42, range: 8.1, fireRate: 0.82, splash: 1.9, minRange: 0 },
      { level: 3, costGold: 7600, costElixir: 0, buildTimeSec: 68, hp: 910, damage: 56, range: 8.4, fireRate: 0.85, splash: 1.95, minRange: 0 },
      { level: 4, costGold: 12000, costElixir: 0, buildTimeSec: 120, hp: 1160, damage: 74, range: 8.7, fireRate: 0.88, splash: 2.05, minRange: 0 },
      { level: 5, costGold: 17500, costElixir: 0, buildTimeSec: 175, hp: 1460, damage: 96, range: 9.0, fireRate: 0.9, splash: 2.15, minRange: 0 },
    ],
  },
};

export const BUILDING_LIST = Object.values(BUILDINGS);

// ==================== 4.0 敌方城堡守城怪物与首领 BOSS ====================
export const MONSTERS = {
  scout: {
    id: 'scout',
    name: '赛博侦察小怪',
    shortName: '侦察小怪',
    title: '轻装偷袭斥候',
    isBoss: false,
    color: '#ef4444',
    accent: '#fb7185',
    hp: 95,
    dps: 10,
    attackRate: 1.35,
    speed: 4.35,
    range: 0.95,
    splash: 0,
    aggroRange: 7.6,
    radius: 0.24,
    bountyGold: 25,
    rewardXp: 12,
    desc: '身材矮小敏捷的轻装侦察斥候，喜欢成群偷袭拓荒前哨，一发赛博加农炮就能轰退！',
  },
  guardian: {
    id: 'guardian',
    name: '赛博城防卫兵',
    shortName: '守城卫兵',
    title: '城堡巡逻守卫',
    isBoss: false,
    color: '#ef4444',
    accent: '#fb923c',
    hp: 130,
    dps: 14,
    attackRate: 1.15,
    speed: 3.55,
    range: 1.05,
    splash: 0,
    aggroRange: 8.0,
    radius: 0.30,
    bountyGold: 45,
    rewardXp: 18,
    desc: '驻守在敌方城堡周边的重甲巡逻怪，发现入侵者即刻冲出拦截，击杀必掉金币与首领经验。',
  },
  boss_mech: {
    id: 'boss_mech',
    name: '熔核守城机甲',
    shortName: '镇守首领',
    title: '城堡镇守首领 BOSS',
    isBoss: true,
    color: '#dc2626',
    accent: '#fbbf24',
    hp: 460,
    dps: 32,
    attackRate: 0.95,
    speed: 3.0,
    range: 1.65,
    splash: 1.55,
    aggroRange: 9.8,
    radius: 0.44,
    bountyGold: 160,
    rewardXp: 65,
    desc: '坐镇高阶城堡核心的绯红熔核巨型首领机甲，挥拳附带范围震荡，击破斩获海量金币与经验！',
  },
};

export const MONSTER_ORDER = ['guardian', 'boss_mech'];

export const TROOPS = {
  barbarian: {
    id: 'barbarian',
    name: '近战能源兵',
    roleClass: 'assassin',
    roleTag: '近战突袭',
    unlockTH: 1,
    housing: 1,
    trainCostElixir: 25,
    trainTimeSec: 2,
    speed: 4.4,
    range: 0.98,
    attackRate: 1.35,
    preferredTarget: 'any',
    splash: 0,
    wallMultiplier: 1,
    resourceMultiplier: 1,
    desc: '轻科技白钛护甲近战士兵，手持青蓝能量战刃成群冲锋，造价低且拆城爽快。',
    levels: [
      { level: 1, hp: 115, dps: 20, upgradeCostElixir: 0 },
      { level: 2, hp: 150, dps: 27, upgradeCostElixir: 600 },
      { level: 3, hp: 195, dps: 36, upgradeCostElixir: 1600 },
      { level: 4, hp: 255, dps: 48, upgradeCostElixir: 3600 },
      { level: 5, hp: 330, dps: 62, upgradeCostElixir: 7200 },
    ],
  },

  archer: {
    id: 'archer',
    name: '远程光箭兵',
    roleClass: 'marksman',
    roleTag: '远程射手',
    unlockTH: 1,
    housing: 1,
    trainCostElixir: 35,
    trainTimeSec: 2,
    speed: 4.6,
    range: 5.4,
    attackRate: 1.45,
    preferredTarget: 'any',
    splash: 0,
    wallMultiplier: 1,
    resourceMultiplier: 1,
    desc: '轻科技光弓射手，可隔着赛博城墙远程齐射能量光箭，搭配前排肉盾英雄输出极稳。',
    levels: [
      { level: 1, hp: 58, dps: 18, upgradeCostElixir: 0 },
      { level: 2, hp: 76, dps: 25, upgradeCostElixir: 700 },
      { level: 3, hp: 100, dps: 34, upgradeCostElixir: 1800 },
      { level: 4, hp: 132, dps: 45, upgradeCostElixir: 4000 },
      { level: 5, hp: 175, dps: 58, upgradeCostElixir: 7800 },
    ],
  },

  wallbreaker: {
    id: 'wallbreaker',
    name: '爆破拆墙兵',
    roleClass: 'assassin',
    roleTag: '破墙爆破',
    unlockTH: 2,
    housing: 2,
    trainCostElixir: 110,
    trainTimeSec: 3,
    speed: 5.3,
    range: 1.05,
    attackRate: 1.25,
    preferredTarget: 'wall',
    splash: 2.1,
    wallMultiplier: 15,
    resourceMultiplier: 1,
    desc: '怀抱高能赛博等离子炸弹直扑城墙，瞬间轰开大缺口引导英雄与大军长驱直入。',
    levels: [
      { level: 1, hp: 54, dps: 42, upgradeCostElixir: 0 },
      { level: 2, hp: 72, dps: 58, upgradeCostElixir: 1100 },
      { level: 3, hp: 96, dps: 82, upgradeCostElixir: 2600 },
      { level: 4, hp: 126, dps: 114, upgradeCostElixir: 5200 },
      { level: 5, hp: 165, dps: 155, upgradeCostElixir: 9500 },
    ],
  },
};

export const TROOP_ORDER = ['barbarian', 'archer', 'wallbreaker'];

export const SPELLS = {
  rage: {
    id: 'rage',
    name: '狂暴法术',
    unlockTH: 2,
    costElixir: 260,
    radius: 4.8,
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
    radius: 4.8,
    durationSec: 10,
    power: 68,
    healPerSec: 68,
    color: '#34d399',
    desc: '降下金翠疗愈法阵，每秒为圈内友军持续恢复大量生命值，稳住前排肉盾。',
  },
};

export const SPELL_ORDER = ['rage', 'heal'];

// ==================== 赛博之城 20 大英雄弈子（1~5 费各 4 位） ====================

export const HEROES = {
  // ---- 1 费（4 位）----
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
    range: 1.15,
    speed: 4.0,
    attackRate: 1.12,
    maxMana: 70,
    startMana: 25,
    skillName: '霓虹盾投',
    skillDesc: '掷出回旋全息盾穿刺敌人并获厚重护盾',
    shopWeightByTH: [28, 20, 13, 8, 5],
    stars: [
      { star: 1, hp: 560, dps: 36, skillPower: 145, shield: 220 },
      { star: 2, hp: 1020, dps: 62, skillPower: 260, shield: 400 },
      { star: 3, hp: 1850, dps: 108, skillPower: 460, shield: 740 },
    ],
  },

  seraphine: {
    id: 'seraphine',
    name: '光刃·萨勒芬妮',
    title: '全息歌姬',
    cost: 1,
    color: '#ec4899',
    accent: '#38bdf8',
    traits: ['animasquad', 'techie'],
    roleClass: 'mage',
    role: '法师·穿透治疗',
    range: 5.5,
    speed: 4.4,
    attackRate: 1.25,
    maxMana: 65,
    startMana: 25,
    skillName: '全息音波炮',
    skillDesc: '发射穿透直线音波轰击敌建筑并治疗沿途友军',
    shopWeightByTH: [26, 19, 13, 8, 5],
    stars: [
      { star: 1, hp: 390, dps: 40, skillPower: 155, shield: 0 },
      { star: 2, hp: 700, dps: 70, skillPower: 280, shield: 0 },
      { star: 3, hp: 1260, dps: 122, skillPower: 500, shield: 0 },
    ],
  },

  jax: {
    id: 'jax',
    name: '源甲·贾克斯',
    title: '反击宗师',
    cost: 1,
    color: '#14b8a6',
    accent: '#fbbf24',
    traits: ['exotech', 'bastion'],
    roleClass: 'tank',
    role: '肉盾·反伤震晕',
    range: 1.2,
    speed: 4.1,
    attackRate: 1.18,
    maxMana: 70,
    startMana: 25,
    skillName: '全息反击风暴',
    skillDesc: '开启高额反伤电盾并震晕周围敌方防御塔与守军',
    shopWeightByTH: [26, 19, 13, 8, 5],
    stars: [
      { star: 1, hp: 580, dps: 38, skillPower: 140, shield: 240 },
      { star: 2, hp: 1050, dps: 66, skillPower: 255, shield: 430 },
      { star: 3, hp: 1900, dps: 114, skillPower: 450, shield: 790 },
    ],
  },

  shaco: {
    id: 'shaco',
    name: '暗巷·萨科',
    title: '故障恶魔',
    cost: 1,
    color: '#e11d48',
    accent: '#a855f7',
    traits: ['syndicate', 'streetdemon'],
    roleClass: 'assassin',
    role: '突袭·跃墙背刺',
    range: 1.15,
    speed: 5.5,
    attackRate: 1.42,
    maxMana: 55,
    startMana: 20,
    skillName: '故障背刺',
    skillDesc: '直接跃墙闪现至最近防御炮台背后爆发致命暴击',
    shopWeightByTH: [26, 19, 13, 8, 5],
    stars: [
      { star: 1, hp: 410, dps: 50, skillPower: 175, shield: 0 },
      { star: 2, hp: 740, dps: 88, skillPower: 315, shield: 0 },
      { star: 3, hp: 1340, dps: 156, skillPower: 560, shield: 0 },
    ],
  },

  // ---- 2 费（4 位）----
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
    range: 6.1,
    speed: 4.6,
    attackRate: 1.48,
    maxMana: 65,
    startMana: 20,
    skillName: '霓虹爆弹',
    skillDesc: '发射高爆涂鸦火箭引爆大范围溅射伤害',
    shopWeightByTH: [16, 22, 18, 12, 8],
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
    range: 6.4,
    speed: 4.9,
    attackRate: 1.58,
    maxMana: 55,
    startMana: 15,
    skillName: '圣银激光弩',
    skillDesc: '战术侧闪并三连圣银激光造成穿甲真伤',
    shopWeightByTH: [14, 20, 18, 12, 8],
    stars: [
      { star: 1, hp: 340, dps: 56, skillPower: 165, shield: 0 },
      { star: 2, hp: 620, dps: 98, skillPower: 295, shield: 0 },
      { star: 3, hp: 1120, dps: 174, skillPower: 530, shield: 0 },
    ],
  },

  veigar: {
    id: 'veigar',
    name: '像素·维迦',
    title: '像素魔王',
    cost: 2,
    color: '#8b5cf6',
    accent: '#fbbf24',
    traits: ['cyberboss', 'techie'],
    roleClass: 'mage',
    role: '法师·定点真伤',
    range: 5.8,
    speed: 4.2,
    attackRate: 1.22,
    maxMana: 60,
    startMana: 20,
    skillName: '超频暗黑流星',
    skillDesc: '召唤像素能量矩阵轰炸高血建筑（对防塔额外真伤）',
    shopWeightByTH: [14, 20, 18, 12, 8],
    stars: [
      { star: 1, hp: 370, dps: 48, skillPower: 215, shield: 0 },
      { star: 2, hp: 670, dps: 86, skillPower: 385, shield: 0 },
      { star: 3, hp: 1210, dps: 152, skillPower: 690, shield: 0 },
    ],
  },

  shyvana: {
    id: 'shyvana',
    name: '机龙·希瓦娜',
    title: '炽焰魔装',
    cost: 2,
    color: '#f97316',
    accent: '#ef4444',
    traits: ['mech', 'bastion'],
    roleClass: 'tank',
    role: '肉盾·灼烧自愈',
    range: 1.35,
    speed: 4.1,
    attackRate: 1.15,
    maxMana: 75,
    startMana: 30,
    skillName: '炽焰机甲形态',
    skillDesc: '展开炽焰双翼扇形喷火灼烧建筑并回复大量生命',
    shopWeightByTH: [14, 20, 18, 12, 8],
    stars: [
      { star: 1, hp: 680, dps: 44, skillPower: 185, shield: 240 },
      { star: 2, hp: 1230, dps: 78, skillPower: 330, shield: 440 },
      { star: 3, hp: 2220, dps: 138, skillPower: 590, shield: 800 },
    ],
  },

  // ---- 3 费（4 位）----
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
    range: 1.2,
    speed: 3.8,
    attackRate: 1.02,
    maxMana: 80,
    startMana: 30,
    skillName: '日炎轨道炮',
    skillDesc: '天降日炎光柱群晕灼烧并获减伤护盾',
    shopWeightByTH: [4, 12, 18, 16, 12],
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
    range: 3.9,
    speed: 5.6,
    attackRate: 1.65,
    maxMana: 60,
    startMana: 20,
    skillName: '超载连锁电弧',
    skillDesc: '超频过载普攻弹射最多3目标高压电链',
    shopWeightByTH: [4, 12, 18, 16, 12],
    stars: [
      { star: 1, hp: 420, dps: 64, skillPower: 185, shield: 0 },
      { star: 2, hp: 760, dps: 114, skillPower: 335, shield: 0 },
      { star: 3, hp: 1380, dps: 202, skillPower: 600, shield: 0 },
    ],
  },

  draven: {
    id: 'draven',
    name: '霓虹·德莱文',
    title: '赏金执事',
    cost: 3,
    color: '#f59e0b',
    accent: '#ef4444',
    traits: ['cypher', 'rapidfire'],
    roleClass: 'marksman',
    role: '射手·双斧赏金',
    range: 6.0,
    speed: 4.7,
    attackRate: 1.42,
    maxMana: 60,
    startMana: 20,
    skillName: '双旋赛博飞斧',
    skillDesc: '掷出穿透往返霓虹双斧，摧毁目标额外掉落赏金金币',
    shopWeightByTH: [3, 11, 18, 16, 12],
    stars: [
      { star: 1, hp: 430, dps: 66, skillPower: 220, shield: 0 },
      { star: 2, hp: 780, dps: 118, skillPower: 395, shield: 0 },
      { star: 3, hp: 1410, dps: 210, skillPower: 710, shield: 0 },
    ],
  },

  elise: {
    id: 'elise',
    name: '蛛网·伊莉丝',
    title: '机神蛛后',
    cost: 3,
    color: '#c084fc',
    accent: '#22d3ee',
    traits: ['mech', 'techie'],
    roleClass: 'mage',
    role: '法师·减防迟缓',
    range: 5.4,
    speed: 4.5,
    attackRate: 1.28,
    maxMana: 65,
    startMana: 25,
    skillName: '脉冲蛛网激光',
    skillDesc: '释放电光蛛网激光大幅降低命中炮台攻速与护甲',
    shopWeightByTH: [3, 11, 18, 16, 12],
    stars: [
      { star: 1, hp: 460, dps: 58, skillPower: 225, shield: 0 },
      { star: 2, hp: 830, dps: 104, skillPower: 405, shield: 0 },
      { star: 3, hp: 1500, dps: 185, skillPower: 725, shield: 0 },
    ],
  },

  // ---- 4 费（4 位）----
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
    range: 2.0,
    speed: 4.2,
    attackRate: 1.12,
    maxMana: 75,
    startMana: 30,
    skillName: '全息涂鸦怒放',
    skillDesc: '三段扩散荧光花波群晕敌阵并获护盾',
    shopWeightByTH: [0, 4, 11, 18, 16],
    stars: [
      { star: 1, hp: 960, dps: 58, skillPower: 260, shield: 420 },
      { star: 2, hp: 1750, dps: 102, skillPower: 470, shield: 760 },
      { star: 3, hp: 3150, dps: 180, skillPower: 850, shield: 1380 },
    ],
  },

  sejuani: {
    id: 'sejuani',
    name: '霜甲·瑟庄妮',
    title: '绝对零度',
    cost: 4,
    color: '#38bdf8',
    accent: '#e0f2fe',
    traits: ['exotech', 'bastion'],
    roleClass: 'tank',
    role: '肉盾·冰核团控',
    range: 1.3,
    speed: 3.9,
    attackRate: 1.05,
    maxMana: 80,
    startMana: 35,
    skillName: '绝对零度电磁爆',
    skillDesc: '投出冰核炸弹大范围冻结敌方防御炮台与守军2.8秒',
    shopWeightByTH: [0, 4, 11, 18, 16],
    stars: [
      { star: 1, hp: 1040, dps: 52, skillPower: 250, shield: 460 },
      { star: 2, hp: 1880, dps: 92, skillPower: 450, shield: 840 },
      { star: 3, hp: 3380, dps: 164, skillPower: 810, shield: 1520 },
    ],
  },

  zed: {
    id: 'zed',
    name: '影流·劫',
    title: '全息暗影',
    cost: 4,
    color: '#ef4444',
    accent: '#f8fafc',
    traits: ['cypher', 'syndicate'],
    roleClass: 'assassin',
    role: '突袭·影分身吸血',
    range: 1.3,
    speed: 5.7,
    attackRate: 1.52,
    maxMana: 60,
    startMana: 25,
    skillName: '全息瞬影斩',
    skillDesc: '唤出全息影分身切入敌方核心防塔双段十字爆斩并吸血',
    shopWeightByTH: [0, 4, 11, 18, 16],
    stars: [
      { star: 1, hp: 720, dps: 82, skillPower: 295, shield: 0 },
      { star: 2, hp: 1300, dps: 146, skillPower: 530, shield: 0 },
      { star: 3, hp: 2340, dps: 260, skillPower: 960, shield: 0 },
    ],
  },

  aphelios: {
    id: 'aphelios',
    name: '月华·厄斐琉斯',
    title: '星月炮手',
    cost: 4,
    color: '#6366f1',
    accent: '#22d3ee',
    traits: ['syndicate', 'rapidfire'],
    roleClass: 'marksman',
    role: '射手·多塔齐射',
    range: 6.5,
    speed: 4.8,
    attackRate: 1.55,
    maxMana: 70,
    startMana: 25,
    skillName: '月影轨道齐射',
    skillDesc: '发射多枚跟踪星月导弹覆盖打击范围内全部防塔',
    shopWeightByTH: [0, 4, 11, 18, 16],
    stars: [
      { star: 1, hp: 620, dps: 84, skillPower: 280, shield: 0 },
      { star: 2, hp: 1120, dps: 150, skillPower: 505, shield: 0 },
      { star: 3, hp: 2020, dps: 268, skillPower: 910, shield: 0 },
    ],
  },

  // ---- 5 费（4 位）----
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
    range: 1.4,
    speed: 4.0,
    attackRate: 1.18,
    maxMana: 85,
    startMana: 35,
    skillName: '终极BOSS重拳',
    skillDesc: '跃击重砸巨型冲击波，残血触发狂暴护盾',
    shopWeightByTH: [0, 1, 5, 11, 16],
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
    range: 1.55,
    speed: 4.4,
    attackRate: 1.25,
    maxMana: 80,
    startMana: 35,
    skillName: '封禁数据浪潮',
    skillDesc: '扇形金色数据风暴真伤，全队回蓝加速',
    shopWeightByTH: [0, 1, 5, 11, 16],
    stars: [
      { star: 1, hp: 1220, dps: 88, skillPower: 360, shield: 480 },
      { star: 2, hp: 2220, dps: 158, skillPower: 650, shield: 860 },
      { star: 3, hp: 4000, dps: 280, skillPower: 1180, shield: 1580 },
    ],
  },

  viego: {
    id: 'viego',
    name: '噬魂·佛耶戈',
    title: '全息破败王',
    cost: 5,
    color: '#10b981',
    accent: '#22d3ee',
    traits: ['soulkiller', 'mech'],
    roleClass: 'assassin',
    role: '突袭·夺魂召影',
    range: 1.6,
    speed: 4.9,
    attackRate: 1.38,
    maxMana: 75,
    startMana: 30,
    skillName: '全息夺魂斩',
    skillDesc: '大范围幽蓝破败重斩，击破敌军或防塔时召唤友方全息残影助战',
    shopWeightByTH: [0, 1, 5, 11, 16],
    stars: [
      { star: 1, hp: 1180, dps: 94, skillPower: 375, shield: 360 },
      { star: 2, hp: 2140, dps: 168, skillPower: 675, shield: 650 },
      { star: 3, hp: 3860, dps: 298, skillPower: 1220, shield: 1180 },
    ],
  },

  aurora: {
    id: 'aurora',
    name: '星界·阿萝拉',
    title: '次元魔女',
    cost: 5,
    color: '#a855f7',
    accent: '#38bdf8',
    traits: ['animasquad', 'techie'],
    roleClass: 'mage',
    role: '法师·裂隙星雨',
    range: 6.2,
    speed: 4.8,
    attackRate: 1.42,
    maxMana: 75,
    startMana: 35,
    skillName: '次元裂隙穿梭',
    skillDesc: '短暂瞬移规避炮火并开启裂隙倾泻漫天紫蓝星光轰炸',
    shopWeightByTH: [0, 1, 5, 11, 16],
    stars: [
      { star: 1, hp: 880, dps: 90, skillPower: 390, shield: 320 },
      { star: 2, hp: 1600, dps: 162, skillPower: 700, shield: 580 },
      { star: 3, hp: 2880, dps: 288, skillPower: 1260, shield: 1050 },
    ],
  },
};

export const HERO_ORDER = [
  'poppy', 'seraphine', 'jax', 'shaco',
  'jinx', 'vayne', 'veigar', 'shyvana',
  'leona', 'zeri', 'draven', 'elise',
  'neeko', 'sejuani', 'zed', 'aphelios',
  'kobuko', 'garen', 'viego', 'aurora',
];

// 主城英雄点击互动短台词（20 位英雄各配置 3 句个性化简体中文）
export const HERO_INTERACT_LINES = {
  poppy: [
    '全息盾已就位，后背交给我！',
    '谁敢往前一步，尝尝像素重锤！',
    '这片绿野，由铁壁来守护！',
  ],
  seraphine: [
    '全息麦克风试音完毕，大家跟上节拍！',
    '用阳光音波给前排充能，战斗也能像演唱会！',
    '听见了吗？整座赛博之城都在和我们合唱！',
  ],
  jax: [
    '哪怕只拿一根源能灯柱，照样横扫十座炮塔！',
    '反击电盾已充能，放马过来试试！',
    '想拆我的防线？先问过我六只全息电子眼！',
  ],
  shaco: [
    '嘿嘿，城墙修得再高，也挡不住我跃墙背刺！',
    '猜猜下一秒，我会闪现在哪座加农炮后面？',
    '街头恶魔从不走正门，惊喜马上送到！',
  ],
  jinx: [
    '嘿！别眨眼，烟花马上开炸！',
    '哪座塔看着不顺眼，涂鸦了它！',
    '炮火再响一点，这样才够带劲！',
  ],
  vayne: [
    '圣银激光已锁定，暗影无处可逃。',
    '保持警惕，真正的猎手从不松懈。',
    '一发穿甲，足够解决麻烦。',
  ],
  veigar: [
    '不许说我矮！像素暗黑流星马上教你做人！',
    '哈哈哈哈，所有高血防塔都是我的加分道具！',
    '赛博老大的超频算力，已经爆表啦！',
  ],
  shyvana: [
    '机龙核心点火！准备迎击炽焰吐息吧！',
    '魔装龙甲滚烫发亮，谁敢直面我的龙爪？',
    '前排交给我就行，越烧越精神！',
  ],
  leona: [
    '破晓之光，照亮整座防线！',
    '只要我站在前排，烈日就不会坠落。',
    '轨道棱镜充能完毕，随时迎敌！',
  ],
  zeri: [
    '全身充满电了，走起！',
    '跟得上我的闪电速度吗？',
    '高压电弧就绪，一秒切入敌阵！',
  ],
  draven: [
    '双斧旋转就位，记得把镜头对准最帅的我！',
    '拆一座塔掉一袋金币，这才叫赏金艺术！',
    '欢迎来到德莱文的赛博霓虹主场！',
  ],
  elise: [
    '织一张电光脉冲网，让敌方炮台彻底哑火。',
    '别靠近我的机械蛛腿，小心被削空护甲哦。',
    '魔装机神的优雅，藏在每一束蛛网激光里。',
  ],
  neeko: [
    '妮蔻喜欢阳光，也喜欢闪亮亮的能量花！',
    '猜猜哪个才是真正的妮蔻？',
    '全息色彩绽放，大家一起开心战斗！',
  ],
  sejuani: [
    '霜甲推进，把整排炮台冻成冰雕！',
    '源计划冷核已锁死，谁也别想开出一炮！',
    '顶住风雪往前冲，胜利就在冰雾之后！',
  ],
  zed: [
    '影流无形，全息分身已锁定核心防塔。',
    '在他们转身之前，十字爆斩早已结束。',
    '辛迪加的规矩：精准切入，片甲不留。',
  ],
  aphelios: [
    '星月弹道校准确认，全体炮台进入射程。',
    '无需多言，月影轨道齐射自会替我回答。',
    '静谧月光之下，火力永不断档。',
  ],
  kobuko: [
    '终极机甲引擎预热完成，轰隆隆！',
    '别看我圆滚滚的，这一拳可是超频级的！',
    '谁想来和可酷伯切磋一回合？',
  ],
  garen: [
    '数据洪流听我号令，防线稳如磐石！',
    '违章信号一律封禁，圣剑出鞘！',
    '为了赛博之城的荣耀，全军加速！',
  ],
  viego: [
    '破败王冠归位，敌方防塔终将化作我的残影！',
    '幽蓝重斩所至，连钢铁堡垒也要俯首称臣。',
    '别怕，被我夺魂的残影会替我们继续冲锋！',
  ],
  aurora: [
    '穿过次元裂隙，炮火怎么可能打得到我呀！',
    '兔耳雷达发现目标，漫天星雨准备降落！',
    '两个世界我都看得一清二楚，准备开炸咯！',
  ],
};

// ==================== 12 大赛博之城阶梯羁绊系统 ====================

export const TRAITS = {
  exotech: {
    id: 'exotech',
    name: '源计划',
    color: '#22d3ee',
    icon: 'exotech',
    thresholds: [2, 4],
    desc: '源计划弈子获得攻速加成，每3秒释放赛博线圈范围电击（4人范围与伤害翻倍）。',
    tiers: [
      { count: 2, label: '2', effectDesc: '攻速 +32%，每 3 秒释放赛博线圈范围电击' },
      { count: 4, label: '4', effectDesc: '攻速 +60%，线圈电击范围与伤害直接翻倍！' },
    ],
  },
  streetdemon: {
    id: 'streetdemon',
    name: '街头恶魔',
    color: '#ec4899',
    icon: 'streetdemon',
    thresholds: [2, 4],
    desc: '战场绘出3/6处荧光涂鸦签名格，踏入友军获得高额攻血增幅（街头恶魔翻倍）。',
    tiers: [
      { count: 2, label: '2', effectDesc: '绘出 3 处涂鸦签名格：攻击 +16%、生命 +16%（街头恶魔翻倍）' },
      { count: 4, label: '4', effectDesc: '绘出 6 处涂鸦签名格：攻击 +32%、生命 +32%（街头恶魔翻倍）' },
    ],
  },
  animasquad: {
    id: 'animasquad',
    name: '幻灵战队',
    color: '#38bdf8',
    icon: 'animasquad',
    thresholds: [2, 4],
    desc: '每4/2.5秒召唤幻灵轨道光束精准轰炸敌方高威胁防御塔，威力随总星级提升。',
    tiers: [
      { count: 2, label: '2', effectDesc: '每 4 秒召唤幻灵轨道光束精准轰炸高威胁防塔' },
      { count: 4, label: '4', effectDesc: '每 2.5 秒高频轰炸且伤害 +65%，连带溅射周围' },
    ],
  },
  cyberboss: {
    id: 'cyberboss',
    name: '赛博老大',
    color: '#f43f5e',
    icon: 'cyberboss',
    thresholds: [2, 3],
    desc: '最强赛博老大进化终极形态（3人全员赛博老大同步巨化进化 + 技能范围暴涨）。',
    tiers: [
      { count: 2, label: '2', effectDesc: '最强赛博老大进化终极形态：生命 +40%、大招范围 +45%' },
      { count: 3, label: '3', effectDesc: '全员赛博老大同步巨化进化：生命 +55%、大招范围 +65%！' },
    ],
  },
  mech: {
    id: 'mech',
    name: '魔装机神',
    color: '#f97316',
    icon: 'mech',
    thresholds: [2, 3],
    desc: '开战自动部署悬浮「R-080T 机神支援无人机」随军发射激光（3人升级为重型熔核光束机甲炮台）。',
    tiers: [
      { count: 2, label: '2', effectDesc: '自动部署「R-080T 机神支援无人机」随军激光压制' },
      { count: 3, label: '3', effectDesc: '升级为「重型熔核光束机甲炮台」高爆穿透轰炸！' },
    ],
  },
  syndicate: {
    id: 'syndicate',
    name: '辛迪加',
    color: '#e11d48',
    icon: 'syndicate',
    thresholds: [2, 3],
    desc: '为最强辛迪加英雄戴上「暗城王冠」，大幅提升暴击与全能吸血（3人额外强化大招范围与弹道）。',
    tiers: [
      { count: 2, label: '2', effectDesc: '最强辛迪加戴上「暗城王冠」：暴击率 +35%、吸血 +24%' },
      { count: 3, label: '3', effectDesc: '全员暴击 +45%、吸血 +32%，王冠大招范围/威力 +35%' },
    ],
  },
  cypher: {
    id: 'cypher',
    name: '执事',
    color: '#10b981',
    icon: 'cypher',
    thresholds: [2],
    desc: '全队攻击提升，攻城每摧毁1座建筑额外收集「赛博情报」换取额外金币与圣水。',
    tiers: [
      { count: 2, label: '2', effectDesc: '全队攻击 +18%，每摧毁 1 座建筑额外掠夺赛博情报金币与圣水' },
    ],
  },
  godofnet: {
    id: 'godofnet',
    name: '网络之神',
    color: '#fbbf24',
    icon: 'godofnet',
    thresholds: [1],
    desc: '盖伦专属：掌控全城数据流，我方全队回蓝速度+25%、攻速+18%。',
    tiers: [
      { count: 1, label: '1', effectDesc: '全队回蓝 +25%、攻速 +18%' },
    ],
  },
  soulkiller: {
    id: 'soulkiller',
    name: '噬魂者',
    color: '#10b981',
    icon: 'soulkiller',
    thresholds: [1],
    desc: '佛耶戈专属：击杀敌方守军或摧毁防御塔时原地召唤继承55%战力的青蓝全息残影继续攻城。',
    tiers: [
      { count: 1, label: '1', effectDesc: '击破守军或防塔时召唤 55% 战力的全息残影并肩作战' },
    ],
  },
  bastion: {
    id: 'bastion',
    name: '重装壁垒',
    color: '#94a3b8',
    icon: 'bastion',
    thresholds: [2, 4, 6],
    desc: '全队获得阶梯减伤（16%/28%/40%），重装壁垒弈子登场获得厚重全息护盾。',
    tiers: [
      { count: 2, label: '2', effectDesc: '全队减伤 16%，重装弈子登场获 22% 生命护盾' },
      { count: 4, label: '4', effectDesc: '全队减伤 28%，重装弈子登场获 36% 生命护盾' },
      { count: 6, label: '6', effectDesc: '全队减伤 40%，重装弈子登场获 52% 巨额护盾！' },
    ],
  },
  rapidfire: {
    id: 'rapidfire',
    name: '火力狂徒',
    color: '#a3e635',
    icon: 'rapidfire',
    thresholds: [2, 4],
    desc: '普攻持续叠加攻速（最高8/12层），4人额外附带穿甲溅射弹幕。',
    tiers: [
      { count: 2, label: '2', effectDesc: '每次普攻叠加 +8% 攻速，最高 8 层' },
      { count: 4, label: '4', effectDesc: '最高 12 层超频攻速，普攻附带穿甲溅射弹幕！' },
    ],
  },
  techie: {
    id: 'techie',
    name: '科技术士',
    color: '#c084fc',
    icon: 'techie',
    thresholds: [2, 4],
    desc: '全队技能伤害大幅提升（+25%/+55%），大招命中防御塔时令该塔攻速降低30%持续4秒。',
    tiers: [
      { count: 2, label: '2', effectDesc: '全队技能伤害 +25%，大招命中防塔使其攻速降低 30%（4秒）' },
      { count: 4, label: '4', effectDesc: '全队技能伤害 +55%，大招降塔速 30% 并附带破甲易伤！' },
    ],
  },
};

export const TRAIT_ORDER = [
  'godofnet', 'soulkiller', 'cyberboss', 'mech', 'syndicate', 'cypher',
  'exotech', 'streetdemon', 'animasquad', 'bastion', 'rapidfire', 'techie',
];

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
    desc: '从赛博金矿与圣水收集井累计收取 500 点资源',
    metric: 'resourcesCollected',
    target: 500,
    rewardGold: 220,
    rewardElixir: 220,
    rewardChips: 25,
    rewardGems: 10,
  },
  {
    id: 'q_kill_monsters',
    name: '猎魔先锋',
    desc: '在攻城闯关中累计击杀 5 名敌方守城怪物',
    metric: 'monstersKilled',
    target: 5,
    rewardGold: 380,
    rewardElixir: 320,
    rewardChips: 35,
    rewardGems: 15,
  },
  {
    id: 'q_commander_lv3',
    name: '统帅晋升',
    desc: '通过建造与打怪闯关将首领等级提升至 3 级',
    metric: 'commanderLevel',
    target: 3,
    rewardGold: 480,
    rewardElixir: 420,
    rewardChips: 45,
    rewardGems: 20,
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
    desc: '部落领地中能量石墙总数达到 8 段',
    metric: 'wallCount',
    target: 8,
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
    name: '合金石堡',
    desc: '将赛博大本营升级至 2 级【合金石堡】，解锁激光箭塔与 3 人编队',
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
    name: '赛博要塞',
    desc: '将赛博大本营升级至 3 级【赛博要塞】，解锁脉冲迫击炮、奥术科技所与 4 人编队',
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
    name: '霓虹金堡',
    desc: '将赛博大本营升级至 4 级【霓虹金堡】，解锁奥术法师塔与 5 人编队',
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

function buildValidatedLayout(prefix, items, wallRects = [], wallPoints = [], offset = GRID_MIGRATION_OFFSET) {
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
    tryAdd(item.type, item.x + offset, item.y + offset, item.level);
  }

  for (const rect of wallRects) {
    const { x1, y1, x2, y2, level = 1, gaps = [] } = rect;
    const gapSet = new Set(gaps.map(([gx, gy]) => `${gx},${gy}`));
    for (let x = x1; x <= x2; x++) {
      if (!gapSet.has(`${x},${y1}`)) tryAdd('wall', x + offset, y1 + offset, level);
      if (!gapSet.has(`${x},${y2}`)) tryAdd('wall', x + offset, y2 + offset, level);
    }
    for (let y = y1 + 1; y < y2; y++) {
      if (!gapSet.has(`${x1},${y}`)) tryAdd('wall', x1 + offset, y + offset, level);
      if (!gapSet.has(`${x2},${y}`)) tryAdd('wall', x2 + offset, y + offset, level);
    }
  }

  for (const wp of wallPoints) {
    tryAdd('wall', wp[0] + offset, wp[1] + offset, wp[2] || 1);
  }

  return buildings;
}

// 12 个手工排布、大气舒展、分格城墙纵深布局的 36×36 攻城打怪单人战役关卡（第 3/6/9/12 关设强力首领 BOSS）
export const CAMPAIGN_LEVELS = [
  {
    id: 1,
    name: '绿林前哨',
    subtitle: '2名轻甲守城小怪巡逻，1级部队轻松打怪拆城稳拿三星',
    difficulty: '新手',
    thLevel: 1,
    guardians: 2,
    hasBoss: false,
    rewardGold: 650,
    rewardElixir: 650,
    rewardChips: 25,
    rewardGems: 10,
    rewardXp: 80,
    buildings: buildValidatedLayout(
      'c1',
      [
        { type: 'townhall', x: 11, y: 11, level: 1 },
        { type: 'cannon', x: 17, y: 13, level: 1 },
        { type: 'goldmine', x: 5, y: 11, level: 1 },
        { type: 'collector', x: 11, y: 18, level: 1 },
        { type: 'goldstorage', x: 12, y: 5, level: 1 },
      ],
      [],
      [
        [15, 16, 1], [16, 16, 1], [17, 16, 1], [18, 16, 1], [19, 16, 1], [20, 16, 1],
        [20, 15, 1], [20, 14, 1], [20, 13, 1], [20, 12, 1],
        [9, 9, 1], [10, 9, 1], [11, 9, 1], [9, 10, 1], [9, 11, 1],
      ],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 2,
    name: '双塔渡口',
    subtitle: '加农炮与激光箭塔分翼协防，3 名守城卫兵巡弋，分散小队突破',
    difficulty: '简单',
    thLevel: 1,
    guardians: 3,
    hasBoss: false,
    rewardGold: 900,
    rewardElixir: 900,
    rewardChips: 30,
    rewardGems: 12,
    rewardXp: 110,
    buildings: buildValidatedLayout(
      'c2',
      [
        { type: 'townhall', x: 11, y: 11, level: 1 },
        { type: 'cannon', x: 6, y: 13, level: 1 },
        { type: 'archertower', x: 17, y: 10, level: 1 },
        { type: 'goldmine', x: 5, y: 5, level: 1 },
        { type: 'collector', x: 18, y: 17, level: 1 },
        { type: 'goldstorage', x: 12, y: 5, level: 1 },
        { type: 'elixirstorage', x: 11, y: 17, level: 1 },
      ],
      [],
      [
        [4, 11, 1], [4, 12, 1], [4, 13, 1], [4, 14, 1], [4, 15, 1], [4, 16, 1],
        [5, 16, 1], [6, 16, 1], [7, 16, 1], [8, 16, 1], [9, 16, 1],
        [15, 8, 1], [16, 8, 1], [17, 8, 1], [18, 8, 1], [19, 8, 1], [20, 8, 1],
        [20, 9, 1], [20, 10, 1], [20, 11, 1], [20, 12, 1], [20, 13, 1],
      ],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 3,
    name: '石墙营垒',
    subtitle: '首领战！黑铁熔核机甲坐镇合金石堡，集火斩杀 BOSS 夺丰厚经验',
    difficulty: '首领',
    thLevel: 2,
    guardians: 2,
    hasBoss: true,
    bossName: '黑铁堡主·熔核机甲',
    rewardGold: 1350,
    rewardElixir: 1350,
    rewardChips: 42,
    rewardGems: 18,
    rewardXp: 180,
    buildings: buildValidatedLayout(
      'c3',
      [
        { type: 'townhall', x: 11, y: 11, level: 2 },
        { type: 'cannon', x: 7, y: 11, level: 1 },
        { type: 'cannon', x: 16, y: 12, level: 1 },
        { type: 'archertower', x: 12, y: 7, level: 1 },
        { type: 'goldstorage', x: 8, y: 15, level: 1 },
        { type: 'elixirstorage', x: 14, y: 15, level: 1 },
        { type: 'goldmine', x: 2, y: 10, level: 2 },
        { type: 'collector', x: 22, y: 13, level: 2 },
      ],
      [{ x1: 5, y1: 5, x2: 20, y2: 19, level: 1, gaps: [[12, 19], [13, 19]] }],
      [
        [10, 10, 1], [11, 10, 1], [12, 10, 1], [13, 10, 1], [14, 10, 1],
      ],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 4,
    name: '烽火炮台',
    subtitle: '脉冲迫击炮与双翼城防纵深布阵，切忌兵力扎堆',
    difficulty: '普通',
    thLevel: 2,
    guardians: 3,
    hasBoss: false,
    rewardGold: 1750,
    rewardElixir: 1750,
    rewardChips: 45,
    rewardGems: 18,
    rewardXp: 195,
    buildings: buildValidatedLayout(
      'c4',
      [
        { type: 'townhall', x: 11, y: 9, level: 2 },
        { type: 'mortar', x: 12, y: 15, level: 1 },
        { type: 'cannon', x: 7, y: 11, level: 2 },
        { type: 'archertower', x: 16, y: 11, level: 2 },
        { type: 'goldstorage', x: 8, y: 15, level: 2 },
        { type: 'elixirstorage', x: 16, y: 15, level: 2 },
        { type: 'goldmine', x: 2, y: 7, level: 2 },
        { type: 'goldmine', x: 22, y: 7, level: 2 },
        { type: 'collector', x: 2, y: 16, level: 2 },
        { type: 'collector', x: 22, y: 16, level: 2 },
      ],
      [
        { x1: 5, y1: 6, x2: 20, y2: 19, level: 2 },
        { x1: 10, y1: 8, x2: 15, y2: 13, level: 2 },
      ],
      [],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 5,
    name: '双门关隘',
    subtitle: '左右双门分格联防与 4 名城防卫兵迎敌，先清怪拆塔再收割',
    difficulty: '普通',
    thLevel: 2,
    guardians: 4,
    hasBoss: false,
    rewardGold: 2300,
    rewardElixir: 2300,
    rewardChips: 52,
    rewardGems: 20,
    rewardXp: 235,
    buildings: buildValidatedLayout(
      'c5',
      [
        { type: 'townhall', x: 11, y: 11, level: 2 },
        { type: 'mortar', x: 12, y: 7, level: 1 },
        { type: 'cannon', x: 7, y: 8, level: 2 },
        { type: 'cannon', x: 16, y: 8, level: 2 },
        { type: 'archertower', x: 7, y: 15, level: 2 },
        { type: 'archertower', x: 16, y: 15, level: 2 },
        { type: 'goldstorage', x: 11, y: 16, level: 2 },
        { type: 'elixirstorage', x: 21, y: 11, level: 2 },
        { type: 'goldmine', x: 2, y: 11, level: 2 },
        { type: 'collector', x: 11, y: 2, level: 2 },
        { type: 'barracks', x: 21, y: 19, level: 2 },
      ],
      [
        { x1: 5, y1: 5, x2: 20, y2: 20, level: 2, gaps: [[5, 12], [20, 12]] },
        { x1: 10, y1: 10, x2: 14, y2: 14, level: 2 },
      ],
      [],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 6,
    name: '奥术高塔',
    subtitle: '首领战！奥术守卫长机甲镇守赛博要塞，肉盾抗伤英雄放大招破阵',
    difficulty: '首领',
    thLevel: 3,
    guardians: 3,
    hasBoss: true,
    bossName: '奥术守卫长·熔核机甲',
    rewardGold: 3100,
    rewardElixir: 3100,
    rewardChips: 68,
    rewardGems: 28,
    rewardXp: 320,
    buildings: buildValidatedLayout(
      'c6',
      [
        { type: 'townhall', x: 11, y: 11, level: 3 },
        { type: 'wizardtower', x: 12, y: 16, level: 1 },
        { type: 'mortar', x: 12, y: 7, level: 2 },
        { type: 'cannon', x: 7, y: 11, level: 2 },
        { type: 'cannon', x: 16, y: 11, level: 2 },
        { type: 'archertower', x: 7, y: 16, level: 2 },
        { type: 'archertower', x: 16, y: 16, level: 2 },
        { type: 'goldstorage', x: 7, y: 7, level: 2 },
        { type: 'elixirstorage', x: 16, y: 7, level: 2 },
        { type: 'goldmine', x: 2, y: 7, level: 3 },
        { type: 'goldmine', x: 2, y: 16, level: 3 },
        { type: 'collector', x: 22, y: 7, level: 3 },
        { type: 'collector', x: 22, y: 16, level: 3 },
      ],
      [
        { x1: 5, y1: 5, x2: 20, y2: 20, level: 2 },
        { x1: 10, y1: 10, x2: 14, y2: 14, level: 3 },
      ],
      [
        [10, 6, 2], [10, 7, 2], [10, 8, 2], [10, 9, 2],
        [15, 15, 2], [15, 16, 2], [15, 17, 2], [15, 18, 2],
      ],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 7,
    name: '十字坚城',
    subtitle: '内城十字能量石墙划分四大防御舱室，爆破炸弹人开路显神威',
    difficulty: '进阶',
    thLevel: 3,
    guardians: 4,
    hasBoss: false,
    rewardGold: 3900,
    rewardElixir: 3900,
    rewardChips: 72,
    rewardGems: 28,
    rewardXp: 345,
    buildings: buildValidatedLayout(
      'c7',
      [
        { type: 'townhall', x: 11, y: 11, level: 3 },
        { type: 'wizardtower', x: 7, y: 7, level: 2 },
        { type: 'mortar', x: 16, y: 16, level: 2 },
        { type: 'cannon', x: 16, y: 7, level: 3 },
        { type: 'cannon', x: 7, y: 16, level: 3 },
        { type: 'cannon', x: 12, y: 18, level: 2 },
        { type: 'archertower', x: 11, y: 6, level: 3 },
        { type: 'archertower', x: 18, y: 12, level: 3 },
        { type: 'goldstorage', x: 6, y: 11, level: 3 },
        { type: 'elixirstorage', x: 16, y: 11, level: 3 },
        { type: 'goldmine', x: 1, y: 5, level: 3 },
        { type: 'collector', x: 23, y: 5, level: 3 },
        { type: 'goldmine', x: 1, y: 19, level: 3 },
        { type: 'collector', x: 23, y: 19, level: 3 },
      ],
      [
        { x1: 4, y1: 4, x2: 21, y2: 21, level: 3 },
        { x1: 10, y1: 10, x2: 14, y2: 14, level: 3 },
      ],
      [
        [5, 10, 3], [6, 10, 3], [7, 10, 3], [8, 10, 3], [9, 10, 3],
        [15, 14, 3], [16, 14, 3], [17, 14, 3], [18, 14, 3], [19, 14, 3], [20, 14, 3],
      ],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 8,
    name: '黑石要塞',
    subtitle: '六塔交叉火力网与重甲卫兵联防，内外双层回字城墙纵深严密',
    difficulty: '困难',
    thLevel: 3,
    guardians: 4,
    hasBoss: false,
    rewardGold: 5000,
    rewardElixir: 5000,
    rewardChips: 85,
    rewardGems: 32,
    rewardXp: 400,
    buildings: buildValidatedLayout(
      'c8',
      [
        { type: 'townhall', x: 11, y: 11, level: 3 },
        { type: 'wizardtower', x: 12, y: 6, level: 2 },
        { type: 'mortar', x: 12, y: 17, level: 3 },
        { type: 'cannon', x: 6, y: 11, level: 3 },
        { type: 'cannon', x: 17, y: 11, level: 3 },
        { type: 'cannon', x: 8, y: 17, level: 3 },
        { type: 'archertower', x: 7, y: 6, level: 3 },
        { type: 'archertower', x: 17, y: 6, level: 3 },
        { type: 'archertower', x: 17, y: 17, level: 3 },
        { type: 'goldstorage', x: 6, y: 15, level: 3 },
        { type: 'elixirstorage', x: 17, y: 14, level: 3 },
        { type: 'goldmine', x: 1, y: 9, level: 3 },
        { type: 'goldmine', x: 1, y: 15, level: 3 },
        { type: 'collector', x: 23, y: 9, level: 3 },
        { type: 'collector', x: 23, y: 15, level: 3 },
      ],
      [
        { x1: 4, y1: 4, x2: 21, y2: 21, level: 3 },
        { x1: 10, y1: 10, x2: 14, y2: 14, level: 3 },
      ],
      [
        [10, 5, 3], [10, 6, 3], [10, 7, 3], [10, 8, 3], [10, 9, 3],
        [14, 15, 3], [14, 16, 3], [14, 17, 3], [14, 18, 3], [14, 19, 3], [14, 20, 3],
      ],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 9,
    name: '双炮高地',
    subtitle: '首领战！炽金统领机甲亲率精锐守城，配合治疗法术正面攻坚',
    difficulty: '首领',
    thLevel: 4,
    guardians: 4,
    hasBoss: true,
    bossName: '炽金统领·熔核机甲',
    rewardGold: 6600,
    rewardElixir: 6600,
    rewardChips: 110,
    rewardGems: 42,
    rewardXp: 520,
    buildings: buildValidatedLayout(
      'c9',
      [
        { type: 'townhall', x: 11, y: 11, level: 4 },
        { type: 'mortar', x: 6, y: 6, level: 3 },
        { type: 'mortar', x: 17, y: 17, level: 3 },
        { type: 'wizardtower', x: 17, y: 6, level: 3 },
        { type: 'wizardtower', x: 6, y: 17, level: 3 },
        { type: 'cannon', x: 6, y: 10, level: 3 },
        { type: 'cannon', x: 18, y: 10, level: 3 },
        { type: 'cannon', x: 11, y: 18, level: 3 },
        { type: 'archertower', x: 11, y: 6, level: 3 },
        { type: 'archertower', x: 18, y: 14, level: 3 },
        { type: 'archertower', x: 6, y: 14, level: 3 },
        { type: 'goldstorage', x: 14, y: 17, level: 4 },
        { type: 'elixirstorage', x: 14, y: 6, level: 4 },
        { type: 'goldmine', x: 1, y: 11, level: 4 },
        { type: 'collector', x: 23, y: 11, level: 4 },
      ],
      [
        { x1: 4, y1: 4, x2: 21, y2: 21, level: 3 },
        { x1: 10, y1: 10, x2: 14, y2: 14, level: 4 },
      ],
      [
        [9, 5, 3], [9, 6, 3], [9, 7, 3], [9, 8, 3], [9, 9, 3],
        [15, 15, 3], [15, 16, 3], [15, 17, 3], [15, 18, 3], [15, 19, 3], [15, 20, 3],
      ],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 10,
    name: '秘法星廊',
    subtitle: '重甲能量石墙分格护卫双奥术法师塔，狂暴法术速破防线',
    difficulty: '精英',
    thLevel: 4,
    guardians: 5,
    hasBoss: false,
    rewardGold: 8200,
    rewardElixir: 8200,
    rewardChips: 120,
    rewardGems: 45,
    rewardXp: 560,
    buildings: buildValidatedLayout(
      'c10',
      [
        { type: 'townhall', x: 11, y: 11, level: 4 },
        { type: 'wizardtower', x: 6, y: 11, level: 3 },
        { type: 'wizardtower', x: 18, y: 11, level: 3 },
        { type: 'mortar', x: 12, y: 6, level: 4 },
        { type: 'mortar', x: 12, y: 18, level: 4 },
        { type: 'cannon', x: 6, y: 6, level: 4 },
        { type: 'cannon', x: 18, y: 6, level: 4 },
        { type: 'cannon', x: 6, y: 18, level: 4 },
        { type: 'cannon', x: 18, y: 18, level: 4 },
        { type: 'archertower', x: 15, y: 6, level: 4 },
        { type: 'archertower', x: 9, y: 18, level: 4 },
        { type: 'archertower', x: 18, y: 14, level: 4 },
        { type: 'goldstorage', x: 6, y: 14, level: 4 },
        { type: 'elixirstorage', x: 9, y: 6, level: 4 },
        { type: 'goldmine', x: 1, y: 11, level: 4 },
        { type: 'collector', x: 23, y: 11, level: 4 },
      ],
      [
        { x1: 4, y1: 4, x2: 21, y2: 21, level: 4 },
        { x1: 10, y1: 10, x2: 14, y2: 14, level: 4 },
      ],
      [
        [5, 10, 4], [6, 10, 4], [7, 10, 4], [8, 10, 4], [9, 10, 4],
        [15, 14, 4], [16, 14, 4], [17, 14, 4], [18, 14, 4], [19, 14, 4], [20, 14, 4],
      ],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 11,
    name: '黄金王城',
    subtitle: '五级圣光王城多层宽广重防，5 名重甲守卫严阵以待',
    difficulty: '史诗',
    thLevel: 5,
    guardians: 5,
    hasBoss: false,
    rewardGold: 10800,
    rewardElixir: 10800,
    rewardChips: 150,
    rewardGems: 55,
    rewardXp: 680,
    buildings: buildValidatedLayout(
      'c11',
      [
        { type: 'townhall', x: 11, y: 11, level: 5 },
        { type: 'wizardtower', x: 8, y: 6, level: 4 },
        { type: 'wizardtower', x: 16, y: 18, level: 4 },
        { type: 'mortar', x: 16, y: 6, level: 4 },
        { type: 'mortar', x: 8, y: 18, level: 4 },
        { type: 'cannon', x: 5, y: 10, level: 4 },
        { type: 'cannon', x: 19, y: 14, level: 4 },
        { type: 'cannon', x: 11, y: 5, level: 4 },
        { type: 'cannon', x: 12, y: 19, level: 4 },
        { type: 'archertower', x: 5, y: 5, level: 4 },
        { type: 'archertower', x: 19, y: 10, level: 4 },
        { type: 'archertower', x: 5, y: 14, level: 4 },
        { type: 'archertower', x: 19, y: 19, level: 4 },
        { type: 'goldstorage', x: 14, y: 5, level: 4 },
        { type: 'elixirstorage', x: 9, y: 19, level: 4 },
        { type: 'goldmine', x: 0, y: 11, level: 5 },
        { type: 'collector', x: 24, y: 11, level: 5 },
      ],
      [
        { x1: 3, y1: 3, x2: 22, y2: 22, level: 4 },
        { x1: 10, y1: 10, x2: 14, y2: 14, level: 5 },
      ],
      [
        [10, 4, 4], [10, 5, 4], [10, 6, 4], [10, 7, 4], [10, 8, 4], [10, 9, 4],
        [14, 15, 4], [14, 16, 4], [14, 17, 4], [14, 18, 4], [14, 19, 4], [14, 20, 4], [14, 21, 4],
      ],
      GRID_MIGRATION_OFFSET
    ),
  },
  {
    id: 12,
    name: '圣光王座',
    subtitle: '终极首领战！圣光机甲王镇守五级宏伟王城，击败登顶部落之巅',
    difficulty: '终极首领',
    thLevel: 5,
    guardians: 6,
    hasBoss: true,
    bossName: '圣光终极守卫·机甲王',
    rewardGold: 15500,
    rewardElixir: 15500,
    rewardChips: 240,
    rewardGems: 90,
    rewardXp: 950,
    buildings: buildValidatedLayout(
      'c12',
      [
        { type: 'townhall', x: 11, y: 11, level: 5 },
        { type: 'wizardtower', x: 6, y: 11, level: 5 },
        { type: 'wizardtower', x: 18, y: 11, level: 5 },
        { type: 'mortar', x: 11, y: 6, level: 5 },
        { type: 'mortar', x: 12, y: 18, level: 5 },
        { type: 'cannon', x: 5, y: 5, level: 5 },
        { type: 'cannon', x: 19, y: 5, level: 5 },
        { type: 'cannon', x: 5, y: 19, level: 5 },
        { type: 'cannon', x: 19, y: 19, level: 5 },
        { type: 'archertower', x: 8, y: 5, level: 5 },
        { type: 'archertower', x: 5, y: 8, level: 5 },
        { type: 'archertower', x: 5, y: 15, level: 5 },
        { type: 'archertower', x: 19, y: 8, level: 5 },
        { type: 'goldstorage', x: 15, y: 5, level: 5 },
        { type: 'elixirstorage', x: 8, y: 19, level: 5 },
        { type: 'lab', x: 19, y: 15, level: 5 },
        { type: 'goldmine', x: 0, y: 11, level: 5 },
        { type: 'collector', x: 24, y: 11, level: 5 },
      ],
      [
        { x1: 3, y1: 3, x2: 22, y2: 22, level: 5 },
        { x1: 10, y1: 10, x2: 14, y2: 14, level: 5 },
      ],
      [
        [4, 10, 5], [5, 10, 5], [6, 10, 5], [7, 10, 5], [8, 10, 5], [9, 10, 5],
        [15, 14, 5], [16, 14, 5], [17, 14, 5], [18, 14, 5], [19, 14, 5], [20, 14, 5], [21, 14, 5],
      ],
      GRID_MIGRATION_OFFSET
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

  const edgePad = Math.max(4, wallPadding + 2);
  const thX = Math.floor((GRID_SIZE - 3) / 2) + randInt(-1, 1);
  const thY = Math.floor((GRID_SIZE - 3) / 2) + randInt(-1, 1);
  tryPlace('townhall', thX, thY, targetTH, edgePad);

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

  // 36×36 宽敞内城排布：建筑间留足 2~3 格通道与双层城墙分格空间，大气舒展
  const innerSpots = [
    [thX - 5, thY], [thX + 6, thY], [thX, thY - 5], [thX + 1, thY + 6],
    [thX - 5, thY - 5], [thX + 6, thY - 5], [thX - 5, thY + 6], [thX + 6, thY + 6],
    [thX - 8, thY + 1], [thX + 9, thY + 1], [thX + 1, thY - 8], [thX, thY + 9],
    [thX - 4, thY - 3], [thX + 5, thY - 3], [thX - 4, thY + 4], [thX + 5, thY + 4],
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

  const wx1 = Math.max(edgePad, minX - 1);
  const wy1 = Math.max(edgePad, minY - 1);
  const wx2 = Math.min(GRID_SIZE - 1 - edgePad, maxX + 1);
  const wy2 = Math.min(GRID_SIZE - 1 - edgePad, maxY + 1);
  const wallLevel = Math.max(1, Math.min(5, targetTH + (defenseOffset < 0 ? -1 : 0)));
  const leaveGate = targetTH === 1 || Math.random() < leaveGateChance;
  const gateX = Math.floor((wx1 + wx2) / 2);

  for (let x = wx1; x <= wx2; x++) {
    tryPlace('wall', x, wy1, wallLevel, edgePad - 1);
    if (!(leaveGate && x === gateX)) {
      tryPlace('wall', x, wy2, wallLevel, edgePad - 1);
    }
  }
  for (let y = wy1 + 1; y < wy2; y++) {
    tryPlace('wall', wx1, y, wallLevel, edgePad - 1);
    tryPlace('wall', wx2, y, wallLevel, edgePad - 1);
  }
  // 2 本及以上增加内城护墙环，形成《部落冲突》经典分格城防层次
  if (targetTH >= 2) {
    const ix1 = thX - 1;
    const iy1 = thY - 1;
    const ix2 = thX + 3;
    const iy2 = thY + 3;
    for (let x = ix1; x <= ix2; x++) {
      tryPlace('wall', x, iy1, wallLevel, 2);
      tryPlace('wall', x, iy2, wallLevel, 2);
    }
    for (let y = iy1 + 1; y < iy2; y++) {
      tryPlace('wall', ix1, y, wallLevel, 2);
      tryPlace('wall', ix2, y, wallLevel, 2);
    }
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

  const outerMin = Math.max(2, wx1 - 3);
  const outerMax = Math.min(GRID_SIZE - 4, wx2 + 2);
  const outerCandidates = [
    [outerMin, outerMin], [outerMax, outerMin], [outerMin, outerMax], [outerMax, outerMax],
    [thX - 1, outerMin], [thX + 2, outerMin], [outerMin, thY - 1], [outerMax, thY - 1],
    [thX - 1, outerMax], [thX + 2, outerMax], [outerMin, thY + 2], [outerMax, thY + 2],
    [wx1 - 3, wy1 + 1], [wx2 + 2, wy1 + 1], [wx1 + 1, wy1 - 3], [wx1 + 1, wy2 + 2],
  ];
  for (let i = outerCandidates.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [outerCandidates[i], outerCandidates[j]] = [outerCandidates[j], outerCandidates[i]];
  }

  for (const item of outerItems) {
    for (const [ox, oy] of outerCandidates) {
      if (tryPlace(item.type, ox, oy, item.level, 2)) break;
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
    guardians: Math.min(5, Math.max(2, targetTH + 1)),
    hasBoss: targetTH >= 3,
    rewardGold,
    rewardElixir,
    rewardChips,
    rewardXp: 70 + targetTH * 55,
    trophyGain: 18 + Math.max(0, targetTH - clampedTH) * 6 + randInt(0, 8),
    trophyLoss: 8 + randInt(0, 6),
    buildings,
  };
}

// 家园防线守城演练波次生成器（全部使用精简后的 3 种轻科技部落士兵）
export function generateDefenseWave(thLevel = 1, defenseWins = 0) {
  const th = Math.max(1, Math.min(5, Math.round(thLevel || 1)));
  const wins = Math.max(0, Math.floor(defenseWins || 0));
  const waveNumber = wins + 1;
  const troopLv = Math.max(1, Math.min(5, th + (wins >= 5 ? 1 : 0) - (wins === 0 && th > 1 ? 1 : 0)));

  const edges = ['bottom', 'right', 'left', 'top'];
  const pickEdge = (idx) => edges[(idx + wins) % edges.length];

  const enemyWave = [];

  if (th === 1 && wins === 0) {
    enemyWave.push(
      { delaySec: 0.6, troopId: 'barbarian', count: 2, level: 1, edge: 'bottom' },
      { delaySec: 6.5, troopId: 'archer', count: 2, level: 1, edge: 'right' },
      { delaySec: 12.5, troopId: 'barbarian', count: 2, level: 1, edge: 'left' }
    );
  } else {
    const scale = 1 + Math.min(wins, 6) * 0.14;
    const barbCount = Math.round((3 + th * 2.8) * scale);
    const archerCount = Math.round((2 + th * 2.2) * scale);
    const wbCount = th >= 2 || wins >= 2 ? Math.max(1, Math.round(th * 0.95)) : 0;

    enemyWave.push({ delaySec: 0.8, troopId: 'barbarian', count: Math.ceil(barbCount * 0.55), level: troopLv, edge: pickEdge(0) });
    if (wbCount > 0) {
      enemyWave.push({ delaySec: 3.0, troopId: 'wallbreaker', count: wbCount, level: troopLv, edge: pickEdge(0) });
    }
    enemyWave.push({ delaySec: 6.2, troopId: 'archer', count: archerCount, level: troopLv, edge: pickEdge(1) });
    if (barbCount > 3) {
      enemyWave.push({ delaySec: 10.5, troopId: 'barbarian', count: Math.floor(barbCount * 0.45), level: troopLv, edge: pickEdge(2) });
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
