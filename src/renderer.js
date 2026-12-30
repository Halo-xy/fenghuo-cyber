/**
 * 《烽火部落 · 赛博之城》5.0 全高清 2.5D 立体渲染引擎
 * 严格遵循视觉铁律：
 * - 底图使用整张高清《部落冲突》阳光绿野菱形空地 + 四周密林 + 底部海岸原画
 * - 18×18 逻辑格与原画菱形草坪四顶点双线性严格对齐，零草坪河流、零代码棋盘地
 * - 全部 5 级大本营、11 种赛博建筑、8 位赛博英雄、3 种轻科技士兵、2 种守城怪/BOSS 均使用独立高清透明 3D 手办 PNG
 * - 统一左上暖阳光照 + 柔和地面投影，严禁圆形棋子底座
 */

import {
  GRID_SIZE,
  BUILDINGS,
  OBSTACLES,
  HEROES,
  TROOPS,
  MONSTERS,
  UNIT_VISUAL_SCALE,
  HERO_INTERACT_LINES,
} from './config.js';
import { mapViewportRectToStage } from './viewport.js';
import {
  MAP_ASSETS,
  TOWNHALL_TIER_URLS,
  BUILDING_URLS,
  TIERED_BUILDING_URLS,
  TURRET_PART_ASSETS,
  TIERED_TURRET_PART_ASSETS,
  HERO_URLS,
  HERO_SPRITESHEETS,
  UNIT_SPRITESHEETS,
  TROOP_URLS,
  MONSTER_URLS,
  UNIT_URLS,
  OBSTACLE_URLS,
  BUILDING_VISUAL_META,
} from './asset-manifest.js';

const DEFAULT_UNIT_VISUAL_SCALE = {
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
  bossMechBaseH: 73,
};

const DEFAULT_HERO_INTERACT_LINES = {
  poppy: ['盾牌擦得锃亮，随时能顶上去！', '别看我个头小，城门可撞不开我。'],
  jinx: ['想看霓虹烟花吗？我包里还有十发！', '谁敢靠近草坪，我先请他吃爆弹。'],
  vayne: ['圣银激光已校准，夜色也藏不住目标。', '保持呼吸节奏，三连矢从不落空。'],
  leona: ['日光轨道充能完毕，前排交给我来守。', '站稳阵脚，炽日盾墙不会后退半步！'],
  zeri: ['高压电弧滋滋作响，跑起来才带劲！', '想追上我？先跟上电流的速度再说。'],
  neeko: ['全息涂鸦换个颜色，大家都会更开心！', '妮蔻正在观察草坪，今天太阳真暖和。'],
  kobuko: ['机甲核心稳稳运转，随时重拳出击！', '只要我在前面站着，队友就尽管输出！'],
  garen: ['全城数据流尽在掌握，准备冲锋！', '保持列阵，胜利的指令很快下达。'],
};

/**
 * 统一角色视觉基准高度（SPEC R1 2.2）
 * - 英雄：1★=58px, 2★=61px, 3★=64px, isCyberBossFinal=68px
 * - 小兵：barbarian/archer=41px, wallbreaker=38px
 * - 守城怪：guardian=54px, boss_mech=82px
 */
export function getUnitBaseHeight(unit) {
  const scaleCfg = UNIT_VISUAL_SCALE || DEFAULT_UNIT_VISUAL_SCALE;
  if (!unit) return Number(scaleCfg.troopBaseH ?? 27);

  if (unit.isBuilder) {
    return Number(scaleCfg.builderBaseH ?? 26);
  }

  if (unit.isHero) {
    if (unit.isCyberBossFinal) {
      return Number(scaleCfg.heroBossFinalH ?? 48);
    }
    const star = clamp(Math.floor(Number(unit.star) || 1), 1, 3);
    const base = Number(scaleCfg.heroBaseH ?? 42);
    const step = Number(scaleCfg.heroStarStepH ?? 2);
    return base + (star - 1) * step;
  }

  const monId = unit.monsterId || unit.troopId;
  if (unit.isMonster || unit.isBoss || monId === 'scout' || monId === 'guardian' || monId === 'boss_mech') {
    if (unit.isBoss || monId === 'boss_mech') {
      return Number(scaleCfg.bossMechBaseH ?? 73);
    }
    if (monId === 'scout') {
      return Number(scaleCfg.scoutBaseH ?? 25);
    }
    return Number(scaleCfg.guardianBaseH ?? 34);
  }

  const troopId = unit.troopId || 'barbarian';
  if (troopId === 'wallbreaker') {
    return Number(scaleCfg.wallbreakerBaseH ?? 27);
  }
  return Number(scaleCfg.troopBaseH ?? 27);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

const MAP_CFG = MAP_ASSETS.village_base;
const CORNERS = MAP_CFG.meadowCorners;

// 18×18 逻辑格 -> 世界坐标（相对底图中心 960, 540）
export function gridToWorld(gx, gy) {
  const u = gx / GRID_SIZE;
  const v = gy / GRID_SIZE;
  const w00 = (1 - u) * (1 - v);
  const w10 = u * (1 - v);
  const w11 = u * v;
  const w01 = (1 - u) * v;
  return {
    wx: CORNERS.top.wx * w00 + CORNERS.right.wx * w10 + CORNERS.bottom.wx * w11 + CORNERS.left.wx * w01,
    wy: CORNERS.top.wy * w00 + CORNERS.right.wy * w10 + CORNERS.bottom.wy * w11 + CORNERS.left.wy * w01,
  };
}

// 世界坐标 -> 18×18 逻辑格（牛顿迭代精确反解双线性映射，误差 < 1e-4 格）
export function worldToGrid(wx, wy) {
  // 线性近似初值（以中点为中心展开）
  const cx = (CORNERS.top.wx + CORNERS.right.wx + CORNERS.bottom.wx + CORNERS.left.wx) * 0.25;
  const cy = (CORNERS.top.wy + CORNERS.right.wy + CORNERS.bottom.wy + CORNERS.left.wy) * 0.25;
  const halfX = (CORNERS.right.wx - CORNERS.left.wx) * 0.5;
  const halfY = (CORNERS.bottom.wy - CORNERS.top.wy) * 0.5;
  const dx = (wx - cx) / Math.max(1, halfX);
  const dy = (wy - cy) / Math.max(1, halfY);
  let u = 0.5 + (dx + dy) * 0.5;
  let v = 0.5 + (dy - dx) * 0.5;

  const { top: p00, right: p10, bottom: p11, left: p01 } = CORNERS;
  for (let iter = 0; iter < 5; iter++) {
    const f0 = (1 - u) * (1 - v) * p00.wx + u * (1 - v) * p10.wx + u * v * p11.wx + (1 - u) * v * p01.wx - wx;
    const f1 = (1 - u) * (1 - v) * p00.wy + u * (1 - v) * p10.wy + u * v * p11.wy + (1 - u) * v * p01.wy - wy;
    if (Math.abs(f0) < 0.02 && Math.abs(f1) < 0.02) break;
    const j00 = (1 - v) * (p10.wx - p00.wx) + v * (p11.wx - p01.wx);
    const j01 = (1 - u) * (p01.wx - p00.wx) + u * (p11.wx - p10.wx);
    const j10 = (1 - v) * (p10.wy - p00.wy) + v * (p11.wy - p01.wy);
    const j11 = (1 - u) * (p01.wy - p00.wy) + u * (p11.wy - p10.wy);
    const det = j00 * j11 - j01 * j10;
    if (Math.abs(det) < 1e-6) break;
    u -= (j11 * f0 - j01 * f1) / det;
    v -= (-j10 * f0 + j00 * f1) / det;
  }

  return { gx: u * GRID_SIZE, gy: v * GRID_SIZE };
}

// 纵深透视系数：近处稍大、远处略小，增强立体空间感
export function getPerspectiveScale(gx, gy) {
  const depth = clamp((gx + gy) / (GRID_SIZE * 2), 0, 1);
  return 0.87 + depth * 0.22;
}

// 等级科技点缀色（2~5级随阶梯跃升）
const LEVEL_ACCENT_COLORS = {
  1: null,
  2: '#38bdf8',
  3: '#22d3ee',
  4: '#c084fc',
  5: '#fbbf24',
};

const ROLE_TAG_COLORS = {
  tank: '#0284c7',
  assassin: '#ea580c',
  marksman: '#e11d48',
  mage: '#7c3aed',
};

// 分阶段按需图片缓存池：Stage 1 仅拉取首屏进城必需核心资源，Stage 2 进城后静默后台预加载
function createAssetBank({ deferAll = false } = {}) {
  const bank = {
    map: null,
    enemyMap: null,
    townhalls: {},
    buildings: {},
    tieredBuildings: {},
    turretParts: {},
    tieredTurretParts: {},
    heroes: {},
    heroSheets: {},
    unitSheets: {},
    troops: {},
    monsters: {},
    units: {},
    obstacles: {},
    loadedCount: 0,
    totalCount: 0,
    stage1Keys: [],
    stage2Started: false,
    _started: new Set(),
    _settled: new Map(), // key -> 'ok' | 'err'
  };

  const loadOnce = (key, src, assign) => {
    if (!src || bank._started.has(key)) return;
    bank._started.add(key);
    bank.totalCount++;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      bank.loadedCount++;
      bank._settled.set(key, 'ok');
      assign({ ok: true, img, w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
    };
    img.onerror = () => {
      bank._settled.set(key, 'err');
      assign({ ok: false, img: null, w: 1, h: 1 });
    };
    img.src = src;
  };

  const loadSheetOnce = (unitId) => {
    const allSheets = UNIT_SPRITESHEETS || HERO_SPRITESHEETS || {};
    const cfg = allSheets[unitId];
    if (!cfg) return;
    const key = `sheet:${unitId}`;
    if (bank._started.has(key)) return;
    bank._started.add(key);

    let entry = bank.unitSheets[unitId];
    if (!entry) {
      entry = { ok: false, img: null, meta: null };
      bank.unitSheets[unitId] = entry;
      if (HERO_SPRITESHEETS && HERO_SPRITESHEETS[unitId]) {
        bank.heroSheets[unitId] = entry;
      }
    }

    bank.totalCount++;
    let imgDone = false;
    let metaDone = typeof fetch !== 'function';
    const checkSettle = () => {
      if (!imgDone || !metaDone) return;
      const ok = Boolean(entry.img && entry.meta);
      entry.ok = ok;
      bank._settled.set(key, ok ? 'ok' : 'err');
    };

    const sheetImg = new Image();
    sheetImg.decoding = 'async';
    sheetImg.onload = () => {
      bank.loadedCount++;
      entry.img = sheetImg;
      imgDone = true;
      checkSettle();
    };
    sheetImg.onerror = () => {
      entry.img = null;
      imgDone = true;
      checkSettle();
    };
    sheetImg.src = cfg.image;

    if (typeof fetch === 'function') {
      fetch(cfg.meta)
        .then((r) => (r.ok ? r.json() : null))
        .then((meta) => {
          if (meta && meta.clips) entry.meta = meta;
        })
        .catch(() => {})
        .finally(() => {
          metaDone = true;
          checkSettle();
        });
    }
  };

  bank.ensureMap = () => loadOnce('map:village', MAP_CFG.src, (res) => { bank.map = res; });
  bank.ensureEnemyMap = () => {
    if (MAP_ASSETS.enemy_base?.src) {
      loadOnce('map:enemy', MAP_ASSETS.enemy_base.src, (res) => { bank.enemyMap = res; });
    }
  };
  bank.ensureTownhall = (lv) => {
    const n = clamp(Math.floor(Number(lv) || 1), 1, 5);
    const src = TOWNHALL_TIER_URLS[n];
    if (src) loadOnce(`th:${n}`, src, (res) => { bank.townhalls[n] = res; });
  };
  bank.ensureBuilding = (type) => {
    if (!type || type === 'townhall') return;
    const src = BUILDING_URLS[type];
    if (src) loadOnce(`bld:${type}`, src, (res) => { bank.buildings[type] = res; });
  };
  // v17 高阶真 3D 建筑按需懒加载（绝不进入 Stage 1 首屏！）
  bank.ensureTieredBuilding = (type, tier) => {
    const t = Number(tier) || 1;
    if (t <= 1) return;
    const src = TIERED_BUILDING_URLS?.[type]?.[t];
    if (!src) return;
    if (!bank.tieredBuildings[type]) bank.tieredBuildings[type] = {};
    loadOnce(`tbld:${type}:${t}`, src, (res) => { bank.tieredBuildings[type][t] = res; });
  };
  bank.ensureTurret = (type) => {
    const cfg = TURRET_PART_ASSETS?.[type];
    if (!cfg) return;
    if (!bank.turretParts[type]) bank.turretParts[type] = { base: null, dirs: null, cfg };
    const part = bank.turretParts[type];
    loadOnce(`turret:${type}:base`, cfg.base, (res) => { part.base = res; });
    loadOnce(`turret:${type}:dirs`, cfg.turretDirs, (res) => { part.dirs = res; });
  };
  bank.ensureTieredTurret = (type, tier) => {
    const t = Number(tier) || 1;
    if (t <= 1) return;
    const cfg = TIERED_TURRET_PART_ASSETS?.[type]?.[t];
    if (!cfg) return;
    if (!bank.tieredTurretParts[type]) bank.tieredTurretParts[type] = {};
    if (!bank.tieredTurretParts[type][t]) bank.tieredTurretParts[type][t] = { base: null, dirs: null, cfg };
    const part = bank.tieredTurretParts[type][t];
    loadOnce(`tturret:${type}:${t}:base`, cfg.base, (res) => { part.base = res; });
    loadOnce(`tturret:${type}:${t}:dirs`, cfg.turretDirs, (res) => { part.dirs = res; });
  };
  bank.ensureHero = (heroId) => {
    const src = HERO_URLS[heroId];
    if (src) loadOnce(`hero:${heroId}`, src, (res) => { bank.heroes[heroId] = res; });
  };
  bank.ensureUnitSheet = (unitId) => loadSheetOnce(unitId);
  bank.ensureHeroAssets = (heroId, { includeSheet = true } = {}) => {
    if (!heroId || !HERO_URLS[heroId]) return;
    bank.ensureHero(heroId);
    if (includeSheet) bank.ensureUnitSheet(heroId);
  };
  bank.ensureTroop = (troopId) => {
    const src = TROOP_URLS[troopId];
    if (src) loadOnce(`troop:${troopId}`, src, (res) => { bank.troops[troopId] = res; });
  };
  bank.ensureMonster = (monsterId) => {
    const src = MONSTER_URLS[monsterId];
    if (src) loadOnce(`monster:${monsterId}`, src, (res) => { bank.monsters[monsterId] = res; });
  };
  bank.ensureUnit = (unitId) => {
    const src = UNIT_URLS?.[unitId];
    if (src) loadOnce(`unit:${unitId}`, src, (res) => { bank.units[unitId] = res; });
  };
  bank.ensureObstacle = (kind) => {
    const src = OBSTACLE_URLS?.[kind];
    if (src) loadOnce(`obs:${kind}`, src, (res) => { bank.obstacles[kind] = res; });
  };

  // Stage 1：严格覆盖首屏主城必备素材（主城底图、当前大本营、工人小屋、建筑工人四向动作表、3种障碍物及当前已摆设施/在场英雄）
  bank.preloadStage1 = (state = null) => {
    const req = new Set();
    bank.ensureMap();
    req.add('map:village');

    const blds = Array.isArray(state?.buildings) ? state.buildings : [];
    const thBld = blds.find((b) => b.type === 'townhall');
    const curThLv = clamp(Math.floor(Number(thBld?.level) || 1), 1, 5);
    bank.ensureTownhall(curThLv);
    req.add(`th:${curThLv}`);

    bank.ensureBuilding('builderhut');
    req.add('bld:builderhut');
    for (const b of blds) {
      if (!b || !b.type || b.type === 'townhall') continue;
      bank.ensureBuilding(b.type);
      if (BUILDING_URLS[b.type]) req.add(`bld:${b.type}`);
      if (TURRET_PART_ASSETS?.[b.type]) {
        bank.ensureTurret(b.type);
        req.add(`turret:${b.type}:base`);
        req.add(`turret:${b.type}:dirs`);
      }
    }

    bank.ensureUnit('builder');
    req.add('unit:builder');
    bank.ensureUnitSheet('builder');
    req.add('sheet:builder');

    for (const kind of Object.keys(OBSTACLE_URLS || {})) {
      bank.ensureObstacle(kind);
      req.add(`obs:${kind}`);
    }

    // 向导波比立绘（第 1 幕气泡即刻显示）
    bank.ensureHero('poppy');
    req.add('hero:poppy');

    // 老存档已有上阵英雄或兵营驻兵时，一并纳入首屏就绪队列，进城零空阴影（严禁预拉未拥有英雄！）
    const bench = Array.isArray(state?.heroBench) ? state.heroBench : [];
    const squadIds = Array.isArray(state?.heroSquad) ? state.heroSquad.slice(0, 6) : [];
    for (const uid of squadIds) {
      const h = bench.find((x) => x.uid === uid);
      if (h?.heroId && HERO_URLS[h.heroId]) {
        bank.ensureHero(h.heroId);
        req.add(`hero:${h.heroId}`);
        bank.ensureUnitSheet(h.heroId);
        req.add(`sheet:${h.heroId}`);
      }
    }
    if (state?.army && blds.some((b) => b.type === 'barracks' && b.status !== 'building')) {
      for (const tid of ['barbarian', 'archer', 'wallbreaker']) {
        if ((state.army[tid] || 0) > 0) {
          bank.ensureUnitSheet(tid);
          req.add(`sheet:${tid}`);
        }
      }
    }

    bank.stage1Keys = Array.from(req);
  };

  // Stage 2：进城后静默后台按需预加载（敌方地图、高阶大本营、常规建筑炮台、小兵/怪物动作表 + 仅玩家已拥有的英雄，绝不盲目全量预下载未拥有英雄的 8×12 动作表！）
  bank.preloadStage2 = (state = null) => {
    if (bank.stage2Started) {
      // 若后续招募了新英雄，顺手补齐已拥有英雄的动作表
      const bench = Array.isArray(state?.heroBench) ? state.heroBench : [];
      for (const h of bench) {
        if (h?.heroId && HERO_URLS[h.heroId]) {
          bank.ensureHero(h.heroId);
          bank.ensureUnitSheet(h.heroId);
        }
      }
      return;
    }
    bank.stage2Started = true;
    bank.ensureMap();
    bank.ensureEnemyMap();
    for (const lv of Object.keys(TOWNHALL_TIER_URLS)) bank.ensureTownhall(Number(lv));
    for (const key of Object.keys(BUILDING_URLS)) if (key !== 'townhall') bank.ensureBuilding(key);
    for (const key of Object.keys(TURRET_PART_ASSETS || {})) bank.ensureTurret(key);
    for (const key of Object.keys(TROOP_URLS)) {
      bank.ensureTroop(key);
      bank.ensureUnitSheet(key);
    }
    for (const key of Object.keys(MONSTER_URLS)) {
      bank.ensureMonster(key);
      bank.ensureUnitSheet(key);
    }
    for (const key of Object.keys(UNIT_URLS || {})) {
      bank.ensureUnit(key);
      bank.ensureUnitSheet(key);
    }
    for (const key of Object.keys(OBSTACLE_URLS || {})) bank.ensureObstacle(key);
    const bench = Array.isArray(state?.heroBench) ? state.heroBench : [];
    for (const h of bench) {
      if (h?.heroId && HERO_URLS[h.heroId]) {
        bank.ensureHero(h.heroId);
        bank.ensureUnitSheet(h.heroId);
      }
    }
  };

  if (!deferAll) {
    bank.preloadStage1(null);
    bank.preloadStage2();
  }
  return bank;
}

// ==================== GameRenderer 主类 ====================

export class GameRenderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.assets = createAssetBank({ deferAll: Boolean(opts?.deferPreload) });

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = canvas.clientWidth || window.innerWidth || 1280;
    this.viewH = canvas.clientHeight || window.innerHeight || 720;

    this.camera = {
      x: 0,
      y: -52,
      zoom: 1,
      minZoom: 0.48,
      maxZoom: 3.8,
      targetX: 0,
      targetY: -52,
      targetZoom: 1,
    };
    this._hasUserZoom = false;
    this._isEnemyMap = false;

    this._lastFrameMs = performance.now();
    this._elapsedSec = 0;

    // 交互命中缓存
    this._collectBubbles = []; // { buildingId, type, sx, sy, r }
    this._buildingScreenRects = new Map();
    this._obstacleScreenRects = new Map();
    this._obstacleSprites = new Map();
    this._villageHeroHitboxes = []; // { uid, heroId, left, top, right, bottom }
    this._cameraCinematic = null;

    // 主城即时粒子特效、飘字 & 屏幕飞币粒子（收菜 / 攻城爆金币飞入资源条）
    this._villageFx = [];
    this._villageFloatTexts = [];
    this._flyTokens = [];
    this._seenLootBurstIds = new Set();
    this._shakeTime = 0;
    this._shakeAmp = 0;

    // R2: 单位渲染平滑状态（按唯一 u.id 隔离）& 落地/奔跑微尘 & 迷你建筑工人
    this._unitVis = new Map();
    this._unitParticles = [];
    this._villageHeroes = new Map();
    this._builders = new Map();

    // R3: 建筑弹跳/落位/完工动画、复用蓝图离屏画布、并行工程无人机 & 电焊火花
    this._villageBuildingAnim = new Map();
    this._blueprintCanvas = null;
    this._drones = new Map();
    this._droneSparks = [];

    // 柔和阳光漂浮微尘
    this._sunMotes = Array.from({ length: 16 }, (_, i) => ({
      x: ((i * 197) % 1400) - 700,
      y: ((i * 131) % 720) - 360,
      vx: 6.5 + (i % 4) * 2.8,
      vy: 3.8 + (i % 3) * 2.1,
      r: 1.6 + (i % 3) * 0.75,
      phase: i * 0.73,
    }));

    // 战斗建筑受击闪白与开火后坐力状态缓存 + 非大本营建筑等级阶梯外观缓存（1~2白钛蓝 / 3~4银紫加固 / 5白金鎏金）
    this._buildingFxState = new Map(); // id -> { lastHp, flash, recoil, lastShot }
    this._tieredSpriteCache = new Map();

    this.resize();
  }

  clearVillageVisuals() {
    this._drones.clear();
    this._droneSparks = [];
    this._builders.clear();
    this._villageBuildingAnim.clear();
    this._unitVis.clear();
    this._unitParticles = [];
    this._villageHeroes.clear();
    this._villageHeroHitboxes = [];
    this._villageFx = [];
    this._villageFloatTexts = [];
    this._flyTokens = [];
    this._seenLootBurstIds.clear();
    this._collectBubbles = [];
    this._buildingScreenRects.clear();
    this._obstacleScreenRects.clear();
    this._buildingFxState.clear();
    this._cameraCinematic = null;
  }

  triggerBuildingTap(id) {
    if (!id) return;
    this._villageBuildingAnim.set(id, { kind: 'tap', t: 0, dur: 0.28 });
  }

  triggerBuildingLand(id, gx, gy, size = 2) {
    if (id) {
      this._villageBuildingAnim.set(id, { kind: 'land', t: 0, dur: 0.36 });
    }
    if (Number.isFinite(gx) && Number.isFinite(gy)) {
      const sz = size || 2;
      const center = gridToWorld(gx + sz * 0.5, gy + sz * 0.5);
      const count = sz >= 3 ? 12 : 9;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (i % 2) * 0.18;
        const speed = 28 + (i % 3) * 14;
        this._unitParticles.push({
          kind: 'dustMote',
          wx: center.wx + Math.cos(ang) * sz * 14,
          wy: center.wy + Math.sin(ang) * sz * 7,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed * 0.45 - 10,
          r: 2.6 + (i % 3) * 0.7,
          color: i % 2 === 0 ? '#e2e8f0' : '#d9f99d',
          t: 0,
          dur: 0.38,
        });
      }
    }
  }

  triggerBuildingComplete(id, gx, gy, size = 2) {
    if (id) {
      this._villageBuildingAnim.set(id, { kind: 'complete', t: 0, dur: 0.62 });
    }
    if (Number.isFinite(gx) && Number.isFinite(gy)) {
      const sz = size || 2;
      this.spawnVillageEffect('buildDone', gx + sz * 0.5, gy + sz * 0.5, '');
    }
  }

  hitTestVillageHero(sx, sy) {
    for (let i = this._villageHeroHitboxes.length - 1; i >= 0; i--) {
      const hb = this._villageHeroHitboxes[i];
      if (sx >= hb.left && sx <= hb.right && sy >= hb.top && sy <= hb.bottom) {
        return hb.uid;
      }
    }
    return null;
  }

  triggerVillageHeroTap(uid) {
    const vh = this._villageHeroes.get(uid);
    if (!vh) return null;

    // 立即转向正面方向并跃起抛物线（不压扁纸片）
    const vxScreen = Math.cos(vh.facing || 0) - Math.sin(vh.facing || 0);
    vh.facing = vxScreen >= 0 ? Math.PI * 0.72 : Math.PI * 0.22;
    vh.jumpTimer = 0.48;
    vh.jumpDur = 0.48;

    const linesMap = HERO_INTERACT_LINES || DEFAULT_HERO_INTERACT_LINES;
    const pool = linesMap[vh.heroId] || DEFAULT_HERO_INTERACT_LINES[vh.heroId] || ['巡逻顺利，随时听候调遣！'];
    let line = pool[0];
    if (pool.length > 1) {
      const nextIdx = (vh.lastLineIdx + 1) % pool.length;
      vh.lastLineIdx = nextIdx;
      line = pool[nextIdx];
    }
    vh.bubbleText = line;
    vh.bubbleTimer = 2.4;
    vh.bubbleDur = 2.4;
    return { uid, heroId: vh.heroId, line };
  }

  hitTestBattleBuilding(sx, sy, buildings) {
    if (!Array.isArray(buildings) || buildings.length === 0) return null;
    const alive = buildings.filter((b) => b && !b.destroyed);
    if (alive.length === 0) return null;

    // 优先检查前景到背景的高耸建筑命中盒（防御塔在前景时不被身后墙格抢占）
    const ordered = [...alive].sort((a, b) => {
      const sa = a.size || BUILDINGS[a.type]?.size || 2;
      const sb = b.size || BUILDINGS[b.type]?.size || 2;
      return b.x + b.y + sb - (a.x + a.y + sa);
    });
    const { gx, gy } = this.screenToGrid(sx, sy);

    for (const b of ordered) {
      const sz = b.size || BUILDINGS[b.type]?.size || 2;
      if (gx >= b.x - 0.12 && gx <= b.x + sz + 0.12 && gy >= b.y - 0.12 && gy <= b.y + sz + 0.12) {
        return b;
      }
      const rect = this._buildingScreenRects.get(b.id);
      if (rect && sx >= rect.left && sx <= rect.right && sy >= rect.top && sy <= rect.bottom) {
        return b;
      }
    }
    return null;
  }

  // ==================== 1. 视口与镜头 API ====================

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = this.canvas.clientWidth || window.innerWidth || 1280;
    this.viewH = this.canvas.clientHeight || window.innerHeight || 720;
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);

    const safeH = MAP_CFG.worldHeight * 0.5 + MAP_CFG.safeBottomY; // 952px 完整包含沙滩海面且隔离底边
    const coverZoom = Math.max(this.viewW / 1840, this.viewH / safeH);
    this.camera.minZoom = Math.max(this.viewW / 1920, this.viewH / safeH);

    if (!this._hasUserZoom) {
      this.camera.zoom = clamp(coverZoom, this.camera.minZoom, this.camera.maxZoom);
      this.camera.targetZoom = this.camera.zoom;
      this.camera.x = 0;
      this.camera.y = -48;
      this.camera.targetX = 0;
      this.camera.targetY = -48;
    } else {
      this.camera.zoom = clamp(this.camera.zoom, this.camera.minZoom, this.camera.maxZoom);
      this.camera.targetZoom = clamp(this.camera.targetZoom, this.camera.minZoom, this.camera.maxZoom);
    }
    this._clampCamera(false);
  }

  _clampCamera(alsoTarget = true) {
    const clampOne = (x, y, zoom) => {
      const z = clamp(zoom, this.camera.minZoom, this.camera.maxZoom);
      const halfViewW = (this.viewW * 0.5) / z;
      const halfViewH = (this.viewH * 0.5) / z;
      const maxPanX = Math.max(0, MAP_CFG.worldWidth * 0.5 - halfViewW);
      const minPanY = -MAP_CFG.worldHeight * 0.5 + halfViewH;
      const maxPanY = Math.max(minPanY, MAP_CFG.safeBottomY - halfViewH);
      return {
        x: clamp(x, -maxPanX, maxPanX),
        y: clamp(y, minPanY, maxPanY),
        zoom: z,
      };
    };

    const cur = clampOne(this.camera.x, this.camera.y, this.camera.zoom);
    this.camera.x = cur.x;
    this.camera.y = cur.y;
    this.camera.zoom = cur.zoom;

    if (alsoTarget) {
      const tgt = clampOne(this.camera.targetX, this.camera.targetY, this.camera.targetZoom);
      this.camera.targetX = tgt.x;
      this.camera.targetY = tgt.y;
      this.camera.targetZoom = tgt.zoom;
    }
  }

  worldToScreen(wx, wy) {
    return {
      sx: (wx - this.camera.x) * this.camera.zoom + this.viewW * 0.5,
      sy: (wy - this.camera.y) * this.camera.zoom + this.viewH * 0.5,
    };
  }

  screenToWorld(sx, sy) {
    return {
      wx: (sx - this.viewW * 0.5) / this.camera.zoom + this.camera.x,
      wy: (sy - this.viewH * 0.5) / this.camera.zoom + this.camera.y,
    };
  }

  gridToScreen(gx, gy) {
    const { wx, wy } = gridToWorld(gx, gy);
    return this.worldToScreen(wx, wy);
  }

  screenToGrid(sx, sy) {
    const { wx, wy } = this.screenToWorld(sx, sy);
    return worldToGrid(wx, wy);
  }

  preloadStage1(state = null) {
    this.assets?.preloadStage1?.(state);
  }

  preloadStage2(state = null) {
    this.assets?.preloadStage2?.(state);
  }

  ensureHeroAssets(heroId, opts = {}) {
    this.assets?.ensureHeroAssets?.(heroId, opts);
  }

  getAssetLoadProgress(state = null) {
    if (state && (!this.assets?.stage1Keys || this.assets.stage1Keys.length === 0)) {
      this.assets?.preloadStage1?.(state);
    }
    const keys = this.assets?.stage1Keys?.length ? this.assets.stage1Keys : [];
    const total = Math.max(1, keys.length || this.assets?.totalCount || 1);
    let settled = 0;
    for (const k of keys) {
      if (this.assets._settled.has(k)) settled++;
    }
    const loaded = keys.length > 0 ? settled : Math.min(total, this.assets?.loadedCount || 0);
    const coreReady =
      keys.length > 0
        ? settled >= keys.length
        : Boolean(
            this.assets?.map?.ok &&
              this.assets?.townhalls?.[1]?.ok &&
              this.assets?.buildings?.builderhut?.ok &&
              this.assets?.unitSheets?.builder?.ok &&
              this.assets?.obstacles?.bush?.ok &&
              this.assets?.obstacles?.rock?.ok &&
              this.assets?.obstacles?.ruin?.ok
          );
    return { loaded, total, ratio: loaded / total, coreReady };
  }

  playIntroCameraDrop(gx = GRID_SIZE * 0.5, gy = GRID_SIZE * 0.5, durSec = 1.45) {
    const { wx, wy } = gridToWorld(gx, gy);
    const safeH = MAP_CFG.worldHeight * 0.5 + MAP_CFG.safeBottomY;
    const defaultZoom = clamp(Math.max(this.viewW / 1820, this.viewH / safeH), this.camera.minZoom, this.camera.maxZoom);
    const startZoom = this.camera.minZoom;
    const endZoom = clamp(defaultZoom * 1.04, this.camera.minZoom, this.camera.maxZoom);
    const endY = wy - 16;
    const startY = endY - 78;

    this._hasUserZoom = false;
    this.camera.x = wx;
    this.camera.y = startY;
    this.camera.zoom = startZoom;
    this.camera.targetX = wx;
    this.camera.targetY = endY;
    this.camera.targetZoom = endZoom;
    this._clampCamera(true);

    this._cameraCinematic = {
      t: 0,
      dur: Math.max(0.45, durSec),
      fromX: this.camera.x,
      fromY: this.camera.y,
      fromZoom: this.camera.zoom,
      toX: this.camera.targetX,
      toY: this.camera.targetY,
      toZoom: this.camera.targetZoom,
    };
  }

  centerOnGrid(gx, gy, zoom = undefined, instant = false, opts = null) {
    this._cameraCinematic = null;
    const { wx, wy } = gridToWorld(gx, gy);
    const safeH = MAP_CFG.worldHeight * 0.5 + MAP_CFG.safeBottomY;
    const defaultZoom = clamp(Math.max(this.viewW / 1780, this.viewH / safeH), this.camera.minZoom, this.camera.maxZoom);
    const targetZ = typeof zoom === 'number' ? clamp(zoom, this.camera.minZoom, this.camera.maxZoom) : defaultZoom;
    if (typeof zoom !== 'number') this._hasUserZoom = false;

    // 攻城战时适当下移相机观察点（让敌方城堡整体上移），确保敌方南侧禁放红线下方留出宽敞可点击放兵草坪带！
    const isBattleView = Boolean(opts?.battleView || this._isEnemyMap);
    const battleYShift = this.viewH <= 460 ? 56 : 24;
    const targetY = isBattleView ? wy + battleYShift : wy - 14;
    this.camera.targetX = wx;
    this.camera.targetY = targetY;
    this.camera.targetZoom = targetZ;
    if (instant) {
      this.camera.x = wx;
      this.camera.y = targetY;
      this.camera.zoom = targetZ;
    }
    this._clampCamera(true);
  }

  pan(dxScreen, dyScreen) {
    this._cameraCinematic = null;
    const wxDelta = dxScreen / this.camera.zoom;
    const wyDelta = dyScreen / this.camera.zoom;
    this.camera.x -= wxDelta;
    this.camera.y -= wyDelta;
    this.camera.targetX = this.camera.x;
    this.camera.targetY = this.camera.y;
    this._clampCamera(true);
  }

  zoomAt(factor, screenX = this.viewW * 0.5, screenY = this.viewH * 0.5) {
    this._cameraCinematic = null;
    this._hasUserZoom = true;
    const before = this.screenToWorld(screenX, screenY);
    const nextZoom = clamp(this.camera.zoom * factor, this.camera.minZoom, this.camera.maxZoom);
    this.camera.zoom = nextZoom;
    this.camera.targetZoom = nextZoom;
    const after = this.screenToWorld(screenX, screenY);
    this.camera.x += before.wx - after.wx;
    this.camera.y += before.wy - after.wy;
    this.camera.targetX = this.camera.x;
    this.camera.targetY = this.camera.y;
    this._clampCamera(true);
  }

  // ==================== 2. 命中检测与教程定位 API ====================

  hitTestCollectBubble(sx, sy, state) {
    if (!state || !Array.isArray(state.buildings)) return null;
    for (let i = this._collectBubbles.length - 1; i >= 0; i--) {
      const bub = this._collectBubbles[i];
      const d = Math.hypot(sx - bub.sx, sy - bub.sy);
      if (d <= bub.r + 8) {
        return state.buildings.find((b) => b.id === bub.buildingId) || null;
      }
    }
    return null;
  }

  hitTestBuilding(sx, sy, buildings) {
    if (!Array.isArray(buildings) || buildings.length === 0) return null;
    // 优先检查点击点所在网格精确匹配的建筑
    const { gx, gy } = this.screenToGrid(sx, sy);
    for (const b of buildings) {
      const sz = BUILDINGS[b.type]?.size || 2;
      if (gx >= b.x - 0.15 && gx <= b.x + sz + 0.15 && gy >= b.y - 0.15 && gy <= b.y + sz + 0.15) {
        return b;
      }
    }
    // 其次检查点击到了建筑较高的顶部立绘区域（从前景到背景遍历）
    const ordered = [...buildings].sort((a, b) => {
      const sa = BUILDINGS[a.type]?.size || 2;
      const sb = BUILDINGS[b.type]?.size || 2;
      return b.x + b.y + sb - (a.x + a.y + sa);
    });
    for (const b of ordered) {
      const rect = this._buildingScreenRects.get(b.id);
      if (!rect) continue;
      if (sx >= rect.left && sx <= rect.right && sy >= rect.top && sy <= rect.bottom) {
        return b;
      }
    }
    return null;
  }

  hitTestObstacle(sx, sy, obstacles) {
    if (!Array.isArray(obstacles) || obstacles.length === 0) return null;
    const { gx, gy } = this.screenToGrid(sx, sy);
    for (const o of obstacles) {
      const sz = o.size || OBSTACLES?.[o.kind]?.size || 1;
      if (gx >= o.x - 0.15 && gx <= o.x + sz + 0.15 && gy >= o.y - 0.15 && gy <= o.y + sz + 0.15) {
        return o;
      }
      const rect = this._obstacleScreenRects.get(o.id);
      if (rect && sx >= rect.left && sx <= rect.right && sy >= rect.top && sy <= rect.bottom) {
        return o;
      }
    }
    return null;
  }

  getCollectBubbleScreenRect(type) {
    const bub = this._collectBubbles.find((x) => x.type === type);
    if (!bub) return null;
    const r = bub.r + 4;
    return {
      left: bub.sx - r,
      top: bub.sy - r,
      right: bub.sx + r,
      bottom: bub.sy + r,
      width: r * 2,
      height: r * 2,
    };
  }

  getBuildingScreenRect(building) {
    if (!building) return null;
    const cached = this._buildingScreenRects.get(building.id);
    if (cached) return cached;
    const sz = BUILDINGS[building.type]?.size || 2;
    const p = this.gridToScreen(building.x + sz * 0.5, building.y + sz * 0.5);
    const w = 90 * this.camera.zoom;
    const h = 90 * this.camera.zoom;
    return { left: p.sx - w * 0.5, top: p.sy - h * 0.75, right: p.sx + w * 0.5, bottom: p.sy + h * 0.25, width: w, height: h };
  }

  spawnFlyTokens(fromGx, fromGy, kind = 'gold', targetSx = null, targetSy = null, count = 6) {
    const startSc = this.gridToScreen(fromGx, fromGy);
    const tx = typeof targetSx === 'number' ? targetSx : this.viewW - 140;
    const ty = typeof targetSy === 'number' ? targetSy : 30;
    // v17.2 同屏飘飞金币/圣水上限严格控在 10 颗，电脑与手机一样清透绝不糊战场！
    const maxTokens = 10;
    const n = Math.max(1, Math.min(4, Math.floor(count || 4)));
    if (this._flyTokens.length + n > maxTokens) {
      const overflow = this._flyTokens.length + n - maxTokens;
      this._flyTokens.splice(0, Math.min(this._flyTokens.length, overflow));
    }
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.5;
      const spread = 14 + Math.random() * 18;
      this._flyTokens.push({
        kind,
        sx0: startSc.sx,
        sy0: startSc.sy - 24,
        mx: startSc.sx + Math.cos(ang) * spread,
        my: startSc.sy - 40 + Math.sin(ang) * spread * 0.65,
        tx,
        ty,
        delay: i * 0.04,
        t: 0,
        dur: 0.56 + Math.random() * 0.12,
      });
    }
  }

  _updateAndDrawFlyTokens(ctx, dt) {
    if (!this._flyTokens.length) return;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    for (let i = this._flyTokens.length - 1; i >= 0; i--) {
      const tk = this._flyTokens[i];
      if (tk.delay > 0) {
        tk.delay -= dt;
        continue;
      }
      tk.t += dt;
      const p = clamp(tk.t / Math.max(0.1, tk.dur), 0, 1);
      // 贝塞尔平滑先弹起再加速飞入资源条
      const e = p < 0.25 ? p / 0.25 : 1;
      const flyP = p < 0.2 ? 0 : Math.pow((p - 0.2) / 0.8, 1.65);
      const x = (1 - flyP) * (tk.sx0 + (tk.mx - tk.sx0) * e) + flyP * tk.tx;
      const y = (1 - flyP) * (tk.sy0 + (tk.my - tk.sy0) * e) + flyP * tk.ty - Math.sin(flyP * Math.PI) * 34;
      const scale = p > 0.85 ? 1 - ((p - 0.85) / 0.15) * 0.4 : 0.75 + 0.35 * Math.sin(Math.min(1, p * 3) * Math.PI * 0.5);
      const r = (this.viewH < 460 ? 3.8 : 4.6) * scale;

      ctx.save();
      ctx.translate(x, y);
      if (tk.kind === 'elixir') {
        const eg = ctx.createRadialGradient(-r * 0.28, -r * 0.15, r * 0.1, 0, r * 0.12, r * 1.15);
        eg.addColorStop(0, '#fae8ff');
        eg.addColorStop(0.38, '#d946ef');
        eg.addColorStop(0.82, '#9333ea');
        eg.addColorStop(1, '#581c87');
        ctx.fillStyle = eg;
        ctx.strokeStyle = 'rgba(250, 232, 255, 0.9)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.22);
        ctx.bezierCurveTo(r * 0.95, -r * 0.15, r * 0.98, r * 0.88, 0, r * 1.02);
        ctx.bezierCurveTo(-r * 0.98, r * 0.88, -r * 0.95, -r * 0.15, 0, -r * 1.22);
        ctx.fill();
        ctx.stroke();
        // 水滴高光月牙反射
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.28, r * 0.12, r * 0.20, r * 0.38, -0.32, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(-r * 0.25, -r * 0.25, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (p >= 1) {
        this._flyTokens.splice(i, 1);
      }
    }
    ctx.restore();
  }

  spawnVillageEffect(kind, gx, gy, text = '') {
    const { wx, wy } = gridToWorld(gx, gy);
    if (kind === 'collectGold' || kind === 'collectElixir') {
      const col = kind === 'collectGold' ? '#fbbf24' : '#c084fc';
      this._villageFx.push({ kind: 'ring', wx, wy, t: 0, dur: 0.52, maxR: 58, color: col });
      this._villageFx.push({ kind: 'sparks', wx, wy: wy - 20, t: 0, dur: 0.56, color: col, count: 10 });
      if (text) {
        this._villageFloatTexts.push({ wx, wy: wy - 52, text, color: col, t: 0, dur: 1.05 });
      }
    } else if (kind === 'buildDone' || kind === 'upgrade') {
      // 彻底移除生硬青绿方块光柱，改用精致金色光环与璀璨星火庆祝完工
      this._villageFx.push({ kind: 'ring', wx, wy, t: 0, dur: 0.72, maxR: 128, color: '#fbbf24' });
      this._villageFx.push({ kind: 'ring', wx, wy, t: 0, dur: 0.56, maxR: 84, color: '#fef08a' });
      this._villageFx.push({ kind: 'sparks', wx, wy: wy - 22, t: 0, dur: 0.74, color: '#fde047', count: 18 });
      this._shakeTime = Math.max(this._shakeTime, 0.14);
      this._shakeAmp = Math.max(this._shakeAmp, 3.2);
      if (text) {
        this._villageFloatTexts.push({ wx, wy: wy - 68, text, color: '#fef08a', t: 0, dur: 1.05 });
      }
    } else if (kind === 'clearObstacle') {
      this._villageFx.push({ kind: 'ring', wx, wy, t: 0, dur: 0.60, maxR: 68, color: '#34d399' });
      this._villageFx.push({ kind: 'sparks', wx, wy: wy - 14, t: 0, dur: 0.68, color: '#6ee7b7', count: 14 });
      this._villageFx.push({ kind: 'sparks', wx, wy: wy - 18, t: 0, dur: 0.56, color: '#fde047', count: 10 });
      if (text) {
        this._villageFloatTexts.push({ wx, wy: wy - 54, text, color: '#4ade80', t: 0, dur: 1.25 });
      }
    }
  }

  // ==================== 3. 帧时钟与相机平滑 ====================

  _stepFrameClock() {
    const now = performance.now();
    const dt = clamp((now - this._lastFrameMs) / 1000, 0.001, 0.06);
    this._lastFrameMs = now;
    this._elapsedSec += dt;

    // 相机平滑追踪（优先执行开场高空推近运镜，否则常规弹性跟随）
    if (this._cameraCinematic) {
      const c = this._cameraCinematic;
      c.t += dt;
      const u = clamp(c.t / c.dur, 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);
      this.camera.x = c.fromX + (c.toX - c.fromX) * ease;
      this.camera.y = c.fromY + (c.toY - c.fromY) * ease;
      this.camera.zoom = c.fromZoom + (c.toZoom - c.fromZoom) * ease;
      this.camera.targetX = c.toX;
      this.camera.targetY = c.toY;
      this.camera.targetZoom = c.toZoom;
      if (u >= 1) this._cameraCinematic = null;
    } else {
      const lerp = 1 - Math.exp(-10 * dt);
      this.camera.x += (this.camera.targetX - this.camera.x) * lerp;
      this.camera.y += (this.camera.targetY - this.camera.y) * lerp;
      this.camera.zoom += (this.camera.targetZoom - this.camera.zoom) * lerp;
    }
    this._clampCamera(false);

    if (this._ultSpotlightTimer > 0) this._ultSpotlightTimer = Math.max(0, this._ultSpotlightTimer - dt);
    if (this._shakeTime > 0) this._shakeTime = Math.max(0, this._shakeTime - dt);

    for (const m of this._sunMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x > 760) m.x = -760;
      if (m.y > 400) m.y = -400;
    }

    for (let i = this._villageFx.length - 1; i >= 0; i--) {
      this._villageFx[i].t += dt;
      if (this._villageFx[i].t >= this._villageFx[i].dur) this._villageFx.splice(i, 1);
    }
    for (let i = this._villageFloatTexts.length - 1; i >= 0; i--) {
      this._villageFloatTexts[i].t += dt;
      if (this._villageFloatTexts[i].t >= this._villageFloatTexts[i].dur) this._villageFloatTexts.splice(i, 1);
    }

    for (const [id, anim] of this._villageBuildingAnim.entries()) {
      anim.t += dt;
      if (anim.t >= anim.dur) this._villageBuildingAnim.delete(id);
    }

    for (let i = this._unitParticles.length - 1; i >= 0; i--) {
      const pt = this._unitParticles[i];
      pt.t += dt;
      if (pt.t >= pt.dur) {
        this._unitParticles.splice(i, 1);
        continue;
      }
      if (pt.kind === 'dustMote') {
        pt.wx += (pt.vx || 0) * dt;
        pt.wy += (pt.vy || 0) * dt;
        pt.vx *= Math.exp(-3 * dt);
      }
    }

    for (let i = this._droneSparks.length - 1; i >= 0; i--) {
      const sp = this._droneSparks[i];
      sp.t += dt;
      if (sp.t >= sp.dur) {
        this._droneSparks.splice(i, 1);
        continue;
      }
      sp.vy += 260 * dt;
      sp.wx += sp.vx * dt;
      sp.wy += sp.vy * dt;
    }

    if (this._unitVis.size > 240) {
      for (const [k, v] of this._unitVis.entries()) {
        if (this._elapsedSec - (v.lastSeen || 0) > 12) {
          this._unitVis.delete(k);
        }
      }
    }

    return dt;
  }

  _beginWorldPass(ctx, isEnemyMap = false) {
    this._isEnemyMap = Boolean(isEnemyMap);
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 与底图四周森林一致的深底色，避免极端屏幕比例露黑边
    ctx.fillStyle = isEnemyMap ? '#3a2c15' : '#1f5a2c';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    let sx = 0;
    let sy = 0;
    if (this._shakeTime > 0) {
      const k = this._shakeAmp * clamp(this._shakeTime / 0.25, 0, 1);
      sx = Math.sin(this._elapsedSec * 70) * k;
      sy = Math.cos(this._elapsedSec * 62) * k * 0.7;
    }

    ctx.translate(this.viewW * 0.5 + sx, this.viewH * 0.5 + sy);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);
  }

  _drawBaseMap(ctx, isEnemyBattle = false) {
    if (isEnemyBattle) this.assets?.ensureEnemyMap?.();
    else this.assets?.ensureMap?.();
    const res = isEnemyBattle && this.assets.enemyMap?.ok ? this.assets.enemyMap : this.assets.map;
    if (res?.ok && res.img) {
      ctx.drawImage(
        res.img,
        -MAP_CFG.worldWidth * 0.5,
        -MAP_CFG.worldHeight * 0.5,
        MAP_CFG.worldWidth,
        MAP_CFG.worldHeight
      );
    } else {
      const grad = ctx.createRadialGradient(0, 0, 60, 0, 0, 960);
      if (isEnemyBattle) {
        grad.addColorStop(0, '#c8aa4a');
        grad.addColorStop(0.65, '#96772b');
        grad.addColorStop(1, '#4a3514');
      } else {
        grad.addColorStop(0, '#78b845');
        grad.addColorStop(0.65, '#4b8f2d');
        grad.addColorStop(1, '#1f5a2c');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(-960, -540, 1920, 1080);
    }
  }

  _drawDiamondGrid(ctx, alpha = 0.34) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = 1.15;
    for (let i = 0; i <= GRID_SIZE; i++) {
      const a = gridToWorld(i, 0);
      const b = gridToWorld(i, GRID_SIZE);
      ctx.beginPath();
      ctx.moveTo(a.wx, a.wy);
      ctx.lineTo(b.wx, b.wy);
      ctx.stroke();

      const c = gridToWorld(0, i);
      const d = gridToWorld(GRID_SIZE, i);
      ctx.beginPath();
      ctx.moveTo(c.wx, c.wy);
      ctx.lineTo(d.wx, d.wy);
      ctx.stroke();
    }
    const t = gridToWorld(0, 0);
    const r = gridToWorld(GRID_SIZE, 0);
    const bt = gridToWorld(GRID_SIZE, GRID_SIZE);
    const l = gridToWorld(0, GRID_SIZE);
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.78)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(t.wx, t.wy);
    ctx.lineTo(r.wx, r.wy);
    ctx.lineTo(bt.wx, bt.wy);
    ctx.lineTo(l.wx, l.wy);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  _drawTileDiamond(ctx, gx, gy, size, fillStyle, strokeStyle = null, lineWidth = 1.8) {
    const p0 = gridToWorld(gx, gy);
    const p1 = gridToWorld(gx + size, gy);
    const p2 = gridToWorld(gx + size, gy + size);
    const p3 = gridToWorld(gx, gy + size);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0.wx, p0.wy);
    ctx.lineTo(p1.wx, p1.wy);
    ctx.lineTo(p2.wx, p2.wy);
    ctx.lineTo(p3.wx, p3.wy);
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 统一全图贴地斜拉阴影：严格对齐底图松树投影方向（左上受光 -> 右下方偏右 ~21°），深橄榄森绿色融进草坪
  _drawGroundShadow(ctx, wx, wy, rx, ry, alpha = 0.42) {
    ctx.save();
    const rgb = this._isEnemyMap ? '74, 56, 18' : '48, 72, 22';
    const cx = wx + rx * 0.34;
    const cy = wy + ry * 0.24;
    const castGrad = ctx.createRadialGradient(cx, cy, rx * 0.14, cx, cy, rx * 1.12);
    castGrad.addColorStop(0, `rgba(${rgb}, ${(alpha * 0.84).toFixed(3)})`);
    castGrad.addColorStop(0.62, `rgba(${rgb}, ${(alpha * 0.44).toFixed(3)})`);
    castGrad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = castGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.12, ry * 0.92, 0.36, 0, Math.PI * 2);
    ctx.fill();

    // 紧贴底座的接触暗影，让建筑稳稳扎根草坪
    const contactGrad = ctx.createRadialGradient(wx, wy, rx * 0.08, wx, wy, rx * 0.78);
    contactGrad.addColorStop(0, `rgba(${rgb}, ${(alpha * 0.96).toFixed(3)})`);
    contactGrad.addColorStop(0.70, `rgba(${rgb}, ${(alpha * 0.38).toFixed(3)})`);
    contactGrad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = contactGrad;
    ctx.beginPath();
    ctx.ellipse(wx + rx * 0.06, wy + 1, rx * 0.78, ry * 0.68, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 人物/障碍物专属贴地斜拉投影：与松树同向（向右下方偏右 ~21°）+ 扎实脚底接触暗影彻底不发飘
  _drawUnitDirectionalShadow(ctx, wx, wy, rx, ry, alpha = 0.54) {
    ctx.save();
    const rgb = this._isEnemyMap ? '70, 50, 14' : '38, 62, 16';
    const sx = wx + rx * 0.82;
    const sy = wy + ry * 0.46;
    const castGrad = ctx.createRadialGradient(sx, sy, rx * 0.10, sx, sy, rx * 1.56);
    castGrad.addColorStop(0, `rgba(${rgb}, ${(alpha * 0.90).toFixed(3)})`);
    castGrad.addColorStop(0.62, `rgba(${rgb}, ${(alpha * 0.48).toFixed(3)})`);
    castGrad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = castGrad;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx * 1.56, ry * 0.82, 0.36, 0, Math.PI * 2);
    ctx.fill();

    const contactGrad = ctx.createRadialGradient(wx, wy + 1, rx * 0.05, wx, wy + 1, rx * 0.90);
    contactGrad.addColorStop(0, `rgba(${rgb}, ${(Math.min(0.86, alpha * 1.15)).toFixed(3)})`);
    contactGrad.addColorStop(0.68, `rgba(${rgb}, ${(alpha * 0.52).toFixed(3)})`);
    contactGrad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = contactGrad;
    ctx.beginPath();
    ctx.ellipse(wx + rx * 0.10, wy + 1.5, rx * 0.90, ry * 0.60, 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _getBuildingAssetAndMeta(type, level = 1) {
    const lv = clamp(Math.floor(Number(level) || 1), 1, 5);
    if (type === 'townhall') {
      this.assets?.ensureTownhall?.(lv);
      return {
        res: this.assets.townhalls[lv] || this.assets.townhalls[1],
        meta: BUILDING_VISUAL_META[`townhall_${lv}`] || BUILDING_VISUAL_META.townhall_1,
      };
    }
    this.assets?.ensureBuilding?.(type);
    if (TURRET_PART_ASSETS?.[type]) {
      this.assets?.ensureTurret?.(type);
      const tTier = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
      if (tTier > 1) this.assets?.ensureTieredTurret?.(type, tTier);
    }
    // v17 真 3D 跨代贴图：城墙 Lv3-4->t2 / Lv5->t3，金矿与圣水收集器 Lv4-5->t2
    if (type === 'wall' && lv >= 3) {
      const wt = lv >= 5 ? 3 : 2;
      this.assets?.ensureTieredBuilding?.('wall', wt);
      const tres = this.assets.tieredBuildings?.wall?.[wt];
      if (tres?.ok) {
        return {
          res: tres,
          meta: { ...(BUILDING_VISUAL_META.wall || { drawW: 41, anchorY: 0.75 }), drawW: wt === 3 ? 44 : 43, anchorY: wt === 3 ? 0.78 : 0.77 },
        };
      }
    }
    if ((type === 'goldmine' || type === 'collector') && lv >= 4) {
      this.assets?.ensureTieredBuilding?.(type, 2);
      const tres = this.assets.tieredBuildings?.[type]?.[2];
      if (tres?.ok) {
        return { res: tres, meta: BUILDING_VISUAL_META[type] || { drawW: 66, anchorY: 0.78 } };
      }
    }
    return {
      res: this.assets.buildings[type] || null,
      meta: BUILDING_VISUAL_META[type] || { drawW: 112, anchorY: 0.79 },
    };
  }

  _getTurretPartForLevel(type, level = 1) {
    const lv = clamp(Math.floor(Number(level) || 1), 1, 5);
    const tier = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
    if (tier > 1) {
      this.assets?.ensureTieredTurret?.(type, tier);
      const tp = this.assets.tieredTurretParts?.[type]?.[tier];
      if (tp?.base?.ok && tp?.dirs?.ok) return tp;
    }
    return this.assets.turretParts?.[type] || null;
  }

  // v17 开战后首次放兵 0.7s 平滑微推近聚焦主战场（玩家手动缩放/拖动立刻让位）
  nudgeBattleFocus(gx = GRID_SIZE * 0.5, gy = GRID_SIZE * 0.5, factor = 1.18, durSec = 0.7) {
    if (this._hasUserZoom) return;
    const { wx, wy } = gridToWorld(gx, gy);
    const targetZoom = clamp(this.camera.zoom * factor, this.camera.minZoom, this.camera.maxZoom);
    this._cameraCinematic = {
      t: 0,
      dur: Math.max(0.3, durSec),
      fromX: this.camera.x,
      fromY: this.camera.y,
      fromZoom: this.camera.zoom,
      toX: wx,
      toY: wy + 12,
      toZoom: targetZoom,
    };
  }

  triggerImpactVfx(amp = 4.2, dur = 0.22, spotlight = false) {
    this._shakeTime = Math.max(this._shakeTime, dur);
    this._shakeAmp = Math.max(this._shakeAmp, amp);
    if (spotlight) this._ultSpotlightTimer = Math.max(this._ultSpotlightTimer || 0, 0.20);
  }

  // 绘制 2.5D 立体实心连接城墙段：相邻横竖城墙真正首尾咬合成连续一体防线！
  _drawWallLinks(ctx, buildings) {
    const walls = buildings.filter((b) => b.type === 'wall' && !b.destroyed);
    if (walls.length < 2) return;
    const map = new Map();
    for (const w of walls) map.set(`${w.x},${w.y}`, w);
    const shRgb = this._isEnemyMap ? '74, 56, 18' : '48, 72, 22';

    // 按纵深排序相邻墙段，保证透视遮挡关系自然严丝合缝
    const segments = [];
    for (const w of walls) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const nb = map.get(`${w.x + dx},${w.y + dy}`);
        if (!nb) continue;
        segments.push({ w, nb, depth: (w.x + nb.x + w.y + nb.y) * 0.5 });
      }
    }
    segments.sort((a, b) => a.depth - b.depth);

    ctx.save();
    for (const seg of segments) {
      const { w, nb } = seg;
      const p1 = gridToWorld(w.x + 0.5, w.y + 0.5);
      const p2 = gridToWorld(nb.x + 0.5, nb.y + 0.5);
      const pScale = getPerspectiveScale((w.x + nb.x + 1) * 0.5, (w.y + nb.y + 1) * 0.5);
      const minLv = Math.min(w.level || 1, nb.level || 1);
      const wallH = (18.2 + minLv * 1.15) * pScale;
      const halfT = 6.2 * pScale;

      // 垂直于连线的法向量（用于拉出厚实城墙顶面宽度，拉近特写无缝咬合成连续防线）
      const vx = p2.wx - p1.wx;
      const vy = p2.wy - p1.wy;
      const len = Math.hypot(vx, vy) || 1;
      const ux = vx / len;
      const uy = vy / len;
      const nx = -uy * halfT;
      const ny = ux * halfT * 0.56;
      // 沿两端微延 3.5px 让连接墙体紧紧咬进相邻墙柱，杜绝拉近露缝
      const ext = 3.5 * pScale;
      const ax1 = p1.wx - ux * ext;
      const ay1 = p1.wy - uy * ext;
      const ax2 = p2.wx + ux * ext;
      const ay2 = p2.wy + uy * ext;

      // 1. 墙段右下斜拉草地投影
      ctx.fillStyle = `rgba(${shRgb}, 0.36)`;
      ctx.beginPath();
      ctx.moveTo(ax1 + 2.5 * pScale, ay1 + 2.2 * pScale);
      ctx.lineTo(ax2 + 2.5 * pScale, ay2 + 2.2 * pScale);
      ctx.lineTo(ax2 + 8.5 * pScale, ay2 + 5.2 * pScale);
      ctx.lineTo(ax1 + 8.5 * pScale, ay1 + 5.2 * pScale);
      ctx.closePath();
      ctx.fill();

      // 2. 墙体厚实正面立面（v17：Lv5 白金香槟鎏金壁垒 + Lv3~4 紫晶装甲 + Lv1~2 白钛经典，彻底告别发黄米金色！）
      const bodyGrad = ctx.createLinearGradient(p1.wx, p1.wy - wallH, p1.wx, p1.wy + 4);
      if (minLv >= 5) {
        bodyGrad.addColorStop(0, '#f8fafc');
        bodyGrad.addColorStop(0.50, '#e2e8f0');
        bodyGrad.addColorStop(0.84, '#d4af37');
        bodyGrad.addColorStop(1, '#334155');
      } else if (minLv >= 3) {
        bodyGrad.addColorStop(0, '#f1f5f9');
        bodyGrad.addColorStop(0.55, '#64748b');
        bodyGrad.addColorStop(1, '#1e293b');
      } else {
        bodyGrad.addColorStop(0, '#f1f5f9');
        bodyGrad.addColorStop(0.58, '#94a3b8');
        bodyGrad.addColorStop(1, '#475569');
      }
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(ax1 - nx * 0.45, ay1 - wallH + 2);
      ctx.lineTo(ax2 - nx * 0.45, ay2 - wallH + 2);
      ctx.lineTo(ax2 + nx * 0.65, ay2 + 4.2 * pScale);
      ctx.lineTo(ax1 + nx * 0.65, ay1 + 4.2 * pScale);
      ctx.closePath();
      ctx.fill();

      // 底部深石护基棱线
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
      ctx.lineWidth = 1.4 * pScale;
      ctx.beginPath();
      ctx.moveTo(ax1 + nx * 0.55, ay1 + 3.6 * pScale);
      ctx.lineTo(ax2 + nx * 0.55, ay2 + 3.6 * pScale);
      ctx.stroke();

      // 3. 墙体厚实顶面斜冠
      ctx.fillStyle = minLv >= 5 ? '#f8fafc' : '#f8fafc';
      ctx.strokeStyle = minLv >= 5 ? '#ca8a04' : minLv >= 3 ? '#7e22ce' : '#475569';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ax1 - nx, ay1 - wallH - ny);
      ctx.lineTo(ax2 - nx, ay2 - wallH - ny);
      ctx.lineTo(ax2 + nx, ay2 - wallH + ny);
      ctx.lineTo(ax1 + nx, ay1 - wallH + ny);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 4. 镶嵌在墙体中上段的连续高亮能量光轨 + Lv5 护盾光幕！
      const beamCol = minLv >= 5 ? '#22d3ee' : minLv >= 3 ? '#c084fc' : '#0ea5e9';
      if (minLv >= 5) {
        const shieldAlpha = 0.14 + 0.08 * Math.sin(this._elapsedSec * 3.2 + (w.x + w.y) * 0.6);
        const sg = ctx.createLinearGradient(ax1, ay1 - wallH - 12 * pScale, ax1, ay1 - wallH + 4);
        sg.addColorStop(0, 'rgba(34, 211, 238, 0)');
        sg.addColorStop(0.5, `rgba(103, 232, 249, ${(shieldAlpha * 1.4).toFixed(3)})`);
        sg.addColorStop(1, `rgba(250, 204, 21, ${(shieldAlpha).toFixed(3)})`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(ax1, ay1 - wallH - 12 * pScale);
        ctx.lineTo(ax2, ay2 - wallH - 12 * pScale);
        ctx.lineTo(ax2, ay2 - wallH + 2);
        ctx.lineTo(ax1, ay1 - wallH + 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = beamCol;
      ctx.lineWidth = 3.2 * pScale;
      ctx.beginPath();
      ctx.moveTo(ax1, ay1 - wallH * 0.58);
      ctx.lineTo(ax2, ay2 - wallH * 0.58);
      ctx.stroke();

      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.2 * pScale;
      ctx.beginPath();
      ctx.moveTo(ax1, ay1 - wallH * 0.58);
      ctx.lineTo(ax2, ay2 - wallH * 0.58);
      ctx.stroke();

      ctx.strokeStyle = beamCol;
      ctx.lineWidth = 2.0 * pScale;
      ctx.beginPath();
      ctx.moveTo(ax1, ay1 - wallH);
      ctx.lineTo(ax2, ay2 - wallH);
      ctx.stroke();
    }
    ctx.restore();
  }

  _getBlueprintCanvas(w, h) {
    if (typeof document === 'undefined') return null;
    if (!this._blueprintCanvas) {
      this._blueprintCanvas = document.createElement('canvas');
      this._blueprintCanvas.width = 256;
      this._blueprintCanvas.height = 256;
    }
    const cw = Math.max(2, Math.ceil(w));
    const ch = Math.max(2, Math.ceil(h));
    if (this._blueprintCanvas.width < cw) {
      this._blueprintCanvas.width = Math.max(cw, 256);
    }
    if (this._blueprintCanvas.height < ch) {
      this._blueprintCanvas.height = Math.max(ch, 256);
    }
    return { canvas: this._blueprintCanvas, cw, ch };
  }

  _prepareTintedBlueprint(img, drawW, drawH, tintColor = '#38bdf8', withScanlines = false) {
    const bp = this._getBlueprintCanvas(drawW, drawH);
    if (!bp) return null;
    const bctx = bp.canvas.getContext('2d');
    if (!bctx) return null;
    bctx.save();
    bctx.globalCompositeOperation = 'source-over';
    bctx.clearRect(0, 0, bp.cw, bp.ch);
    bctx.drawImage(img, 0, 0, bp.cw, bp.ch);
    bctx.globalCompositeOperation = 'source-in';
    bctx.fillStyle = tintColor;
    bctx.fillRect(0, 0, bp.cw, bp.ch);
    if (withScanlines) {
      bctx.globalCompositeOperation = 'source-atop';
      bctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
      const ratioY = bp.ch / Math.max(1, drawH);
      const step = Math.max(2, 5 * ratioY);
      const scanOffset = ((this._elapsedSec * 22) % 5) * ratioY;
      for (let sy = scanOffset; sy < bp.ch; sy += step) {
        bctx.fillRect(0, sy, bp.cw, Math.max(1, ratioY));
      }
    }
    bctx.restore();
    return bp;
  }

  _drawCyberConstructionBase(ctx, b, sz) {
    const p0 = gridToWorld(b.x + 0.06, b.y + 0.06);
    const p1 = gridToWorld(b.x + sz - 0.06, b.y + 0.06);
    const p2 = gridToWorld(b.x + sz - 0.06, b.y + sz - 0.06);
    const p3 = gridToWorld(b.x + 0.06, b.y + sz - 0.06);
    const corners = [p0, p1, p2, p3];

    ctx.save();
    // 低调暖金地基轮廓与四角小地标（彻底去掉刺眼黄青虚线与大白立桩）
    ctx.fillStyle = 'rgba(217, 155, 56, 0.09)';
    ctx.strokeStyle = 'rgba(217, 155, 56, 0.34)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(p0.wx, p0.wy);
    ctx.lineTo(p1.wx, p1.wy);
    ctx.lineTo(p2.wx, p2.wy);
    ctx.lineTo(p3.wx, p3.wy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 四角精致暖金 L 型地标角标与小铜桩
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    const leg = 0.24;
    for (let i = 0; i < 4; i++) {
      const c = corners[i];
      const prev = corners[(i + 3) % 4];
      const next = corners[(i + 1) % 4];
      ctx.beginPath();
      ctx.moveTo(c.wx + (prev.wx - c.wx) * leg, c.wy + (prev.wy - c.wy) * leg);
      ctx.lineTo(c.wx, c.wy);
      ctx.lineTo(c.wx + (next.wx - c.wx) * leg, c.wy + (next.wy - c.wy) * leg);
      ctx.stroke();

      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.ellipse(c.wx, c.wy, 2.4, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(c.wx, c.wy - 1.6, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawUpgradeScaffold(ctx, b, sz, drawX, drawY, drawW, drawH, img) {
    const p0 = gridToWorld(b.x + 0.08, b.y + 0.08);
    const p1 = gridToWorld(b.x + sz - 0.08, b.y + 0.08);
    const p2 = gridToWorld(b.x + sz - 0.08, b.y + sz - 0.08);
    const p3 = gridToWorld(b.x + 0.08, b.y + sz - 0.08);
    const corners = [p0, p1, p2, p3];
    const h = Math.max(42, drawH * 0.78);
    const pulse = 0.58 + 0.42 * Math.sin(this._elapsedSec * 3.8);

    ctx.save();
    // 自下而上周期推进的升级扫描波纹（通过离屏画布严格限制在建筑像素内部，不染草地）
    if (img) {
      const wavePhase = (this._elapsedSec * 0.85) % 1;
      const bandY = drawY + drawH * (1 - wavePhase);
      const bandH = Math.max(14, drawH * 0.16);
      const bp = this._getBlueprintCanvas(drawW, drawH);
      if (bp) {
        const bctx = bp.canvas.getContext('2d');
        if (bctx) {
          bctx.save();
          bctx.globalCompositeOperation = 'source-over';
          bctx.clearRect(0, 0, bp.cw, bp.ch);
          bctx.drawImage(img, 0, 0, bp.cw, bp.ch);
          bctx.globalCompositeOperation = 'source-in';
          const localY = ((bandY - drawY) / Math.max(1, drawH)) * bp.ch;
          const localH = (bandH / Math.max(1, drawH)) * bp.ch;
          const grad = bctx.createLinearGradient(0, localY - localH * 0.5, 0, localY + localH * 0.5);
          grad.addColorStop(0, 'rgba(34, 211, 238, 0)');
          grad.addColorStop(0.5, 'rgba(250, 204, 21, 0.88)');
          grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
          bctx.fillStyle = grad;
          bctx.fillRect(0, 0, bp.cw, bp.ch);
          bctx.restore();

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.48;
          ctx.drawImage(bp.canvas, 0, 0, bp.cw, bp.ch, drawX, drawY, drawW, drawH);
          ctx.restore();
        }
      }
    }

    // 4 根竖直导能柱
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      const topY = c.wy - h;
      ctx.strokeStyle = i % 2 === 0 ? `rgba(34, 211, 238, ${(0.55 + 0.3 * pulse).toFixed(2)})` : `rgba(250, 204, 21, ${(0.52 + 0.3 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(c.wx, c.wy);
      ctx.lineTo(c.wx, topY);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(c.wx, topY, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 顶部横向激光锁扣
    ctx.strokeStyle = `rgba(103, 232, 249, ${(0.45 + 0.35 * pulse).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(p0.wx, p0.wy - h);
    ctx.lineTo(p1.wx, p1.wy - h);
    ctx.lineTo(p2.wx, p2.wy - h);
    ctx.lineTo(p3.wx, p3.wy - h);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // 绘制单个高清 3D 赛博建筑（主城与战斗通用）
  _drawBuildingSprite(ctx, b, opts = {}) {
    const cfg = BUILDINGS[b.type];
    const sz = b.size || cfg?.size || 2;
    const cxGrid = b.x + sz * 0.5;
    const cyGrid = b.y + sz * 0.5;
    const center = gridToWorld(cxGrid, cyGrid);
    const pScale = getPerspectiveScale(cxGrid, cyGrid);
    const lv = clamp(Math.floor(Number(b.level) || 1), 1, 5);

    // 战斗中被摧毁 -> 焦黑碎石与赛博火花残骸
    if (b.destroyed) {
      this._drawRubble(ctx, center.wx, center.wy, sz, pScale, b.type === 'townhall');
      return;
    }

    const { res, meta } = this._getBuildingAssetAndMeta(b.type, lv);
    const turretPart = this._getTurretPartForLevel(b.type, lv);
    const useSplitTurret = Boolean(turretPart?.base?.ok && turretPart?.dirs?.ok);
    const bodyRes = useSplitTurret ? turretPart.base : res;
    // 非大本营随等级微幅增大体量（严格限制在逻辑格内绝不压邻居）
    const lvScale = b.type === 'townhall' ? 1 : 1 + (lv - 1) * 0.014;
    const drawW = meta.drawW * pScale * lvScale;
    const aspect = bodyRes?.ok ? bodyRes.h / Math.max(1, bodyRes.w) : (res?.ok ? res.h / Math.max(1, res.w) : 1);
    const drawH = drawW * aspect * (meta.heightScale || 1);

    // 选中建筑高亮底菱形 + 防御塔射程圈（主城选中）
    if (opts.selected) {
      this._drawTileDiamond(ctx, b.x, b.y, sz, 'rgba(34, 211, 238, 0.22)', '#22d3ee', 2.4);
      const lvCfg = cfg?.levels?.find((l) => l.level === lv) || cfg?.levels?.[0];
      if (lvCfg?.range) {
        this._drawRangeEllipse(ctx, cxGrid, cyGrid, lvCfg.range, 'rgba(56, 189, 248, 0.20)', '#38bdf8');
        if (lvCfg.minRange) {
          this._drawRangeEllipse(ctx, cxGrid, cyGrid, lvCfg.minRange, 'rgba(244, 63, 94, 0.14)', '#fb7185');
        }
      }
    }

    // 施工中底座警示围栏与四角发光定位桩
    const busyKind = opts.isBusy ? (opts.busyInfo?.kind || b.status) : null;
    if (busyKind === 'building' && !opts.isGhost) {
      this._drawCyberConstructionBase(ctx, b, sz);
    }

    // 柔和日光贴地阴影（主光左上 -> 阴影自然右下）
    this._drawGroundShadow(
      ctx,
      center.wx,
      center.wy + 3,
      drawW * (b.type === 'wall' ? 0.44 : 0.48),
      drawW * (b.type === 'wall' ? 0.22 : 0.21),
      b.type === 'wall' ? 0.30 : 0.38
    );

    // v17 已彻底删除 _drawBuildingTierPlinth 调试风橙/紫细菱形框，改用真实 3D 跨代结构贴图与贴地柔和阴影！

    // 高阶赛博能量光韵（大本营稳居视觉 C 位：5 级加强白金王冠辉光与低调光柱气场）
    const accentCol = LEVEL_ACCENT_COLORS[lv];
    if (accentCol && (b.type === 'townhall' ? lv >= 3 : lv >= 5) && !opts.isGhost && busyKind !== 'building') {
      const pulse = 0.16 + Math.sin(this._elapsedSec * 2.6 + b.x) * 0.06;
      ctx.save();
      const gy = center.wy - drawH * 0.38;
      const glow = ctx.createRadialGradient(center.wx, gy, 6, center.wx, gy, drawW * (b.type === 'townhall' && lv >= 5 ? 0.56 : 0.42));
      glow.addColorStop(0, accentCol);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = b.type === 'townhall' && lv >= 5 ? pulse + 0.10 : pulse * 0.72;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(center.wx, gy, drawW * (b.type === 'townhall' && lv >= 5 ? 0.56 : 0.42), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 战斗/守家开火：底座与阴影 100% 固定绝不翻转！仅上方独立炮头真实转向四方向 + 轴向后坐力！
    let offsetX = 0;
    let offsetY = 0;
    let headRecoilX = 0;
    let headRecoilY = 0;
    let hitFlash = 0;
    let muzzleFlash = 0;
    let aimScreenX = 0.894;
    let aimScreenY = 0.447;
    let turretDirIdx = 0; // 0:SE(右下), 1:SW(左下), 2:NE(右上), 3:NW(左上)
    const aimAngle = typeof opts.aimAngle === 'number' ? opts.aimAngle : (typeof b.angle === 'number' ? b.angle : null);
    if (aimAngle !== null) {
      const adx = Math.cos(aimAngle);
      const ady = Math.sin(aimAngle);
      const sx = adx - ady;
      const sy = (adx + ady) * 0.5;
      const slen = Math.hypot(sx, sy) || 1;
      aimScreenX = sx / slen;
      aimScreenY = sy / slen;
      turretDirIdx = sx >= 0 ? (sy >= 0 ? 0 : 2) : (sy >= 0 ? 1 : 3);
    }
    const recoilVal = Math.max(opts.fxState?.recoil || 0, b.recoil || 0);
    muzzleFlash = Math.max(opts.fxState?.muzzleFlash || 0, b.muzzleFlash || 0);
    if (recoilVal > 0.01) {
      const rk = Math.sin(clamp(recoilVal, 0, 1) * Math.PI);
      const rPx = (turretPart?.cfg?.recoilPx || 4.8) * pScale;
      if (useSplitTurret) {
        // 底座纹丝不动，只有独立炮头沿炮口反方向机械后坐！
        headRecoilX = -aimScreenX * rk * rPx;
        headRecoilY = -aimScreenY * rk * rPx * 0.72;
      } else {
        offsetX -= aimScreenX * rk * 3.8 * pScale;
        offsetY -= aimScreenY * rk * 2.4 * pScale;
      }
    }
    if (opts.fxState?.flash > 0 || b.hitFlash > 0) {
      hitFlash = Math.max(opts.fxState?.flash || 0, b.hitFlash || 0);
      offsetX += Math.sin(this._elapsedSec * 90) * 1.8 * hitFlash;
    }

    // 主城建筑弹跳 / 落位压扁回弹 / 完工庆祝弹性放大
    let bScaleX = 1;
    let bScaleY = 1;
    if (!opts.isBattle && !opts.isGhost && b.id) {
      const bAnim = this._villageBuildingAnim.get(b.id);
      if (bAnim) {
        const p = clamp(bAnim.t / Math.max(0.01, bAnim.dur), 0, 1);
        if (bAnim.kind === 'tap') {
          const s = Math.sin(p * Math.PI);
          offsetY -= 7 * s;
          bScaleY = 1 + 0.08 * s;
          bScaleX = 1 - 0.04 * s;
        } else if (bAnim.kind === 'land') {
          if (p < 0.42) {
            bScaleX = 1 + 0.16 * Math.sin((p / 0.42) * Math.PI * 0.5);
          } else if (p < 0.76) {
            bScaleX = 1.16 - 0.21 * Math.sin(((p - 0.42) / 0.34) * Math.PI * 0.5);
          } else {
            bScaleX = 0.95 + 0.05 * ((p - 0.76) / 0.24);
          }
          bScaleY = 1 / Math.max(0.7, bScaleX);
        } else if (bAnim.kind === 'complete') {
          let s = 1;
          if (p < 0.34) {
            s = 1 + 0.16 * Math.sin((p / 0.34) * Math.PI * 0.5);
          } else if (p < 0.70) {
            s = 1.16 - 0.20 * Math.sin(((p - 0.34) / 0.36) * Math.PI * 0.5);
          } else {
            s = 0.96 + 0.04 * ((p - 0.70) / 0.30);
          }
          bScaleX = s;
          bScaleY = s;
        }
      }
    }

    const drawX = center.wx - drawW * 0.5 + offsetX;
    const drawY = center.wy - drawH * meta.anchorY + offsetY;

    ctx.save();
    if (bScaleX !== 1 || bScaleY !== 1) {
      ctx.translate(center.wx, center.wy);
      ctx.scale(bScaleX, bScaleY);
      ctx.translate(-center.wx, -center.wy);
    }

    if (opts.isGhost) {
      ctx.globalAlpha = 0.72;
    }

    const bodyImg = bodyRes?.ok && bodyRes.img
      ? this._getTieredBuildingImage(`${b.type}_${useSplitTurret ? 'base' : 'full'}`, bodyRes.img, lv, b.type)
      : null;

    const drawTurretHeadOnTop = (alphaMult = 1) => {
      if (!useSplitTurret || !turretPart?.dirs?.img) return;
      const dImg = this._getTieredBuildingImage(`${b.type}_dirs`, turretPart.dirs.img, lv, b.type);
      const cw = Math.floor((dImg.naturalWidth || dImg.width) / 4) || 256;
      const ch = dImg.naturalHeight || dImg.height || 256;
      const pCfg = turretPart.cfg || {};
      const headSize = drawW * (pCfg.headScale || 0.80);
      const pivotX = center.wx + offsetX + headRecoilX;
      const pivotY = drawY + drawH * (pCfg.pivotYRatio ?? 0.36) + headRecoilY;
      ctx.save();
      if (alphaMult < 1) ctx.globalAlpha *= alphaMult;
      ctx.drawImage(
        dImg,
        turretDirIdx * cw,
        0,
        cw,
        ch,
        pivotX - headSize * 0.5,
        pivotY - headSize * 0.54,
        headSize,
        headSize
      );
      if (hitFlash > 0.05 && alphaMult >= 0.99) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = hitFlash * 0.36;
        ctx.drawImage(
          dImg,
          turretDirIdx * cw,
          0,
          cw,
          ch,
          pivotX - headSize * 0.5,
          pivotY - headSize * 0.54,
          headSize,
          headSize
        );
      }
      ctx.restore();
    };

    if (bodyImg) {
      if (busyKind === 'building' && !opts.isGhost && opts.busyInfo) {
        const pct = clamp(opts.busyInfo.pct || 0.05, 0.05, 1);
        const splitY = drawY + drawH * (1 - pct);
        const botH = Math.max(0, drawY + drawH - splitY);
        const topH = Math.max(0, splitY - drawY);

        // 下半截实体自下而上生长
        if (botH > 0.5) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(drawX - 4, splitY, drawW + 8, botH + 4);
          ctx.clip();
          ctx.drawImage(bodyImg, drawX, drawY, drawW, drawH);
          drawTurretHeadOnTop(1);
          ctx.restore();
        }

        // 上半截：柔和半透明建筑剪影轮廓，无生硬水平橙色切割线
        if (topH > 0.5) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(drawX - 4, drawY - 4, drawW + 8, topH + 4);
          ctx.clip();
          ctx.globalAlpha = 0.24;
          ctx.drawImage(bodyImg, drawX, drawY, drawW, drawH);
          drawTurretHeadOnTop(1);
          ctx.restore();
        }
      } else {
        ctx.drawImage(bodyImg, drawX, drawY, drawW, drawH);
        if (hitFlash > 0.05) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = hitFlash * 0.36;
          ctx.drawImage(bodyImg, drawX, drawY, drawW, drawH);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = opts.isGhost ? 0.72 : 1;
        }
        drawTurretHeadOnTop(1);
        if (busyKind === 'upgrading' && !opts.isGhost) {
          this._drawUpgradeScaffold(ctx, b, sz, drawX, drawY, drawW, drawH, bodyImg);
        } else if (!opts.isGhost && b.type !== 'wall') {
          this._drawBuildingAmbientFx(ctx, b, lv, center, drawX, drawY, drawW, drawH, pScale);
        }
      }
    }
    ctx.restore();

    // 缓存点击包围盒（屏幕坐标）
    if (opts.recordHitbox && b.id) {
      const tl = this.worldToScreen(drawX + drawW * 0.1, drawY + drawH * 0.08);
      const br = this.worldToScreen(drawX + drawW * 0.9, drawY + drawH * 0.92);
      this._buildingScreenRects.set(b.id, {
        left: tl.sx,
        top: tl.sy,
        right: br.sx,
        bottom: br.sy,
        width: br.sx - tl.sx,
        height: br.sy - tl.sy,
      });
    }

    // 炮台开火瞬间耀眼炮口火光 + 白色火药烟环（精确定位在炮头对应方向，无青色方块光柱！）
    if (muzzleFlash > 0.08 && !opts.isGhost && (b.type === 'cannon' || b.type === 'archertower' || b.type === 'mortar' || b.type === 'wizardtower')) {
      const mRad = turretPart?.cfg?.muzzleRadius || (b.type === 'cannon' ? 0.36 : 0.26);
      const mDist = drawW * mRad;
      const basePivotY = useSplitTurret ? (drawY + drawH * (turretPart?.cfg?.pivotYRatio ?? 0.36)) : (center.wy - drawH * (b.type === 'cannon' ? 0.36 : 0.62));
      const muzzleYOffset = drawH * (turretPart?.cfg?.muzzleYOffsetRatio || 0);
      const mx = center.wx + aimScreenX * mDist + offsetX + headRecoilX;
      const my = basePivotY + muzzleYOffset + aimScreenY * mDist * 0.62 + headRecoilY;
      const mf = clamp(muzzleFlash, 0, 1);
      const mr = drawW * (b.type === 'mortar' ? 0.11 : 0.095) * (0.65 + mf * 0.40);
      const outerCol = b.type === 'wizardtower' ? '#c084fc' : b.type === 'archertower' ? '#38bdf8' : '#f97316';
      const dirAng = Math.atan2(aimScreenY, aimScreenX);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(dirAng);
      // 精致定向锥形炮口喷焰（不糊炮管、无扁平圆贴片感）
      const flameLen = mr * 2.25;
      const flameW = mr * 0.72;
      const fGrad = ctx.createLinearGradient(0, 0, flameLen, 0);
      fGrad.addColorStop(0, '#ffffff');
      fGrad.addColorStop(0.35, '#fef08a');
      fGrad.addColorStop(0.75, outerCol);
      fGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 0.88 * mf;
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.moveTo(-mr * 0.2, 0);
      ctx.quadraticCurveTo(flameLen * 0.35, -flameW, flameLen, 0);
      ctx.quadraticCurveTo(flameLen * 0.35, flameW, -mr * 0.2, 0);
      ctx.fill();
      // 锐利细长中心炽白芯
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.92 * mf;
      ctx.beginPath();
      ctx.ellipse(flameLen * 0.24, 0, flameLen * 0.28, flameW * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      // 淡薄火药小烟雾
      ctx.fillStyle = `rgba(241, 245, 249, ${(0.24 * mf).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(flameLen * 0.72, -mr * 0.25, mr * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 主城彻底去掉常驻大白底胶囊名牌：仅在点中该建筑时简洁展示名称与等级！
    if (!opts.isGhost && !opts.isBattle && opts.selected) {
      const bName = cfg?.name || '建筑';
      const badgeText = b.type === 'builderhut' ? bName : `${bName} · ${lv}级`;
      this._drawSmallPill(ctx, center.wx, drawY - 8, badgeText, lv >= 5 ? '#d97706' : '#0284c7');
    }

    // 建造 / 升级中：顶部紧凑进度条与剩余秒数
    if (opts.isBusy && opts.busyInfo) {
      this._drawConstructionOverlay(ctx, center.wx, center.wy, drawW, drawY, opts.busyInfo);
    }

    // 战斗中：建筑受伤血条 + EMP 瘫痪电弧（城墙压低微血条噪点，仅受击瞬间或重伤短显）
    if (opts.isBattle && b.hp < b.maxHp && b.hp > 0) {
      if (b.type === 'wall') {
        const ratio = b.hp / Math.max(1, b.maxHp);
        if ((b.hitFlash || 0) > 0.05 || ratio < 0.55) {
          ctx.save();
          ctx.globalAlpha = (b.hitFlash || 0) > 0.05 ? 0.72 : 0.42;
          this._drawHpBar(ctx, center.wx, drawY - 4, 18, ratio, '#fb7185');
          ctx.restore();
        }
      } else {
        this._drawHpBar(ctx, center.wx, drawY - 7, Math.max(36, drawW * 0.42), b.hp / Math.max(1, b.maxHp), '#f43f5e');
      }
    }
    // v17 战斗中残血建筑（<45% HP）持续冒黑烟与火星 + 守城纳米护盾光罩 + 超频高频电光
    if (opts.isBattle && b.hp > 0 && b.hp < b.maxHp * 0.45 && b.type !== 'wall') {
      const smokePhase = (this._elapsedSec * 1.45 + b.x * 0.37 + b.y * 0.53);
      ctx.save();
      for (let sm = 0; sm < 3; sm++) {
        const sp = (smokePhase + sm * 0.33) % 1;
        const sx = center.wx + Math.sin(sp * 5.2 + sm * 1.9 + b.x) * drawW * 0.16;
        const sy = drawY + drawH * 0.38 - sp * drawH * 0.58;
        const sr = (4.5 + sp * 9.5) * pScale;
        ctx.fillStyle = `rgba(30, 32, 38, ${(0.42 * (1 - sp)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        if (sm === 0) {
          ctx.fillStyle = `rgba(251, 146, 60, ${(0.88 * (1 - sp)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx + (sp - 0.5) * 8, sy + 4, 1.8 * pScale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    if (opts.isBattle && (b.shield || 0) > 0 && (b.shieldTimer || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 2.0 * pScale;
      ctx.beginPath();
      ctx.ellipse(center.wx, center.wy - drawH * 0.34, drawW * 0.46, drawH * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (opts.isBattle && opts.overclockActive && b.isDefense) {
      const flick = 0.5 + 0.5 * Math.sin(this._elapsedSec * 28 + b.x * 3);
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.globalAlpha = 0.45 + 0.35 * flick;
      ctx.lineWidth = 2.0 * pScale;
      ctx.beginPath();
      ctx.ellipse(center.wx, drawY + drawH * 0.28, drawW * 0.36, drawW * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (opts.isBattle && (b.empStunTimer || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.ellipse(center.wx, center.wy - drawH * 0.35, drawW * 0.36, drawW * 0.18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // v17 已废除旧版全局染黄滤镜：所有 3 阶建筑外观 100% 由 studio-3d-buildings.html 真 3D 硬表面模型渲染！
  _getTieredBuildingImage(_cacheKey, img) {
    return img;
  }

  _drawBuildingAmbientFx(ctx, b, lv, center, drawX, drawY, drawW, drawH, pScale) {
    // 克制细腻的建筑常驻细节：绝不盖建筑原貌、绝不画过曝死白斑或突兀大圆点
    const t = this._elapsedSec;
    const phase = (b.x * 1.37 + b.y * 2.13) % (Math.PI * 2);
    const cx = center.wx;

    ctx.save();
    if (b.type === 'townhall') {
      // 大本营顶部：5 级王城专属旋转全息王冠光环 + 低调垂直光柱气场，稳居全城视觉 C 位！
      const coreX = cx;
      const coreY = drawY + drawH * (lv >= 4 ? 0.16 : 0.18);
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + phase);
      const coreCol = lv >= 5 ? '#f59e0b' : lv >= 4 ? '#fbbf24' : '#38bdf8';

      if (lv >= 5) {
        const beamH = drawH * 0.72;
        const beamW = drawW * 0.24;
        const bg = ctx.createLinearGradient(coreX, coreY + 12 * pScale, coreX, coreY - beamH);
        bg.addColorStop(0, `rgba(251, 191, 36, ${(0.20 + pulse * 0.08).toFixed(3)})`);
        bg.addColorStop(0.55, `rgba(56, 189, 248, ${(0.11 + pulse * 0.05).toFixed(3)})`);
        bg.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = bg;
        ctx.fillRect(coreX - beamW * 0.5, coreY - beamH, beamW, beamH + 10 * pScale);
      }

      const ringRx = drawW * (0.14 + lv * 0.015);
      const ringRy = ringRx * 0.38;
      ctx.strokeStyle = coreCol;
      ctx.globalAlpha = lv >= 5 ? 0.52 + pulse * 0.24 : 0.24 + pulse * 0.18;
      ctx.lineWidth = (lv >= 5 ? 2.1 : 1.2) * pScale;
      ctx.setLineDash([5 * pScale, 4 * pScale]);
      ctx.beginPath();
      ctx.ellipse(coreX, coreY + 2 * pScale, ringRx, ringRy, 0, t * 1.1 + phase, t * 1.1 + phase + Math.PI * 1.5);
      ctx.stroke();
      ctx.setLineDash([]);
      if (lv >= 5) {
        ctx.strokeStyle = '#38bdf8';
        ctx.globalAlpha = 0.42 + pulse * 0.20;
        ctx.lineWidth = 1.4 * pScale;
        ctx.beginPath();
        ctx.ellipse(coreX, coreY + 2 * pScale, ringRx * 0.72, ringRy * 0.72, 0, -t * 1.6, -t * 1.6 + Math.PI * 1.6);
        ctx.stroke();
      }

      for (let i = 0; i < (lv >= 4 ? 3 : 2); i++) {
        const prog = (t * 0.48 + phase + i * 0.45) % 1;
        const px = coreX + Math.sin(prog * 4.5 + i * 2.2) * drawW * 0.11;
        const py = coreY + drawH * 0.04 - prog * drawH * 0.18;
        ctx.fillStyle = lv >= 4 ? '#fef08a' : '#bae6fd';
        ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.52;
        ctx.beginPath();
        ctx.arc(px, py, 1.35 * pScale, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (b.type === 'goldmine') {
      // 金矿：2 颗极小采矿金色微火花，细腻灵动
      const mx = cx - drawW * 0.05;
      const my = drawY + drawH * 0.46;
      for (let i = 0; i < 2; i++) {
        const prog = (t * 0.78 + phase + i * 0.5) % 1;
        const sx = mx + (i === 0 ? -1 : 1) * prog * drawW * 0.14;
        const sy = my - prog * drawH * 0.22 + prog * prog * drawH * 0.09;
        ctx.fillStyle = '#fde047';
        ctx.globalAlpha = (1 - prog) * 0.68;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.3 * pScale, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (b.type === 'collector') {
      // 圣水收集井：3 颗半透明小气泡缓慢上升，无大面积粉块
      const vx = cx;
      const vy = drawY + drawH * 0.48;
      for (let i = 0; i < 3; i++) {
        const prog = (t * 0.65 + phase + i * 0.33) % 1;
        const bx = vx + Math.sin(prog * 5.2 + i * 2.1) * drawW * 0.07;
        const by = vy + drawH * 0.06 - prog * drawH * 0.22;
        const br = (1.1 + prog * 1.4) * pScale;
        ctx.strokeStyle = 'rgba(245, 208, 254, 0.8)';
        ctx.fillStyle = 'rgba(240, 171, 252, 0.22)';
        ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.65;
        ctx.lineWidth = 0.9 * pScale;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (b.type === 'barracks' || b.type === 'lab') {
      // 兵营/科技所：底座极淡的周期性脉冲细线，绝不挡建筑本体
      const isLab = b.type === 'lab';
      const waveP = (t * 0.52 + phase * 0.2) % 1;
      ctx.strokeStyle = isLab ? '#c084fc' : '#38bdf8';
      ctx.globalAlpha = (1 - waveP) * 0.24;
      ctx.lineWidth = 1.2 * pScale;
      const rx = drawW * (0.24 + waveP * 0.20);
      ctx.beginPath();
      ctx.ellipse(cx, center.wy + 1 * pScale, rx, rx * 0.46, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (b.type === 'wizardtower') {
      // 法师塔顶端晶球极纤细旋转电芒
      const topY = drawY + drawH * 0.20;
      ctx.strokeStyle = '#d8b4fe';
      ctx.globalAlpha = 0.36;
      ctx.lineWidth = 1.1 * pScale;
      ctx.beginPath();
      ctx.arc(cx, topY, 6.2 * pScale, t * 2.4 + phase, t * 2.4 + phase + 1.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawRubble(ctx, wx, wy, sz, pScale, isTh = false) {
    // 层次自然焦黑碎石瓦砾残垣 + 裂纹凹坑 + 微弱余烬与轻烟（无倾斜多米诺矩形块）
    const r = (sz * 19 + (isTh ? 12 : 0)) * pScale;
    const seed = Math.abs(Math.round(wx * 13 + wy * 7)) % 97;
    ctx.save();

    // 1. 自然焦土裂坑底色
    const grad = ctx.createRadialGradient(wx, wy, 2, wx, wy, r * 1.04);
    grad.addColorStop(0, 'rgba(34, 28, 24, 0.68)');
    grad.addColorStop(0.55, 'rgba(58, 50, 44, 0.42)');
    grad.addColorStop(0.84, 'rgba(72, 64, 54, 0.16)');
    grad.addColorStop(1, 'rgba(68, 60, 52, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(wx, wy, r * 1.04, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 地面焦痕裂纹线条
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.48)';
    ctx.lineWidth = 1.1 * pScale;
    for (let c = 0; c < 4; c++) {
      const ca = (c * 1.55 + seed * 0.11) % (Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(ca) * r * 0.14, wy + Math.sin(ca) * r * 0.08);
      ctx.lineTo(wx + Math.cos(ca + 0.18) * r * 0.46, wy + Math.sin(ca + 0.18) * r * 0.24);
      ctx.lineTo(wx + Math.cos(ca - 0.08) * r * 0.78, wy + Math.sin(ca - 0.08) * r * 0.39);
      ctx.stroke();
    }

    // 3. 外圈散落小碎砾 + 内圈堆叠立体焦石瓦砾块（带左上日光受光面与右下暗面）
    const pebbleCount = isTh ? 12 : 8;
    for (let i = 0; i < pebbleCount; i++) {
      const ang = ((i * 2.39996) + seed * 0.17) % (Math.PI * 2);
      const isInner = i < Math.ceil(pebbleCount * 0.55);
      const dist = r * (isInner ? (0.10 + ((i * 17 + seed) % 34) / 100) : (0.48 + ((i * 23 + seed) % 34) / 100));
      const sx = wx + Math.cos(ang) * dist;
      const sy = wy + Math.sin(ang) * dist * 0.48;
      const sw = ((isInner ? 6.8 : 3.8) + (i % 3) * (isInner ? 2.4 : 1.3)) * pScale;
      const sh = ((isInner ? 4.4 : 2.5) + (i % 2) * (isInner ? 1.8 : 0.9)) * pScale;

      // 碎石接地小斜影
      ctx.fillStyle = 'rgba(18, 26, 14, 0.38)';
      ctx.beginPath();
      ctx.ellipse(sx + 1.8 * pScale, sy + 1.4 * pScale, sw * 0.62, sh * 0.48, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // 碎石焦暗底面
      ctx.fillStyle = i % 3 === 0 ? '#57534e' : i % 3 === 1 ? '#44403c' : '#64748b';
      ctx.beginPath();
      ctx.moveTo(sx - sw * 0.54, sy + sh * 0.22);
      ctx.lineTo(sx - sw * 0.24, sy - sh * 0.52);
      ctx.lineTo(sx + sw * 0.34, sy - sh * 0.42);
      ctx.lineTo(sx + sw * 0.56, sy + sh * 0.18);
      ctx.lineTo(sx + sw * 0.14, sy + sh * 0.56);
      ctx.lineTo(sx - sw * 0.36, sy + sh * 0.48);
      ctx.closePath();
      ctx.fill();

      // 左上受光浅石切面
      ctx.fillStyle = i % 3 === 2 ? '#94a3b8' : '#a8a29e';
      ctx.beginPath();
      ctx.moveTo(sx - sw * 0.48, sy + sh * 0.08);
      ctx.lineTo(sx - sw * 0.22, sy - sh * 0.48);
      ctx.lineTo(sx + sw * 0.28, sy - sh * 0.38);
      ctx.lineTo(sx + sw * 0.02, sy + sh * 0.06);
      ctx.closePath();
      ctx.fill();
    }

    // 4. 残垣核心处两三粒暗红余烬微光 + 柔和上升轻烟
    const emberPulse = 0.45 + 0.55 * Math.sin(this._elapsedSec * 5.2 + seed);
    for (let e = 0; e < (isTh ? 3 : 2); e++) {
      const ex = wx + ((e - 0.5) * 6.5) * pScale;
      const ey = wy + ((e % 2) * 2.5 - 1.5) * pScale;
      ctx.fillStyle = e === 0 ? `rgba(251, 146, 60, ${(0.58 * emberPulse).toFixed(3)})` : `rgba(250, 204, 21, ${(0.45 * emberPulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.5 * pScale, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let s = 0; s < 2; s++) {
      const prog = ((this._elapsedSec * 0.52 + seed * 0.07 + s * 0.5) % 1);
      const smokeX = wx + (s === 0 ? -4 : 4) * pScale + Math.sin(prog * 5 + s) * 4 * pScale;
      const smokeY = wy - 4 * pScale - prog * 24 * pScale;
      ctx.fillStyle = `rgba(226, 232, 240, ${(Math.sin(prog * Math.PI) * 0.22).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(smokeX, smokeY, (4.2 + prog * 5.2) * pScale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawRangeEllipse(ctx, gx, gy, rangeTiles, fillColor, strokeColor) {
    const c = gridToWorld(gx, gy);
    const rxVec = gridToWorld(gx + rangeTiles * 0.707, gy - rangeTiles * 0.707);
    const ryVec = gridToWorld(gx + rangeTiles * 0.707, gy + rangeTiles * 0.707);
    const rx = Math.hypot(rxVec.wx - c.wx, rxVec.wy - c.wy);
    const ry = Math.hypot(ryVec.wx - c.wx, ryVec.wy - c.wy);
    ctx.save();
    ctx.fillStyle = fillColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(c.wx, c.wy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawConstructionOverlay(ctx, wx, wy, drawW, drawY, busyInfo) {
    ctx.save();
    // 顶部建造/升级进度条
    const bw = 68;
    const bh = 9;
    const bx = wx - bw * 0.5;
    const by = drawY - 22;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.80)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 4.5);
    ctx.fill();
    ctx.fillStyle = busyInfo.kind === 'upgrading' ? '#fbbf24' : '#22d3ee';
    ctx.beginPath();
    ctx.roundRect(bx + 1.5, by + 1.5, Math.max(4, (bw - 3) * busyInfo.pct), bh - 3, 3.5);
    ctx.fill();

    ctx.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 2.8;
    ctx.strokeText(busyInfo.label, wx, by - 4);
    ctx.fillText(busyInfo.label, wx, by - 4);
    ctx.restore();
  }

  _drawCollectBubble(ctx, b, nowMs) {
    const sz = BUILDINGS[b.type]?.size || 2;
    const center = gridToWorld(b.x + sz * 0.5, b.y + sz * 0.5);
    const bob = Math.sin(nowMs * 0.004 + b.x * 1.7) * 5;
    const bx = center.wx;
    const by = center.wy - 86 + bob;
    const isGold = b.type === 'goldmine';
    const r = 20;

    ctx.save();
    // 浅色毛玻璃气泡 + 金/紫能量核
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = isGold ? '#f59e0b' : '#a855f7';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = isGold ? 'rgba(245, 158, 11, 0.45)' : 'rgba(168, 85, 247, 0.45)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 下方小尖角
    ctx.shadowBlur = 0;
    ctx.fillStyle = isGold ? '#f59e0b' : '#a855f7';
    ctx.beginPath();
    ctx.moveTo(bx - 5, by + r - 1);
    ctx.lineTo(bx + 5, by + r - 1);
    ctx.lineTo(bx, by + r + 7);
    ctx.closePath();
    ctx.fill();

    // 图标：金币菱形 / 晶能水滴
    if (isGold) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(bx - 2, by - 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#9333ea';
      ctx.beginPath();
      ctx.moveTo(bx, by - 11);
      ctx.quadraticCurveTo(bx + 10, by + 1, bx, by + 10);
      ctx.quadraticCurveTo(bx - 10, by + 1, bx, by - 11);
      ctx.fill();
      ctx.fillStyle = '#e9d5ff';
      ctx.beginPath();
      ctx.arc(bx - 2.5, by + 1, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const sc = this.worldToScreen(bx, by);
    this._collectBubbles.push({
      buildingId: b.id,
      type: b.type,
      sx: sc.sx,
      sy: sc.sy,
      r: r * this.camera.zoom,
    });
  }

  _drawSmallPill(ctx, x, y, text, borderCol = '#0284c7') {
    ctx.save();
    ctx.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(text).width;
    const w = tw + 10;
    const h = 16;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  _drawBossPill(ctx, x, y, text) {
    ctx.save();
    ctx.font = '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(text).width;
    const w = tw + 14;
    const h = 15;
    const g = ctx.createLinearGradient(x, y - h * 0.5, x, y + h * 0.5);
    g.addColorStop(0, 'rgba(127, 29, 29, 0.90)');
    g.addColorStop(1, 'rgba(54, 10, 14, 0.94)');
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  _drawHpBar(ctx, x, y, width, ratio, color = '#22c55e', manaRatio = null, shieldRatio = 0) {
    const r = clamp(ratio, 0, 1);
    const h = 4.5;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - width * 0.5 - 0.8, y - 0.8, width + 1.6, h + 1.6, 2);
    ctx.fill();

    ctx.fillStyle = color;
    if (r > 0) {
      ctx.beginPath();
      ctx.roundRect(x - width * 0.5, y, Math.max(2, width * r), h, 2);
      ctx.fill();
    }
    if (shieldRatio > 0.01) {
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x - width * 0.5, y, width * clamp(shieldRatio, 0, 1), 1.7);
    }
    if (typeof manaRatio === 'number') {
      const mr = clamp(manaRatio, 0, 1);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(x - width * 0.5, y + h + 1.2, width, 2.2);
      ctx.fillStyle = mr >= 0.92 ? '#fde047' : '#38bdf8';
      ctx.fillRect(x - width * 0.5, y + h + 1.2, width * mr, 2.2);
    }
    ctx.restore();
  }

  _spawnUnitLandDust(wx, wy, shadowRx) {
    this._unitParticles.push({
      kind: 'dustRing',
      wx,
      wy: wy + 1,
      maxR: Math.max(18, shadowRx * 1.65),
      t: 0,
      dur: 0.34,
    });
    const count = 7;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + 0.22;
      const spd = 24 + (i % 3) * 10;
      this._unitParticles.push({
        kind: 'dustMote',
        wx: wx + Math.cos(ang) * 6,
        wy: wy + Math.sin(ang) * 3,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.42 - 9,
        r: 2.3 + (i % 3) * 0.55,
        color: i % 2 === 0 ? '#e2e8f0' : '#d9f99d',
        t: 0,
        dur: 0.36,
      });
    }
  }

  _drawUnitParticles(ctx) {
    for (const pt of this._unitParticles) {
      const p = clamp(pt.t / Math.max(0.01, pt.dur), 0, 1);
      const alpha = 1 - p;
      ctx.save();
      if (pt.kind === 'dustRing') {
        const r = 6 + pt.maxR * (1 - Math.pow(1 - p, 2.4));
        ctx.strokeStyle = '#d9f99d';
        ctx.globalAlpha = alpha * 0.72;
        ctx.lineWidth = 2.4 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.ellipse(pt.wx, pt.wy, r, r * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'dustMote') {
        ctx.fillStyle = pt.color || '#e2e8f0';
        ctx.globalAlpha = alpha * 0.78;
        ctx.beginPath();
        ctx.arc(pt.wx, pt.wy, pt.r * (1 - p * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawHeroSpeechBubble(ctx, x, y, text, timer, dur = 2.4) {
    if (!text || timer <= 0) return;
    const p = 1 - clamp(timer / Math.max(0.1, dur), 0, 1);
    const fadeIn = clamp(p / 0.12, 0, 1);
    const fadeOut = timer < 0.35 ? clamp(timer / 0.35, 0, 1) : 1;
    const alpha = Math.min(fadeIn, fadeOut);
    const rise = (1 - fadeIn) * 6;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(text).width;
    const padX = 12;
    const w = Math.min(188, tw + padX * 2);
    const h = 23;
    const bx = x - w * 0.5;
    const by = y - h - 4 + rise;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.roundRect(bx, by, w, h, 9);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();

    // 小三角指向英雄
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.moveTo(x - 4, by + h - 0.5);
    ctx.lineTo(x + 4, by + h - 0.5);
    ctx.lineTo(x, by + h + 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, by + h * 0.5 + 0.5, w - 10);
    ctx.restore();
  }

  // 绘制单个高清 3D 立体角色（英雄 / 轻科技士兵 / 守城怪 / BOSS）
  _drawUnitSprite(ctx, u, isVillagePatrol = false, dt = 0.016) {
    let res = null;
    const baseH = getUnitBaseHeight(u);
    let anchorY = 0.91;
    let roleColor = '#38bdf8';

    if (u.isBuilder) {
      this.assets?.ensureUnit?.('builder');
      res = this.assets.units?.builder;
      anchorY = 0.92;
      roleColor = '#f59e0b';
    } else if (u.isHero) {
      this.assets?.ensureHero?.(u.heroId);
      res = this.assets.heroes[u.heroId];
      anchorY = 0.92;
      const rc = HEROES[u.heroId]?.roleClass || 'assassin';
      roleColor = ROLE_TAG_COLORS[rc] || '#38bdf8';
    } else if (u.isMonster) {
      const mKey = u.monsterId || u.troopId;
      this.assets?.ensureMonster?.(mKey);
      res = this.assets.monsters[mKey] || this.assets.monsters.guardian;
      anchorY = 0.91;
      roleColor = u.isBoss ? '#dc2626' : '#f97316';
    } else {
      const tKey = u.troopId || 'barbarian';
      this.assets?.ensureTroop?.(tKey);
      res = this.assets.troops[tKey] || this.assets.troops.barbarian;
      anchorY = 0.91;
      roleColor = u.team === 'enemy' ? '#ef4444' : '#0284c7';
    }

    const unitSheetKey = u.isBuilder
      ? 'builder'
      : u.isHero
        ? u.heroId
        : u.isMonster
          ? (u.monsterId || u.troopId || 'guardian')
          : (u.troopId || 'barbarian');
    this.assets?.ensureUnitSheet?.(unitSheetKey);
    const sheet = this.assets.unitSheets?.[unitSheetKey] || this.assets.heroSheets?.[unitSheetKey] || null;
    const hasSheet = Boolean(sheet?.ok && sheet.img && sheet.meta?.clips);

    const pos = gridToWorld(u.x, u.y);
    const pScale = getPerspectiveScale(u.x, u.y);
    // 攻城战场中轻微放大英雄体量（+12%）并配柔和脚底职业光环，混战时一眼看清每位英雄
    const battleHeroBoost = !isVillagePatrol && u.isHero ? 1.12 : 1.0;
    const drawH = baseH * pScale * battleHeroBoost;
    const aspectW = hasSheet
      ? (sheet.meta.cellWidth / Math.max(1, sheet.meta.cellHeight))
      : (res?.ok ? res.w / Math.max(1, res.h) : 0.75);
    const drawW = drawH * aspectW;

    if (!isVillagePatrol && u.isHero && !u.isClone) {
      ctx.save();
      ctx.strokeStyle = roleColor;
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 2.0;
      ctx.shadowColor = roleColor;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy + 1, drawW * 0.28, drawW * 0.13, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // v17.2 BOSS 霸体旋转红金符文光环（再度放大提亮，在亮银 5 级城墙内压迫感爆表、绝不被压没！）+ 地面范围重击红圈预警
    if (!isVillagePatrol && u.isBoss) {
      const bPulse = 0.5 + 0.5 * Math.sin(this._elapsedSec * 5.0);
      ctx.save();
      const auraG = ctx.createRadialGradient(pos.wx, pos.wy + 2, drawW * 0.12, pos.wx, pos.wy + 2, drawW * 0.90);
      auraG.addColorStop(0, 'rgba(239, 68, 68, 0.48)');
      auraG.addColorStop(0.55, 'rgba(245, 158, 11, 0.30)');
      auraG.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = auraG;
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy + 2, drawW * 0.90, drawW * 0.40, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ff2e2e';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 14;
      ctx.globalAlpha = 0.84 + 0.16 * bPulse;
      ctx.lineWidth = 4.4;
      ctx.setLineDash([14, 6]);
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy + 2, drawW * 0.86, drawW * 0.38, 0, this._elapsedSec * 1.6, this._elapsedSec * 1.6 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#fef08a';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 10;
      ctx.globalAlpha = 0.94;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy + 2, drawW * 0.64, drawW * 0.28, 0, -this._elapsedSec * 2.3, -this._elapsedSec * 2.3 + Math.PI * 1.65);
      ctx.stroke();
      ctx.restore();

      if (u._slamTelegraph?.active) {
        const sp = u._slamTelegraph;
        const tp = gridToWorld(sp.x, sp.y);
        const tr = (sp.radius || 2.1) * 34;
        const prog = clamp(sp.progress || 0, 0, 1);
        ctx.save();
        ctx.fillStyle = `rgba(220, 38, 38, ${(0.14 + 0.26 * prog).toFixed(3)})`;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(tp.wx, tp.wy, tr, tr * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 内圈蓄力填充收缩指示
        ctx.fillStyle = 'rgba(251, 146, 60, 0.34)';
        ctx.beginPath();
        ctx.ellipse(tp.wx, tp.wy, tr * prog, tr * 0.48 * prog, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 键隔离：按唯一 u.id 维护渲染平滑态（严禁再压扁 scaleX 假装翻面）
    const fAng = u.facing || 0;
    const dxGrid = Math.cos(fAng);
    const dyGrid = Math.sin(fAng);
    const vxScreen = dxGrid - dyGrid; // >0 朝屏幕右，<0 朝屏幕左
    const vyScreen = dxGrid + dyGrid; // >0 朝屏幕前下，<0 朝屏幕后上
    let vis = null;
    if (u.id !== undefined && u.id !== null) {
      const visKey = String(u.id);
      vis = this._unitVis.get(visKey);
      if (!vis) {
        const initDirX = vxScreen < -0.12 ? -1 : 1;
        const initDirY = vyScreen < -0.12 ? -1 : 1;
        vis = {
          moveBlend: u.state === 'move' ? 1 : 0,
          targetFlip: initDirX,
          dirX: initDirX,
          dirY: initDirY,
          phase: u.walkPhase || 0,
          idlePhase: (u.walkPhase || 0) * 0.5,
          sheetWalkTime: ((u.walkPhase || 0) * 0.31) % 1,
          sheetIdleTime: ((u.walkPhase || 0) * 0.19) % 1,
          dustTimer: 0,
          landDustDone: false,
          lastSeen: this._elapsedSec,
        };
        this._unitVis.set(visKey, vis);
      }
      vis.lastSeen = this._elapsedSec;
    }

    // 1. 空降光束与落地压扁回弹
    const spawnDur = Number(u.spawnDur) || 0;
    const spawnAge = Number(u.spawnAge) || 0;
    const isSpawning = spawnDur > 0 && spawnAge < spawnDur;
    let dropOffsetY = 0;
    let shadowScale = 1;
    let landSquash = 0;
    if (isSpawning) {
      const sp = clamp(spawnAge / spawnDur, 0, 1);
      if (sp < 0.55) {
        const tAir = sp / 0.55;
        dropOffsetY = (1 - tAir * tAir) * (u.isHero ? 68 : 48);
        shadowScale = 0.35 + 0.65 * tAir;

        // 柔和落地能量圈（绝不画生硬大方块光柱）
        ctx.save();
        const ringR = drawW * (0.28 + (1 - tAir) * 0.44);
        ctx.strokeStyle = u.isHero ? roleColor : '#fde047';
        ctx.globalAlpha = 0.65 * (1 - tAir * 0.4);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(pos.wx, pos.wy + 1, ringR, ringR * 0.46, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        const tLand = (sp - 0.55) / 0.45;
        landSquash = Math.sin(tLand * Math.PI) * 0.26 * (1 - tLand * 0.4);
        if (vis && !vis.landDustDone) {
          vis.landDustDone = true;
          this._spawnUnitLandDust(pos.wx, pos.wy, drawW * (u.isBoss ? 0.42 : u.isHero ? 0.38 : 0.36));
        }
      }
    }

    // 真实日光贴地斜拉投影（脚底严丝合缝贴紧 + 往右下方斜拉，与背景松树阴影完全一致！）
    const shadowRx = drawW * (u.isBoss ? 0.42 : u.isHero ? 0.38 : 0.36) * shadowScale;
    const shadowRy = shadowRx * 0.48;
    this._drawUnitDirectionalShadow(ctx, pos.wx, pos.wy + 1, shadowRx, shadowRy, u.isBoss ? 0.58 : 0.54);

    // 2. 移动/停步 moveBlend 平滑 + 四向真实朝向（攻击时零死区即时对准目标，彻底杜绝背对目标开炮！）+ 奔跑微尘
    const isMoving = u.state === 'move';
    const isAttacking = u.state === 'attack' || (u.attackAnim || 0) > 0.02;
    const deadZone = isAttacking ? 0.02 : 0.12;
    let moveBlend = isMoving ? 1 : 0;
    let dirX = vxScreen < -deadZone ? -1 : 1;
    let dirY = vyScreen < -deadZone ? -1 : 1;
    let walkPhase = (u.walkPhase || 0) + this._elapsedSec * 9.5;
    let idlePhase = (u.walkPhase || 0) + this._elapsedSec * 3.0;

    if (vis) {
      vis.moveBlend += ((isMoving ? 1 : 0) - vis.moveBlend) * (1 - Math.exp(-10 * dt));
      moveBlend = vis.moveBlend;

      if (vxScreen > deadZone) {
        vis.targetFlip = 1;
        vis.dirX = 1;
      } else if (vxScreen < -deadZone) {
        vis.targetFlip = -1;
        vis.dirX = -1;
      }
      if (vyScreen > deadZone) {
        vis.dirY = 1;
      } else if (vyScreen < -deadZone) {
        vis.dirY = -1;
      }
      dirX = vis.dirX;
      dirY = vis.dirY;

      vis.phase += dt * 13.5;
      vis.idlePhase += dt * 4.2;
      if (hasSheet) {
        const walkSpeedScale = isVillagePatrol ? 1.55 : clamp((u._speed || 3.8) * 0.48, 1.48, 2.85);
        if (isMoving) vis.sheetWalkTime += dt * walkSpeedScale;
        vis.sheetIdleTime += dt * 0.92;
      }
      walkPhase = vis.phase;
      idlePhase = vis.idlePhase;

      if (moveBlend > 0.55 && !isSpawning) {
        vis.dustTimer += dt * (u._speed || 1.8);
        if (vis.dustTimer >= 0.38) {
          vis.dustTimer -= 0.38;
          const heelDir = dirX >= 0 ? -1 : 1;
          for (let d = 0; d < 2; d++) {
            this._unitParticles.push({
              kind: 'dustMote',
              wx: pos.wx + heelDir * (4 + d * 4),
              wy: pos.wy + 1 - d * 1.5,
              vx: heelDir * (14 + d * 8),
              vy: -6 - d * 4,
              r: 2.2 + d * 0.9,
              color: d === 0 ? '#e2e8f0' : '#d9f99d',
              t: 0,
              dur: 0.34,
            });
          }
        }
      }
    }

    const flipSign = dirX >= 0 ? 1 : -1;
    // 永久断根：全部 15 个可移动角色统一走四方向(SE/SW/NE/NW)真动作表，彻底禁用任何水平镜像翻面与假上下蹦跶！
    const bobY = 0;
    const tilt = 0;

    // 3. 大招释放（前 0.55 段轻微浮空 + 脚下两层反向旋转全息光环 + 冲击环）
    let ultLiftY = 0;
    const ultFlash = clamp(u.skillCastFlash || 0, 0, 1);
    if (ultFlash > 0.02) {
      const sProg = 1 - ultFlash;
      if (sProg < 0.55) {
        ultLiftY = Math.sin(clamp(sProg / 0.55, 0, 1) * Math.PI) * 15;
      }
      const ultCol = u.isBoss ? '#f43f5e' : roleColor;
      ctx.save();
      // 外层顺时针刻度全息环
      const ringRx1 = shadowRx * 1.55;
      const ringRy1 = shadowRy * 1.55;
      const rot1 = this._elapsedSec * 5.2;
      ctx.strokeStyle = ultCol;
      ctx.globalAlpha = 0.78 * ultFlash;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy + 2, ringRx1, ringRy1, 0, rot1, rot1 + Math.PI * 2);
      ctx.stroke();

      // 内层逆时针发光弧段
      const ringRx2 = shadowRx * 1.12;
      const ringRy2 = shadowRy * 1.12;
      const rot2 = -this._elapsedSec * 5.2;
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.85 * ultFlash;
      ctx.lineWidth = 2.0;
      for (let arcIdx = 0; arcIdx < 2; arcIdx++) {
        const aStart = rot2 + arcIdx * Math.PI;
        ctx.beginPath();
        ctx.ellipse(pos.wx, pos.wy + 2, ringRx2, ringRy2, 0, aStart, aStart + 1.45);
        ctx.stroke();
      }

      // sProg >= 0.45 外扩能量冲击环
      if (sProg >= 0.45) {
        const waveP = clamp((sProg - 0.45) / 0.55, 0, 1);
        const wRx = shadowRx * (1.2 + waveP * 1.55);
        const wRy = shadowRy * (1.2 + waveP * 1.55);
        ctx.strokeStyle = ultCol;
        ctx.globalAlpha = (1 - waveP) * 0.82;
        ctx.lineWidth = 3.2 * (1 - waveP * 0.5);
        ctx.beginPath();
        ctx.ellipse(pos.wx, pos.wy + 2, wRx, wRy, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 狂暴/治疗瞬间反馈柔光
    if ((u.rageTimer || 0) > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(217, 70, 239, 0.22)';
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy + 1, shadowRx * 1.15, shadowRy * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. 三段式攻击过渡动画（全角色依靠真实 3D/多帧动作表挥武器，仅加轻微冲量与刀光/枪口闪光）
    let atkOffX = 0;
    let atkOffY = 0;
    let atkRot = 0;
    let slashFx = null;
    let muzzleFx = null;
    const isBuilderWorking = Boolean(u.isBuilder && u.isWorking);
    const atk = clamp(u.attackAnim || 0, 0, 1);
    if (atk > 0.02 && !isBuilderWorking) {
      const prog = 1 - atk;
      const isRanged = (u._range ?? 0.95) >= 1.8;
      const bodyAmp = 0.24;
      if (!isRanged) {
        // 近战三段式：0.00~0.30 后拉蓄力 -> 0.30~0.68 前冲斩击+亮光弧 -> 0.68~1.00 平稳收回
        if (prog < 0.30) {
          const p1 = prog / 0.30;
          const s1 = Math.sin(p1 * Math.PI * 0.5);
          atkOffX = -flipSign * 4.5 * s1 * bodyAmp;
          atkRot = -flipSign * 0.06 * s1 * bodyAmp;
        } else if (prog < 0.68) {
          const p2 = (prog - 0.30) / 0.38;
          const s2 = Math.sin(p2 * Math.PI);
          atkOffX = flipSign * 10 * s2 * bodyAmp;
          atkOffY = -3.2 * s2 * bodyAmp;
          atkRot = flipSign * 0.08 * s2 * bodyAmp;
          slashFx = { p2, alpha: Math.sin(p2 * Math.PI) };
        } else {
          const p3 = (prog - 0.68) / 0.32;
          const damp = 1 - p3;
          atkOffX = flipSign * 1.2 * Math.sin(damp * Math.PI * 0.5) * bodyAmp;
          atkRot = flipSign * 0.015 * damp * bodyAmp;
        }
      } else {
        // 远程三段式：0.00~0.28 抬手瞄准 -> 0.28~0.58 开火闪光+后坐力 -> 0.58~1.00 回正
        if (prog < 0.28) {
          const p1 = prog / 0.28;
          atkOffY = -1.6 * p1 * bodyAmp;
          atkRot = flipSign * 0.03 * p1 * bodyAmp;
        } else if (prog < 0.58) {
          const p2 = (prog - 0.28) / 0.30;
          const s2 = Math.sin(p2 * Math.PI);
          atkOffX = -flipSign * 4.5 * s2 * bodyAmp;
          atkOffY = -1.6 * (1 - p2) * bodyAmp;
          atkRot = -flipSign * 0.05 * s2 * bodyAmp;
          muzzleFx = { s2 };
        } else {
          const p3 = (prog - 0.58) / 0.42;
          const damp = 1 - p3;
          atkOffX = -flipSign * 0.8 * damp * bodyAmp;
          atkRot = -flipSign * 0.01 * damp * bodyAmp;
        }
      }
    }

    // 主城点击跳起抛物线 + 落地小压扁
    let tapJumpY = 0;
    let tapSquash = 0;
    if ((u._tapJumpDur || 0) > 0 && (u._tapJumpTimer || 0) > 0) {
      const jp = 1 - clamp(u._tapJumpTimer / u._tapJumpDur, 0, 1);
      if (jp < 0.78) {
        tapJumpY = Math.sin((jp / 0.78) * Math.PI) * 14;
      } else {
        tapSquash = Math.sin(((jp - 0.78) / 0.22) * Math.PI) * 0.18;
      }
    }

    // 受击闪白与微抖打击感
    const unitHitFlash = clamp(u.hitFlash || 0, 0, 1);
    const hitShakeX = unitHitFlash > 0.05 ? Math.sin(this._elapsedSec * 95) * 2.2 * unitHitFlash : 0;

    const totalSquash = landSquash + tapSquash;
    // 严禁对单位施加负 scaleX 纸片翻面！
    const scaleX = 1 + totalSquash;
    const scaleY = 1 / (1 + totalSquash);
    const drawBaseX = pos.wx + atkOffX + hitShakeX;
    const drawBaseY = pos.wy + bobY + atkOffY - dropOffsetY - ultLiftY - tapJumpY;

    ctx.save();
    ctx.translate(drawBaseX, drawBaseY);
    ctx.rotate(tilt + atkRot);
    ctx.scale(scaleX, scaleY);

    if (u.isClone) ctx.globalAlpha = 0.72;
    if (hasSheet) {
      const m = sheet.meta;
      const dirKey = dirX >= 0 ? (dirY >= 0 ? 'SE' : 'NE') : (dirY >= 0 ? 'SW' : 'NW');
      const actionKey = (atk > 0.02 || isBuilderWorking) ? 'attack' : (isMoving ? 'walk' : 'idle');
      const clip = m.clips[`${actionKey}_${dirKey}`] || m.clips[`walk_${dirKey}`] || m.clips[`idle_${dirKey}`];
      const frames = Math.max(1, clip?.frames || 1);
      let frameIdx = 0;
      if (isBuilderWorking) {
        // 建筑工人工地持续挥锤敲打（真实 3D 挥锤循环，非歪身假敲打）
        frameIdx = Math.floor((this._elapsedSec * 2.15 + (u.walkPhase || 0)) * frames) % frames;
      } else if (actionKey === 'attack') {
        frameIdx = Math.min(frames - 1, Math.floor(clamp(1 - atk, 0, 0.999) * frames));
      } else if (actionKey === 'walk') {
        const wt = vis ? vis.sheetWalkTime : this._elapsedSec;
        frameIdx = Math.floor(wt * frames) % frames;
      } else {
        const it = vis ? vis.sheetIdleTime : this._elapsedSec * 0.5;
        frameIdx = Math.floor(it * frames) % frames;
      }
      const cw = m.cellWidth || 224;
      const ch = m.cellHeight || 224;
      const sx = frameIdx * cw;
      const sy = (clip?.row || 0) * ch;
      const fillRatio = clamp(Number(m.fillRatio) || 0.78, 0.45, 0.98);
      const sheetAnchorY = clamp(Number(m.anchorY) || 0.88, 0.65, 0.98);
      const cellDrawH = drawH / fillRatio;
      const cellDrawW = cellDrawH * (cw / Math.max(1, ch));
      ctx.drawImage(sheet.img, sx, sy, cw, ch, -cellDrawW * 0.5, -cellDrawH * sheetAnchorY, cellDrawW, cellDrawH);
      if (unitHitFlash > 0.08) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55 * unitHitFlash;
        ctx.drawImage(sheet.img, sx, sy, cw, ch, -cellDrawW * 0.5, -cellDrawH * sheetAnchorY, cellDrawW, cellDrawH);
      } else if ((ultFlash > 0.15 && (1 - ultFlash) >= 0.45) || (u.healFlash || 0) > 0.15) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.28;
        ctx.drawImage(sheet.img, sx, sy, cw, ch, -cellDrawW * 0.5, -cellDrawH * sheetAnchorY, cellDrawW, cellDrawH);
      }
    } else if (res?.ok && res.img) {
      ctx.drawImage(res.img, -drawW * 0.5, -drawH * anchorY, drawW, drawH);
      if (unitHitFlash > 0.08) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.65 * unitHitFlash;
        ctx.drawImage(res.img, -drawW * 0.5, -drawH * anchorY, drawW, drawH);
      } else if ((ultFlash > 0.15 && (1 - ultFlash) >= 0.45) || (u.healFlash || 0) > 0.15) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.28;
        ctx.drawImage(res.img, -drawW * 0.5, -drawH * anchorY, drawW, drawH);
      }
    }
    ctx.restore();

    // 近战双层武器亮光弧
    if (slashFx) {
      const arcCx = drawBaseX + flipSign * drawW * 0.14;
      const arcCy = drawBaseY - drawH * 0.45;
      const arcR = Math.max(16, drawW * 0.56);
      const sweep = slashFx.p2;
      const startA = flipSign >= 0 ? -1.15 + sweep * 0.65 : Math.PI + 1.15 - sweep * 0.65;
      const endA = flipSign >= 0 ? startA + 1.25 : startA - 1.25;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = roleColor;
      ctx.globalAlpha = 0.70 * slashFx.alpha;
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.arc(arcCx, arcCy, arcR, startA, endA, flipSign < 0);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.92 * slashFx.alpha;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(arcCx, arcCy, arcR, startA, endA, flipSign < 0);
      ctx.stroke();
      ctx.restore();
    }

    // 远程枪口/弓尖星芒闪光
    if (muzzleFx) {
      const mx = drawBaseX + flipSign * drawW * 0.36;
      const my = drawBaseY - drawH * 0.52;
      const mr = (6 + 8 * muzzleFx.s2) * pScale;
      const outerCol = u.heroId === 'jinx' || u.team === 'enemy' ? '#fb7185' : '#22d3ee';
      ctx.save();
      const grad = ctx.createRadialGradient(mx, my, 1, mx, my, mr * 1.45);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, outerCol);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalAlpha = 0.88 * muzzleFx.s2;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(mx, my, mr * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // 星芒十字
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(mx - mr, my);
      ctx.lineTo(mx + mr, my);
      ctx.moveTo(mx, my - mr * 0.85);
      ctx.lineTo(mx, my + mr * 0.85);
      ctx.stroke();
      ctx.restore();
    }

    // 眩晕标志
    if ((u.stunTimer || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(drawBaseX, drawBaseY - drawH * anchorY - 4, 12, 4.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 头顶血条 / 名字标（R1 同步微缩规范）
    if (!isVillagePatrol) {
      const topY = drawBaseY - drawH * anchorY - 6;
      if (u.isHero) {
        const hpCol = u.team === 'enemy' ? '#f43f5e' : '#22c55e';
        const manaRatio = u.maxMana > 0 ? (u.mana || 0) / u.maxMana : null;
        const shieldRatio = u.maxHp > 0 ? (u.shield || 0) / u.maxHp : 0;
        this._drawHpBar(ctx, drawBaseX, topY, 32, u.hp / Math.max(1, u.maxHp), hpCol, manaRatio, shieldRatio);
        const stars = '★'.repeat(clamp(u.star || 1, 1, 3));
        ctx.save();
        ctx.font = '800 9px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeText(stars, drawBaseX, topY - 3);
        ctx.fillStyle = '#fde047';
        ctx.fillText(stars, drawBaseX, topY - 3);
        ctx.restore();
      } else if (u.isBoss) {
        const fullBossName = u.name || '熔核首领';
        if (this._bossHudOverlays) {
          this._bossHudOverlays.push({
            x: drawBaseX,
            topY,
            hpRatio: u.hp / Math.max(1, u.maxHp),
            label: `BOSS · ${fullBossName}`,
          });
        } else {
          this._drawHpBar(ctx, drawBaseX, topY - 4, 54, u.hp / Math.max(1, u.maxHp), '#dc2626');
          this._drawBossPill(ctx, drawBaseX, topY - 17, `BOSS · ${fullBossName}`);
        }
      } else if (u.isMonster) {
        const mBarW = u.monsterId === 'scout' ? 18 : 24;
        this._drawHpBar(ctx, drawBaseX, topY, mBarW, u.hp / Math.max(1, u.maxHp), '#f97316');
      } else if (u.hp < u.maxHp) {
        this._drawHpBar(ctx, drawBaseX, topY + 1, 22, u.hp / Math.max(1, u.maxHp), u.team === 'enemy' ? '#f43f5e' : '#22c55e');
      }
    } else if (u.isHero && u.name) {
      // 主城平时彻底去掉英雄头顶常驻白底大名牌！仅点中互动时简洁弹出名字与气泡
      if (u._bubbleText && (u._bubbleTimer || 0) > 0) {
        const topY = drawBaseY - drawH * anchorY - 8;
        this._drawSmallPill(ctx, drawBaseX, topY, u.name, roleColor);
        this._drawHeroSpeechBubble(ctx, drawBaseX, topY - 10, u._bubbleText, u._bubbleTimer, u._bubbleDur || 2.4);
      }

      // 缓存主城英雄屏幕点击命中区
      const tl = this.worldToScreen(drawBaseX - drawW * 0.45, drawBaseY - drawH * anchorY - 6);
      const br = this.worldToScreen(drawBaseX + drawW * 0.45, drawBaseY + 6);
      this._villageHeroHitboxes.push({
        uid: u._uid || u.id,
        heroId: u.heroId,
        left: tl.sx - 6,
        top: tl.sy - 6,
        right: br.sx + 6,
        bottom: br.sy + 6,
      });
    }
  }

  // 建筑工人小屋 × 迷你建筑工人真实联动：遇袭回小屋避险，施工站左下前侧正面挥锤，空闲防穿模巡逻
  _updateAndDrawBuilders(ctx, dt, allBuildings, dragMove, nowMs, drawItems, introRaid = null, isSpotClear = null) {
    const huts = allBuildings.filter((b) => b.type === 'builderhut' && b.status !== 'building');
    if (huts.length === 0) {
      this._builders.clear();
      return;
    }

    const busyBuildings = allBuildings.filter(
      (b) => (b.status === 'building' || b.status === 'upgrading') && (b.finishAt || 0) > nowMs
    );
    const raidThreatActive = Boolean(
      introRaid &&
      introRaid.state &&
      introRaid.state !== 'won' &&
      Array.isArray(introRaid.enemies) &&
      introRaid.enemies.some((e) => e.hp > 0)
    );
    const clearCheck = typeof isSpotClear === 'function' ? isSpotClear : () => true;

    const activeHutIds = new Set(huts.map((h) => h.id));
    for (const oldKey of this._builders.keys()) {
      if (!activeHutIds.has(oldKey)) this._builders.delete(oldKey);
    }

    huts.forEach((hut, idx) => {
      const isHutDragged = Boolean(dragMove && dragMove.buildingId === hut.id);
      const hx = (isHutDragged ? dragMove.gx : hut.x) + 0.95;
      const hy = (isHutDragged ? dragMove.gy : hut.y) + 2.28;
      const homeX = clamp(hx, 1.0, GRID_SIZE - 1.0);
      const homeY = clamp(hy, 1.0, GRID_SIZE - 1.0);

      let bld = this._builders.get(hut.id);
      if (!bld) {
        bld = {
          hutId: hut.id,
          gx: homeX,
          gy: homeY,
          tx: homeX,
          ty: homeY,
          facing: 0.65,
          state: 'idle', // 'idle' | 'wander' | 'toSite' | 'working' | 'returning'
          waitTimer: 0.6 + idx * 0.5,
          sparkTimer: 0,
          targetBid: null,
        };
        this._builders.set(hut.id, bld);
      }

      const assigned = busyBuildings[idx] || null;
      if (assigned) {
        const isTargetDragged = Boolean(dragMove && dragMove.buildingId === assigned.id);
        const ax = isTargetDragged ? dragMove.gx : assigned.x;
        const ay = isTargetDragged ? dragMove.gy : assigned.y;
        const sz = assigned.size || BUILDINGS[assigned.type]?.size || 2;
        // 优先站在建筑左下前侧，且自动避开前方会被其他建筑/工人小屋屋顶遮挡的位置，确保正面挥锤 100% 清晰可见！
        const candidates = [
          { x: ax + 0.14, y: ay + sz + 0.26, faceX: ax + sz * 0.86, faceY: ay + sz * 0.92, sx: ax + sz * 0.36, sy: ay + sz * 0.88 },
          { x: ax + sz * 0.62, y: ay + sz + 0.30, faceX: ax + sz * 1.15, faceY: ay + sz * 0.85, sx: ax + sz * 0.68, sy: ay + sz * 0.92 },
          { x: ax - 0.28, y: ay + sz * 0.78, faceX: ax + sz * 0.55, faceY: ay + sz * 0.78, sx: ax + 0.12, sy: ay + sz * 0.72 },
          { x: ax + sz + 0.26, y: ay + sz * 0.65, faceX: ax + sz * 0.45, faceY: ay + sz * 0.95, sx: ax + sz - 0.10, sy: ay + sz * 0.65 },
        ];
        const isUnobstructedWorkSpot = (cx, cy) => {
          if (cx < 0.9 || cx > GRID_SIZE - 0.9 || cy < 0.9 || cy > GRID_SIZE - 0.9) return false;
          for (const ob of allBuildings) {
            if (ob.id === assigned.id) continue;
            const osz = ob.size || BUILDINGS[ob.type]?.size || 2;
            const obx = dragMove && dragMove.buildingId === ob.id ? dragMove.gx : ob.x;
            const oby = dragMove && dragMove.buildingId === ob.id ? dragMove.gy : ob.y;
            if (cx >= obx - 0.55 && cx <= obx + osz + 0.55 && cy >= oby - 0.55 && cy <= oby + osz + 0.55) return false;
            const obDepth = obx + oby + osz * 0.9;
            const myDepth = cx + cy + 0.36;
            const dIsoX = Math.abs(((obx + osz * 0.5) - (oby + osz * 0.5)) - (cx - cy));
            if (obDepth > myDepth - 0.3 && obDepth < myDepth + 4.0 && dIsoX < osz * 0.95 + 0.65) return false;
          }
          return true;
        };
        const chosen = candidates.find((c) => isUnobstructedWorkSpot(c.x, c.y)) || candidates[0];
        const workX = clamp(chosen.x, 0.8, GRID_SIZE - 0.8);
        const workY = clamp(chosen.y, 0.8, GRID_SIZE - 0.8);
        const strikeGx = chosen.sx;
        const strikeGy = chosen.sy;
        bld.targetBid = assigned.id;

        const dx = workX - bld.gx;
        const dy = workY - bld.gy;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.16) {
          const step = Math.min(dist, 6.2 * dt);
          bld.gx += (dx / dist) * step;
          bld.gy += (dy / dist) * step;
          bld.facing = Math.atan2(dy, dx);
          bld.state = 'toSite';
        } else {
          bld.gx = workX;
          bld.gy = workY;
          bld.facing = Math.atan2(chosen.faceY - bld.gy, chosen.faceX - bld.gx);
          bld.state = 'working';
          bld.sparkTimer += dt;
          if (bld.sparkTimer >= 0.15) {
            bld.sparkTimer = 0;
            const wp = gridToWorld(strikeGx, strikeGy);
            for (let k = 0; k < 4; k++) {
              this._droneSparks.push({
                wx: wp.wx + (Math.random() - 0.5) * 10,
                wy: wp.wy - 14,
                vx: (Math.random() - 0.5) * 58,
                vy: -34 - Math.random() * 48,
                r: 2.0 + Math.random() * 1.3,
                color: k === 0 ? '#ffffff' : k === 1 ? '#fef08a' : k === 2 ? '#fbbf24' : '#fb923c',
                t: 0,
                dur: 0.46,
              });
            }
          }
        }
      } else if (raidThreatActive) {
        // 第 1 幕敌怪来袭时，闲逛工人立刻小跑退回工人小屋门口待命
        bld.targetBid = null;
        const dx = homeX - bld.gx;
        const dy = homeY - bld.gy;
        const dist = Math.hypot(dx, dy);
        if (dist <= 0.14) {
          bld.gx = homeX;
          bld.gy = homeY;
          bld.state = 'idle';
          bld.facing = 0.55;
        } else {
          const step = Math.min(dist, 5.2 * dt);
          bld.gx += (dx / dist) * step;
          bld.gy += (dy / dist) * step;
          bld.facing = Math.atan2(dy, dx);
          bld.state = 'returning';
        }
      } else {
        // 完工后跑回自家小屋，平时在小屋前院防穿模巡逻
        if (bld.targetBid) {
          bld.targetBid = null;
          bld.state = 'returning';
          bld.tx = homeX;
          bld.ty = homeY;
        }
        if (bld.state === 'returning') {
          const dx = homeX - bld.gx;
          const dy = homeY - bld.gy;
          const dist = Math.hypot(dx, dy);
          if (dist <= 0.15) {
            bld.gx = homeX;
            bld.gy = homeY;
            bld.state = 'idle';
            bld.waitTimer = 1.6 + Math.random() * 1.5;
          } else {
            const step = Math.min(dist, 5.0 * dt);
            bld.gx += (dx / dist) * step;
            bld.gy += (dy / dist) * step;
            bld.facing = Math.atan2(dy, dx);
          }
        } else if (bld.state === 'wander') {
          if (!clearCheck(bld.tx, bld.ty)) {
            bld.state = 'idle';
            bld.waitTimer = 0.4;
          } else {
            const dx = bld.tx - bld.gx;
            const dy = bld.ty - bld.gy;
            const dist = Math.hypot(dx, dy);
            if (dist <= 0.1) {
              bld.gx = bld.tx;
              bld.gy = bld.ty;
              bld.state = 'idle';
              bld.waitTimer = 1.5 + Math.random() * 1.8;
            } else {
              const step = Math.min(dist, 2.2 * dt);
              const nx = bld.gx + (dx / dist) * step;
              const ny = bld.gy + (dy / dist) * step;
              if (clearCheck(nx, ny)) {
                bld.gx = nx;
                bld.gy = ny;
                bld.facing = Math.atan2(dy, dx);
              } else {
                // 遇障立即停步重选空地，绝不穿建筑/城墙/高塔盲区
                bld.state = 'idle';
                bld.waitTimer = 0.35;
              }
            }
          }
        } else {
          // 若当前站位被新建建筑覆盖，平滑移回小屋前院空地
          if (!clearCheck(bld.gx, bld.gy) && Math.hypot(homeX - bld.gx, homeY - bld.gy) > 0.25) {
            bld.gx = homeX;
            bld.gy = homeY;
          }
          bld.waitTimer -= dt;
          if (bld.waitTimer <= 0) {
            let picked = false;
            for (let attempt = 0; attempt < 10; attempt++) {
              const ang = Math.random() * Math.PI * 2;
              const rad = 0.8 + Math.random() * 1.7;
              const candX = clamp(homeX + Math.cos(ang) * rad, 1.2, GRID_SIZE - 1.2);
              const candY = clamp(homeY + Math.sin(ang) * rad, 1.2, GRID_SIZE - 1.2);
              const midX = (bld.gx + candX) * 0.5;
              const midY = (bld.gy + candY) * 0.5;
              if (clearCheck(candX, candY) && clearCheck(midX, midY)) {
                bld.tx = candX;
                bld.ty = candY;
                bld.state = 'wander';
                picked = true;
                break;
              }
            }
            if (!picked) bld.waitTimer = 1.2;
          }
        }
      }

      drawItems.push({
        depth: bld.gx + bld.gy + 0.36,
        draw: () =>
          this._drawUnitSprite(
            ctx,
            {
              id: `builder_${hut.id}`,
              isBuilder: true,
              isWorking: bld.state === 'working',
              team: 'ally',
              x: bld.gx,
              y: bld.gy,
              facing: bld.facing,
              state: bld.state === 'toSite' || bld.state === 'returning' || bld.state === 'wander' ? 'move' : 'idle',
              _speed: bld.state === 'toSite' || bld.state === 'returning' ? 3.8 : 1.4,
              walkPhase: idx * 1.4,
            },
            true,
            dt
          ),
      });
    });
  }

  // 彻底移除廉价手绘无人机，仅保留 3D 建筑工人敲锤处飞溅的暖金色火花
  _drawBuilderSparks(ctx) {
    if (!this._droneSparks.length) return;
    for (const sp of this._droneSparks) {
      const p = clamp(sp.t / Math.max(0.01, sp.dur), 0, 1);
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.wx, sp.wy, sp.r * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _sampleBarracksTroops(army) {
    const counts = {
      barbarian: Math.max(0, Math.floor(Number(army?.barbarian) || 0)),
      archer: Math.max(0, Math.floor(Number(army?.archer) || 0)),
      wallbreaker: Math.max(0, Math.floor(Number(army?.wallbreaker) || 0)),
    };
    const total = counts.barbarian + counts.archer + counts.wallbreaker;
    if (total <= 0) return [];

    const maxShow = 18;
    const result = [];
    if (total <= maxShow) {
      for (const tid of ['barbarian', 'archer', 'wallbreaker']) {
        for (let i = 0; i < counts[tid]; i++) result.push(tid);
      }
      return result;
    }

    // 超出 18 时按兵种比例抽样，确保每种有兵力的兵种至少可见 1 名
    const activeTypes = ['barbarian', 'archer', 'wallbreaker'].filter((t) => counts[t] > 0);
    const alloc = { barbarian: 0, archer: 0, wallbreaker: 0 };
    let used = 0;
    for (const tid of activeTypes) {
      alloc[tid] = 1;
      used += 1;
    }
    const remain = maxShow - used;
    if (remain > 0) {
      let extraUsed = 0;
      const fracs = [];
      for (const tid of activeTypes) {
        const exact = (counts[tid] / total) * remain;
        const whole = Math.floor(exact);
        alloc[tid] += whole;
        extraUsed += whole;
        fracs.push({ tid, frac: exact - whole });
      }
      fracs.sort((a, b) => b.frac - a.frac);
      for (let i = 0; i < remain - extraUsed; i++) {
        alloc[fracs[i % fracs.length].tid] += 1;
      }
    }
    for (const tid of ['barbarian', 'archer', 'wallbreaker']) {
      for (let i = 0; i < alloc[tid]; i++) result.push(tid);
    }
    return result;
  }

  _pushBarracksFormation(state, activeBuildings, drawItems, ctx, dt) {
    const troops = this._sampleBarracksTroops(state?.army);
    if (troops.length === 0) return;

    // 严格建筑联动：未建好赛博兵营前，草坪上绝不允许凭空出现任何小兵，更不许硬堆大本营门口！
    const anchors = activeBuildings.filter((b) => b.type === 'barracks' && b.status !== 'building');
    if (anchors.length === 0) return;

    const isTileClear = (tx, ty) => {
      if (tx < 1 || ty < 1 || tx >= GRID_SIZE - 1 || ty >= GRID_SIZE - 1) return false;
      for (const b of activeBuildings) {
        const sz = b.size || BUILDINGS[b.type]?.size || 2;
        if (tx >= b.x - 0.5 && tx < b.x + sz + 0.5 && ty >= b.y - 0.5 && ty < b.y + sz + 0.5) {
          return false;
        }
      }
      return true;
    };

    const perAnchor = Math.ceil(troops.length / anchors.length);
    let cursor = 0;

    for (const anchorB of anchors) {
      if (cursor >= troops.length) break;
      const sz = anchorB.size || BUILDINGS[anchorB.type]?.size || 2;
      const acx = anchorB.x + sz * 0.5;
      const acy = anchorB.y + sz * 0.5;

      // 在兵营/大本营旁留出 1.5~2 格通道，每名士兵独享 1 格宽敞方阵空地，绝不重叠扎堆！
      const candidates = [];
      for (let ty = anchorB.y - 4; ty <= anchorB.y + sz + 5; ty++) {
        for (let tx = anchorB.x - 4; tx <= anchorB.x + sz + 5; tx++) {
          if (!isTileClear(tx, ty)) continue;
          const dist = Math.hypot(tx + 0.5 - acx, ty + 0.5 - acy);
          if (dist < sz * 0.5 + 1.4 || dist > sz * 0.5 + 5.6) continue;
          // 优先右侧和前下方开阔草坪，留出整齐阅兵方阵感
          const score = (tx - anchorB.x) * 0.35 + (ty - anchorB.y) * 0.45 - Math.abs(dist - (sz * 0.5 + 2.8)) * 1.4;
          candidates.push({ tx, ty, score });
        }
      }
      candidates.sort((a, b) => b.score - a.score);
      if (candidates.length === 0) continue;

      // 挑选彼此间距 >= 1.25 格的整齐方阵站位，杜绝任意两人肩膀重叠
      const spaced = [];
      for (const c of candidates) {
        const px = c.tx + 0.5;
        const py = c.ty + 0.5;
        if (spaced.every((s) => Math.hypot(s.x - px, s.y - py) >= 1.25)) {
          spaced.push({ x: px, y: py });
          if (spaced.length >= perAnchor) break;
        }
      }

      const chunk = troops.slice(cursor, cursor + perAnchor);
      cursor += chunk.length;

      chunk.forEach((troopId, slotIdx) => {
        const pt = spaced[slotIdx % Math.max(1, spaced.length)] || { x: acx + 3 + slotIdx * 1.3, y: acy + 3 };
        const gx = pt.x + ((slotIdx % 2 === 0 ? -1 : 1) * 0.06);
        const gy = pt.y + ((slotIdx % 3 === 0 ? -1 : 1) * 0.05);
        const facing = 0.45 + ((slotIdx % 3) - 1) * 0.14;
        drawItems.push({
          depth: gx + gy + 0.3,
          draw: () =>
            this._drawUnitSprite(
              ctx,
              {
                id: `barracks_${anchorB.id}_${slotIdx}`,
                isHero: false,
                troopId,
                team: 'ally',
                x: gx,
                y: gy,
                facing,
                state: 'idle',
                walkPhase: slotIdx * 0.85,
              },
              true,
              dt
            ),
        });
      });
    }
  }

  _drawObstacleSprite(ctx, obs, selected = false) {
    const cfg = OBSTACLES?.[obs.kind] || { size: 1, name: '障碍物' };
    const sz = obs.size || cfg.size || 1;
    const cxGrid = obs.x + sz * 0.5;
    const cyGrid = obs.y + sz * 0.5;
    const center = gridToWorld(cxGrid, cyGrid);
    const pScale = getPerspectiveScale(cxGrid, cyGrid);
    const res = this.assets?.obstacles?.[obs.kind];
    // 36×36 边缘障碍物精确比例：1×1灌木 32px，2×2花岗岩 60px、2×2赛博残骸 63px（饱满贴合 2×2 大格）
    const baseW = obs.kind === 'bush' ? 32 : obs.kind === 'rock' ? 60 : 63;
    const drawW = baseW * pScale;
    const aspect = res?.ok ? res.h / Math.max(1, res.w) : 1;
    const drawH = drawW * aspect;

    if (selected) {
      this._drawTileDiamond(ctx, obs.x, obs.y, sz, 'rgba(74, 222, 128, 0.24)', '#4ade80', 2.4);
    }

    // 贴地斜拉阴影（与背景松树同向往右下）
    this._drawUnitDirectionalShadow(ctx, center.wx, center.wy + 2, drawW * 0.42, drawW * 0.19, 0.36);

    const anchorY = obs.kind === 'ruin' ? 0.80 : 0.78;
    const drawX = center.wx - drawW * 0.5;
    const drawY = center.wy - drawH * anchorY;
    if (res?.ok && res.img) {
      ctx.drawImage(res.img, drawX, drawY, drawW, drawH);
    }

    // 缓存屏幕命中盒
    const tl = this.worldToScreen(drawX + drawW * 0.08, drawY + drawH * 0.10);
    const br = this.worldToScreen(drawX + drawW * 0.92, drawY + drawH * 0.92);
    this._obstacleScreenRects.set(obs.id, {
      left: tl.sx,
      top: tl.sy,
      right: br.sx,
      bottom: br.sy,
      width: Math.max(1, br.sx - tl.sx),
      height: Math.max(1, br.sy - tl.sy),
    });
  }

  // ==================== 4. 主城渲染 renderVillage ====================

  renderVillage(state, viewCtx = {}) {
    const dt = this._stepFrameClock();
    const ctx = this.ctx;
    const nowMs = viewCtx.nowMs || Date.now();
    this._collectBubbles = [];
    this._buildingScreenRects.clear();
    this._obstacleScreenRects.clear();
    this._villageHeroHitboxes = [];

    this._beginWorldPass(ctx);
    this._drawBaseMap(ctx, false);

    const dragMove = viewCtx.dragMove || null;
    const hiddenMoveId = dragMove ? dragMove.buildingId : (viewCtx.isMoving ? viewCtx.movingBuildingId : null);

    // 仅在建造/移动/直接拖拽预览模式才显露柔和的 45° 菱形草坪可建格
    const showGrid = Boolean(viewCtx.isPlacing || viewCtx.isMoving || dragMove);
    if (showGrid) {
      this._drawDiamondGrid(ctx, 0.34);
    }

    const buildings = state?.buildings || [];
    const activeBuildings = buildings.filter((b) => b.id !== hiddenMoveId);

    // 相邻赛博城墙激光连接
    this._drawWallLinks(ctx, activeBuildings);

    // 汇总按纵深排序的绘制队列（建筑 + 草坪边缘障碍物 + 主城巡逻英雄 + 兵营草坪列阵士兵 + 开场遇袭侦察怪）
    const drawItems = [];
    const introRaid = viewCtx.introRaid || null;

    // 草坪边缘可清理障碍物
    for (const obs of state?.obstacles || []) {
      const osz = obs.size || OBSTACLES?.[obs.kind]?.size || 1;
      drawItems.push({
        depth: obs.x + obs.y + osz * 0.85,
        draw: () => this._drawObstacleSprite(ctx, obs, viewCtx.selectedObstacleId === obs.id && !showGrid),
      });
    }

    for (const b of activeBuildings) {
      const sz = BUILDINGS[b.type]?.size || 2;
      const busy = (b.status === 'building' || b.status === 'upgrading') && (b.finishAt || 0) > nowMs;
      let busyInfo = null;
      if (busy) {
        const totalMs = Math.max(1000, (b.buildDurationSec || 1) * 1000);
        const remSec = Math.max(1, Math.ceil((b.finishAt - nowMs) / 1000));
        const pct = clamp(1 - (b.finishAt - nowMs) / totalMs, 0.05, 1);
        busyInfo = {
          kind: b.status,
          pct,
          label: remSec >= 60 ? `${Math.ceil(remSec / 60)}分` : `${remSec}秒`,
        };
      }
      const raidRecoil = introRaid?.cannonRecoils?.[b.id] || 0;
      const raidMuzzle = introRaid?.cannonMuzzles?.[b.id] || 0;
      const raidAim = introRaid?.cannonAngles?.[b.id];
      const raidFx = raidRecoil > 0.01 || raidMuzzle > 0.01 ? { recoil: raidRecoil, muzzleFlash: raidMuzzle, flash: 0 } : null;
      drawItems.push({
        depth: b.x + b.y + sz * 0.9,
        draw: () =>
          this._drawBuildingSprite(ctx, b, {
            selected: viewCtx.selectedId === b.id && !showGrid,
            isBusy: busy,
            busyInfo,
            fxState: raidFx,
            aimAngle: typeof raidAim === 'number' ? raidAim : null,
            recordHitbox: true,
          }),
      });
    }

    // 第 1~2 幕主城实时遇袭侦察小怪（与建筑、波比完全按纵深融合渲染）
    if (introRaid && Array.isArray(introRaid.enemies)) {
      // 柔和的来袭方向警示箭（仅在敌军逼近/待命阶段显示）
      if (introRaid.showWarningArrows && introRaid.enemies.length > 0) {
        const th = activeBuildings.find((b) => b.type === 'townhall');
        const defMid = Math.floor((GRID_SIZE - 3) / 2);
        const thPt = gridToWorld((th?.x ?? defMid) + 1.5, (th?.y ?? defMid) + 1.5);
        const lead = introRaid.enemies[0];
        const ePt = gridToWorld(lead.x, lead.y);
        const pulse = 0.45 + 0.35 * Math.sin(this._elapsedSec * 7);
        ctx.save();
        ctx.strokeStyle = `rgba(239, 68, 68, ${pulse.toFixed(3)})`;
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 9]);
        ctx.lineDashOffset = -this._elapsedSec * 46;
        ctx.beginPath();
        ctx.moveTo(ePt.wx, ePt.wy - 4);
        ctx.lineTo(thPt.wx + (ePt.wx - thPt.wx) * 0.25, thPt.wy + (ePt.wy - thPt.wy) * 0.25);
        ctx.stroke();
        ctx.restore();
      }
      for (const en of introRaid.enemies) {
        if (en.hp <= 0) continue;
        drawItems.push({
          depth: en.x + en.y + 0.42,
          draw: () => this._drawUnitSprite(ctx, en, false, dt),
        });
      }
    }

    // 主城巡逻英雄状态机：walk（慢走带微尘） -> idle（停步喘气） -> look（环顾转身） -> 再走
    const squadIds = Array.isArray(state?.heroSquad) ? state.heroSquad.slice(0, 3) : [];
    const bench = Array.isArray(state?.heroBench) ? state.heroBench : [];
    const activeHeroUids = new Set(squadIds);
    for (const oldUid of this._villageHeroes.keys()) {
      if (!activeHeroUids.has(oldUid)) this._villageHeroes.delete(oldUid);
    }

    const TALL_BLD_TYPES = new Set(['archertower', 'wizardtower', 'townhall', 'lab', 'tavern']);
    const activeObstacles = Array.isArray(state?.obstacles) ? state.obstacles : [];
    const isSpotClearOfBuildings = (gx, gy) => {
      if (gx < 1.3 || gx > GRID_SIZE - 1.3 || gy < 1.3 || gy > GRID_SIZE - 1.3) return false;
      for (const b of activeBuildings) {
        const sz = b.size || BUILDINGS[b.type]?.size || 2;
        if (b.type === 'wall') {
          if (gx >= b.x - 0.62 && gx <= b.x + sz + 0.62 && gy >= b.y - 0.62 && gy <= b.y + sz + 0.62) {
            return false;
          }
        } else if (TALL_BLD_TYPES.has(b.type)) {
          // 严格避开高塔/大本营占格及其背后 1 格视觉盲区（等距视角中背后即 gx/gy 更小的左上区域）
          if (gx >= b.x - 1.32 && gx <= b.x + sz + 0.66 && gy >= b.y - 1.32 && gy <= b.y + sz + 0.66) {
            return false;
          }
        } else {
          if (gx >= b.x - 0.74 && gx <= b.x + sz + 0.74 && gy >= b.y - 0.74 && gy <= b.y + sz + 0.74) {
            return false;
          }
        }
      }
      for (const obs of activeObstacles) {
        const osz = obs.size || OBSTACLES?.[obs.kind]?.size || 1;
        if (gx >= obs.x - 0.52 && gx <= obs.x + osz + 0.52 && gy >= obs.y - 0.52 && gy <= obs.y + osz + 0.52) {
          return false;
        }
      }
      return true;
    };

    const isSegmentClear = (x0, y0, x1, y1) => {
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        if (!isSpotClearOfBuildings(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
      }
      return true;
    };

    const tavernB = activeBuildings.find((b) => b.type === 'tavern' && b.status !== 'building');
    const heroHomeX = tavernB ? tavernB.x + 1.0 : GRID_SIZE * 0.5;
    const heroHomeY = tavernB ? tavernB.y + 1.0 : GRID_SIZE * 0.5;
    const patrolAnchors = tavernB
      ? [
          { x: heroHomeX + 2.4, y: heroHomeY + 1.4 },
          { x: heroHomeX - 2.4, y: heroHomeY + 1.8 },
          { x: heroHomeX + 0.6, y: heroHomeY + 2.8 },
          { x: heroHomeX + 2.6, y: heroHomeY - 1.6 },
          { x: heroHomeX - 2.6, y: heroHomeY - 1.2 },
          { x: heroHomeX, y: heroHomeY - 2.6 },
        ]
      : [
          { x: heroHomeX - 3.6, y: heroHomeY + 4.4 },
          { x: heroHomeX + 1.8, y: heroHomeY + 4.6 },
          { x: heroHomeX + 5.2, y: heroHomeY + 2.4 },
          { x: heroHomeX - 0.8, y: heroHomeY + 5.6 },
          { x: heroHomeX + 4.2, y: heroHomeY - 2.6 },
          { x: heroHomeX - 5.2, y: heroHomeY + 2.0 },
        ];

    const findBestClearAnchor = (preferX, preferY, idx) => {
      if (isSpotClearOfBuildings(preferX, preferY)) return { x: preferX, y: preferY };
      for (let i = 0; i < patrolAnchors.length; i++) {
        const cand = patrolAnchors[(idx + i) % patrolAnchors.length];
        if (isSpotClearOfBuildings(cand.x, cand.y)) return { x: cand.x, y: cand.y };
      }
      for (let r = 1; r <= 7; r++) {
        for (let a = 0; a < 12; a++) {
          const ang = (Math.PI * 2 * a) / 12;
          const cx = clamp(preferX + Math.cos(ang) * r, 1.3, GRID_SIZE - 1.3);
          const cy = clamp(preferY + Math.sin(ang) * r, 1.3, GRID_SIZE - 1.3);
          if (isSpotClearOfBuildings(cx, cy)) return { x: cx, y: cy };
        }
      }
      return { x: 4.5 + idx * 4.0, y: 16.2 };
    };

    const pickNextWalkTarget = (vh) => {
      for (let k = 0; k < 16; k++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 1.6 + Math.random() * 2.4;
        const tx = clamp(vh.anchorX + Math.cos(ang) * dist, 1.4, GRID_SIZE - 1.4);
        const ty = clamp(vh.anchorY + Math.sin(ang) * dist, 1.4, GRID_SIZE - 1.4);
        if (isSpotClearOfBuildings(tx, ty) && isSegmentClear(vh.gx, vh.gy, tx, ty)) {
          vh.targetGx = tx;
          vh.targetGy = ty;
          return;
        }
      }
      vh.targetGx = vh.anchorX;
      vh.targetGy = vh.anchorY;
    };

    squadIds.forEach((uid, idx) => {
      const hero = bench.find((h) => h.uid === uid);
      if (!hero || !HEROES[hero.heroId]) return;

      let vh = this._villageHeroes.get(uid);
      if (!vh) {
        const initAnchor = findBestClearAnchor(patrolAnchors[idx % patrolAnchors.length].x, patrolAnchors[idx % patrolAnchors.length].y, idx);
        vh = {
          uid,
          heroId: hero.heroId,
          anchorX: initAnchor.x,
          anchorY: initAnchor.y,
          gx: initAnchor.x,
          gy: initAnchor.y,
          targetGx: initAnchor.x,
          targetGy: initAnchor.y,
          facing: idx % 2 === 0 ? 0.35 : Math.PI - 0.35,
          state: 'idle',
          idleTimer: 0,
          idleDur: 1.4 + idx * 0.6,
          didLook: false,
          lookTimer: 0,
          lookDur: 0.85,
          jumpTimer: 0,
          jumpDur: 0.48,
          bubbleTimer: 0,
          bubbleDur: 2.4,
          bubbleText: '',
          lastLineIdx: -1,
        };
        pickNextWalkTarget(vh);
        vh.state = 'walk';
        this._villageHeroes.set(uid, vh);
      }
      vh.heroId = hero.heroId;

      // 若原站位/锚点落入建筑、城墙或高塔背后盲区，立刻重寻安全空地绝不穿模
      if (!isSpotClearOfBuildings(vh.anchorX, vh.anchorY)) {
        const nextAnchor = findBestClearAnchor(vh.gx, vh.gy, idx);
        vh.anchorX = nextAnchor.x;
        vh.anchorY = nextAnchor.y;
      }
      if (!isSpotClearOfBuildings(vh.gx, vh.gy)) {
        const escapePt = findBestClearAnchor(vh.gx, vh.gy, idx);
        vh.gx = escapePt.x;
        vh.gy = escapePt.y;
        vh.anchorX = escapePt.x;
        vh.anchorY = escapePt.y;
        vh.targetGx = escapePt.x;
        vh.targetGy = escapePt.y;
        vh.state = 'idle';
        vh.idleTimer = 0;
      }

      if (vh.state === 'walk') {
        if (!isSpotClearOfBuildings(vh.targetGx, vh.targetGy)) {
          pickNextWalkTarget(vh);
        }
        const dx = vh.targetGx - vh.gx;
        const dy = vh.targetGy - vh.gy;
        const dist = Math.hypot(dx, dy);
        if (dist <= 0.06) {
          vh.gx = vh.targetGx;
          vh.gy = vh.targetGy;
          vh.state = 'idle';
          vh.idleTimer = 0;
          vh.idleDur = 1.05 + Math.random() * 0.95;
          vh.didLook = false;
        } else {
          const step = Math.min(dist, 1.72 * dt);
          const baseAng = Math.atan2(dy, dx);
          const nx = vh.gx + (dx / dist) * step;
          const ny = vh.gy + (dy / dist) * step;
          if (isSpotClearOfBuildings(nx, ny)) {
            vh.gx = nx;
            vh.gy = ny;
            vh.facing = baseAng;
          } else {
            // 每帧移动遇建筑/城墙/盲区自动切向绕行，绕不开则立刻重选空地目标
            let steered = false;
            for (const delta of [1.1, -1.1, 1.85, -1.85]) {
              const altAng = baseAng + delta;
              const ax = vh.gx + Math.cos(altAng) * step;
              const ay = vh.gy + Math.sin(altAng) * step;
              if (isSpotClearOfBuildings(ax, ay)) {
                vh.gx = ax;
                vh.gy = ay;
                vh.facing = altAng;
                steered = true;
                break;
              }
            }
            if (!steered) {
              pickNextWalkTarget(vh);
              vh.state = 'idle';
              vh.idleTimer = 0;
              vh.idleDur = 0.55;
            }
          }
        }
      } else if (vh.state === 'idle') {
        vh.idleTimer += dt;
        if (!vh.didLook && vh.idleTimer >= vh.idleDur * 0.48) {
          vh.didLook = true;
          vh.state = 'look';
          vh.lookTimer = 0;
          vh.lookDur = 0.55 + Math.random() * 0.35;
          // 顺时针或逆时针转向邻近四方向，自然环顾而不纸片翻面
          vh.facing += (Math.random() < 0.5 ? 1 : -1) * Math.PI * 0.52;
        } else if (vh.idleTimer >= vh.idleDur) {
          pickNextWalkTarget(vh);
          vh.state = 'walk';
        }
      } else if (vh.state === 'look') {
        vh.lookTimer += dt;
        if (vh.lookTimer >= vh.lookDur) {
          pickNextWalkTarget(vh);
          vh.state = 'walk';
        }
      }

      if (vh.jumpTimer > 0) vh.jumpTimer = Math.max(0, vh.jumpTimer - dt);
      if (vh.bubbleTimer > 0) vh.bubbleTimer = Math.max(0, vh.bubbleTimer - dt);

      drawItems.push({
        depth: vh.gx + vh.gy + 0.35,
        draw: () =>
          this._drawUnitSprite(
            ctx,
            {
              id: `vh_${uid}`,
              _uid: uid,
              isHero: true,
              heroId: hero.heroId,
              star: hero.star || 1,
              name: HEROES[hero.heroId].name,
              x: vh.gx,
              y: vh.gy,
              facing: vh.facing,
              state: vh.state === 'walk' ? 'move' : 'idle',
              _speed: 1.12,
              walkPhase: idx * 1.7,
              _tapJumpTimer: vh.jumpTimer,
              _tapJumpDur: vh.jumpDur,
              _bubbleText: vh.bubbleText,
              _bubbleTimer: vh.bubbleTimer,
              _bubbleDur: vh.bubbleDur,
            },
            true,
            dt
          ),
      });
    });

    // 迷你建筑工人与工人小屋真实联动（遇袭回小屋避险，施工站左下前侧正面挥锤，空闲防穿模巡逻）
    this._updateAndDrawBuilders(ctx, dt, activeBuildings, dragMove, nowMs, drawItems, introRaid, isSpotClearOfBuildings);

    // 兵营周边草坪列阵士兵（严格仅在建好兵营后现身，绝不无兵营硬堆大本营门口）
    this._pushBarracksFormation(state, activeBuildings, drawItems, ctx, dt);

    // 直接按住拖拽建筑预览（viewCtx.dragMove）或商店建造/移动按钮幽灵预览（viewCtx.ghostPos）
    if (dragMove) {
      const origB = buildings.find((x) => x.id === dragMove.buildingId);
      const dType = dragMove.type || origB?.type;
      const dSize = dragMove.size || BUILDINGS[dType]?.size || 2;
      const dLv = origB?.level || 1;
      const { gx, gy, valid } = dragMove;
      this._drawTileDiamond(
        ctx,
        gx,
        gy,
        dSize,
        valid ? 'rgba(34, 197, 94, 0.34)' : 'rgba(244, 63, 94, 0.38)',
        valid ? '#4ade80' : '#fb7185',
        2.8
      );
      drawItems.push({
        depth: gx + gy + dSize * 0.95,
        draw: () =>
          this._drawBuildingSprite(
            ctx,
            { type: dType, x: gx, y: gy, level: dLv, size: dSize },
            { isGhost: true }
          ),
      });
    } else if (showGrid && viewCtx.ghostPos) {
      const gType = viewCtx.isMoving
        ? buildings.find((x) => x.id === viewCtx.movingBuildingId)?.type
        : viewCtx.placingType;
      const gLv = viewCtx.isMoving
        ? buildings.find((x) => x.id === viewCtx.movingBuildingId)?.level || 1
        : 1;
      const gSize = BUILDINGS[gType]?.size || 2;
      const { gx, gy, valid } = viewCtx.ghostPos;
      this._drawTileDiamond(
        ctx,
        gx,
        gy,
        gSize,
        valid ? 'rgba(34, 197, 94, 0.32)' : 'rgba(244, 63, 94, 0.36)',
        valid ? '#4ade80' : '#fb7185',
        2.8
      );
      drawItems.push({
        depth: gx + gy + gSize * 0.95,
        draw: () =>
          this._drawBuildingSprite(
            ctx,
            { type: gType, x: gx, y: gy, level: gLv, size: gSize },
            { isGhost: true }
          ),
      });
    }

    drawItems.sort((a, b) => a.depth - b.depth);
    for (const item of drawItems) item.draw();

    // 奔跑与落地微尘粒子
    this._drawUnitParticles(ctx);

    // 建筑工人挥锤暖金色火花（已彻底删除廉价手绘无人机）
    this._drawBuilderSparks(ctx);

    // 可收取资源气泡（浮在建筑之上，方便直接点击收菜）
    if (!showGrid) {
      for (const b of activeBuildings) {
        if ((b.type === 'goldmine' || b.type === 'collector') && Math.floor(b.stored || 0) >= 10) {
          this._drawCollectBubble(ctx, b, nowMs);
        }
      }
    }

    // 主城完工/收菜特效 + 开场遇袭炮火弹道 + 飘字 + 晴空微尘
    if (introRaid) {
      if (introRaid.projectiles?.length) this._drawBattleProjectiles(ctx, introRaid.projectiles);
      if (introRaid.effects?.length) this._drawBattleEffects(ctx, introRaid.effects);
      if (introRaid.floatingTexts?.length) this._drawBattleFloatingTexts(ctx, introRaid.floatingTexts);
    }
    this._drawVillageEffects(ctx);
    this._drawSunMotes(ctx);

    ctx.restore();
    // 屏幕层收菜飞币动画（清脆弧线飞入右上角资源条）
    this._updateAndDrawFlyTokens(ctx, dt);
  }

  _drawVillageEffects(ctx) {
    for (const e of this._villageFx) {
      const p = clamp(e.t / e.dur, 0, 1);
      const alpha = 1 - p;
      ctx.save();
      if (e.kind === 'ring') {
        const r = 16 + e.maxR * (1 - Math.pow(1 - p, 3));
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = alpha * 0.85;
        ctx.lineWidth = 5 * (1 - p * 0.55);
        ctx.beginPath();
        ctx.ellipse(e.wx, e.wy, r, r * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.kind === 'pillar') {
        const w = 64 * (1 - p * 0.4);
        const h = 260 * (0.35 + p * 0.65);
        const grad = ctx.createLinearGradient(e.wx, e.wy, e.wx, e.wy - h);
        grad.addColorStop(0, e.gold || '#fbbf24');
        grad.addColorStop(0.45, e.color);
        grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.72;
        ctx.fillStyle = grad;
        ctx.fillRect(e.wx - w * 0.5, e.wy - h, w, h);
      } else if (e.kind === 'sparks') {
        ctx.fillStyle = e.color;
        ctx.globalAlpha = alpha;
        for (let i = 0; i < e.count; i++) {
          const ang = (Math.PI * 2 * i) / e.count + 0.3;
          const dist = (22 + (i % 3) * 24) * (1 - Math.pow(1 - p, 2));
          const px = e.wx + Math.cos(ang) * dist;
          const py = e.wy + Math.sin(ang) * dist * 0.52 - p * 26;
          ctx.beginPath();
          ctx.arc(px, py, 3.4 * (1 - p * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    for (const f of this._villageFloatTexts) {
      const p = clamp(f.t / f.dur, 0, 1);
      ctx.save();
      ctx.globalAlpha = p < 0.7 ? 1 : (1 - p) / 0.3;
      ctx.font = '800 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeText(f.text, f.wx, f.wy - p * 38);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.wx, f.wy - p * 38);
      ctx.restore();
    }
  }

  // ==================== 5. 攻城 & 守城实战渲染 renderBattle ====================

  renderBattle(snapshot, viewCtx = {}) {
    const dt = this._stepFrameClock();
    const ctx = this.ctx;
    if (!snapshot) return;

    // 帧首清理热区缓存，确保不残留主城或已摧毁建筑命中区
    this._buildingScreenRects.clear();

    // 更新建筑受击闪白与开火后坐力状态（与 battle.js 的 recoil/muzzleFlash 实时对齐）
    for (const b of snapshot.buildings || []) {
      let fx = this._buildingFxState.get(b.id);
      if (!fx) {
        fx = { lastHp: b.hp, flash: 0, recoil: 0, muzzleFlash: 0 };
        this._buildingFxState.set(b.id, fx);
      }
      if (b.hp < fx.lastHp) fx.flash = 1;
      if (fx.lastHp > 0 && b.hp <= 0 && b.type !== 'wall') {
        // v17 建筑炸毁瞬间触发短震屏
        this.triggerImpactVfx(b.type === 'townhall' ? 6.5 : 3.6, b.type === 'townhall' ? 0.30 : 0.16, false);
      }
      if ((b.recoil || 0) > fx.recoil) fx.recoil = b.recoil;
      if ((b.muzzleFlash || 0) > fx.muzzleFlash) fx.muzzleFlash = b.muzzleFlash;
      fx.lastHp = b.hp;
      fx.flash = Math.max(0, fx.flash - dt * 5.2);
      fx.recoil = Math.max(0, fx.recoil - dt * 4.5);
      fx.muzzleFlash = Math.max(0, fx.muzzleFlash - dt * 7.5);
    }

    // 捕获敌方资源建筑爆出的金币/圣水，实时飞向左上角战利品数字右侧（绝不盖住左侧数字与羁绊徽章）
    if (Array.isArray(snapshot.lootBursts) && snapshot.lootBursts.length > 0) {
      let goldTx = 178;
      let goldTy = 48;
      let elixirTx = 228;
      let elixirTy = 48;
      if (typeof document !== 'undefined') {
        const cRect = this.canvas ? this.canvas.getBoundingClientRect() : null;
        const gEl = document.getElementById('battle-loot-gold');
        const eEl = document.getElementById('battle-loot-elixir');
        if (gEl && cRect) {
          const r = mapViewportRectToStage(gEl.getBoundingClientRect(), cRect);
          if (r && r.width > 0) {
            goldTx = Math.max(150, r.right + 14);
            goldTy = r.top + r.height * 0.5;
          }
        }
        if (eEl && cRect) {
          const r = mapViewportRectToStage(eEl.getBoundingClientRect(), cRect);
          if (r && r.width > 0) {
            elixirTx = Math.max(196, r.right + 14);
            elixirTy = r.top + r.height * 0.5;
          }
        }
      }
      for (const lb of snapshot.lootBursts) {
        if (!lb || !lb.id || this._seenLootBurstIds.has(lb.id)) continue;
        this._seenLootBurstIds.add(lb.id);
        const isElixir = lb.kind === 'elixir';
        this.spawnFlyTokens(
          lb.x,
          lb.y,
          isElixir ? 'elixir' : 'gold',
          isElixir ? elixirTx : goldTx,
          isElixir ? elixirTy : goldTy,
          lb.amount >= 80 ? 5 : 3
        );
      }
      if (this._seenLootBurstIds.size > 160) this._seenLootBurstIds.clear();
    }

    const isEnemyBattle = snapshot.mode === 'attack';
    this._beginWorldPass(ctx, isEnemyBattle);
    this._drawBaseMap(ctx, isEnemyBattle);

    // 攻城禁放区淡红提示（只在玩家手里选了兵/英雄准备投放时显示，干净清晰）
    if (viewCtx.showForbidden && typeof snapshot.isForbiddenTile === 'function') {
      this._drawForbiddenZone(ctx, snapshot);
    }
    if (viewCtx.deployGuideMode && typeof snapshot.isForbiddenTile === 'function') {
      this._drawDeployGuideRings(ctx, snapshot, viewCtx.deployGuideMode);
    }

    // 选中敌方防御塔：地面绘制醒目红色射程圆（含迫击炮内圈盲区环）
    const selectedBattleB = viewCtx.selectedBattleBuildingId
      ? (snapshot.buildings || []).find((b) => b.id === viewCtx.selectedBattleBuildingId && !b.destroyed)
      : null;
    if (selectedBattleB) {
      const cfg = BUILDINGS[selectedBattleB.type];
      const sz = selectedBattleB.size || cfg?.size || 2;
      const lv = clamp(Math.floor(Number(selectedBattleB.level) || 1), 1, 5);
      const lvCfg = cfg?.levels?.find((l) => l.level === lv) || cfg?.levels?.[0];
      const cxGrid = selectedBattleB.x + sz * 0.5;
      const cyGrid = selectedBattleB.y + sz * 0.5;
      this._drawTileDiamond(ctx, selectedBattleB.x, selectedBattleB.y, sz, 'rgba(239, 68, 68, 0.22)', '#ef4444', 2.4);
      const rangeVal = selectedBattleB.range ?? lvCfg?.range ?? 0;
      const minRangeVal = selectedBattleB.minRange ?? lvCfg?.minRange ?? 0;
      if (rangeVal > 0) {
        this._drawRangeEllipse(ctx, cxGrid, cyGrid, rangeVal, 'rgba(239, 68, 68, 0.18)', '#ef4444');
        if (minRangeVal > 0) {
          this._drawRangeEllipse(ctx, cxGrid, cyGrid, minRangeVal, 'rgba(239, 68, 68, 0.10)', '#fca5a5');
        }
      }
    }

    // 街头恶魔等羁绊增益地格：柔和发光草地底纹（去掉生硬青色细线框）
    if (Array.isArray(snapshot.paintedHexes) && snapshot.paintedHexes.length > 0) {
      const pulse = 0.78 + 0.22 * Math.sin(this._elapsedSec * 3.2);
      ctx.save();
      for (const hx of snapshot.paintedHexes) {
        const gx = hx.gx ?? hx.x ?? 8;
        const gy = hx.gy ?? hx.y ?? 8;
        const p = gridToWorld(gx, gy);
        const pScale = getPerspectiveScale(gx, gy);
        const rx = 26 * pScale;
        const ry = 13 * pScale;
        const aura = ctx.createRadialGradient(p.wx, p.wy, 2, p.wx, p.wy, rx);
        aura.addColorStop(0, `rgba(103, 232, 249, ${(0.34 * pulse).toFixed(3)})`);
        aura.addColorStop(0.55, `rgba(34, 211, 238, ${(0.18 * pulse).toFixed(3)})`);
        aura.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.ellipse(p.wx, p.wy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // v17 场上持续法术圈（立体双层反向旋转赛博符文环 + 中心光晕 + 上升微粒，严格裁剪于草坪绝不穿模海崖！）
    if (Array.isArray(snapshot.spells) && snapshot.spells.length > 0) {
      ctx.save();
      const cTop = gridToWorld(0, 0);
      const cRight = gridToWorld(GRID_SIZE, 0);
      const cBot = gridToWorld(GRID_SIZE, GRID_SIZE);
      const cLeft = gridToWorld(0, GRID_SIZE);
      ctx.beginPath();
      ctx.moveTo(cTop.wx, cTop.wy);
      ctx.lineTo(cRight.wx, cRight.wy);
      ctx.lineTo(cBot.wx, cBot.wy);
      ctx.lineTo(cLeft.wx, cLeft.wy);
      ctx.closePath();
      ctx.clip();

      for (const sp of snapshot.spells) {
        const isHeal = sp.spellId === 'heal' || sp.kind === 'heal';
        const colMain = isHeal ? '#4ade80' : '#e879f9';
        const colSoft = isHeal ? 'rgba(34, 197, 94, 0.24)' : 'rgba(217, 70, 239, 0.24)';
        const ctr = gridToWorld(sp.x, sp.y);
        const radTiles = sp.radius || 3;
        const pRight = gridToWorld(sp.x + radTiles, sp.y);
        const pLeft = gridToWorld(sp.x - radTiles, sp.y);
        const rx = Math.max(46, Math.hypot(pRight.wx - pLeft.wx, pRight.wy - pLeft.wy) * 0.42);
        const ry = rx * 0.48;

        const g = ctx.createRadialGradient(ctr.wx, ctr.wy, 4, ctr.wx, ctr.wy, rx);
        g.addColorStop(0, isHeal ? 'rgba(134, 239, 172, 0.58)' : 'rgba(240, 171, 252, 0.58)');
        g.addColorStop(0.55, colSoft);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(ctr.wx, ctr.wy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // 外环顺时针高亮虚线符文
        ctx.strokeStyle = colMain;
        ctx.shadowColor = colMain;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 4.0;
        ctx.setLineDash([14, 7]);
        ctx.beginPath();
        ctx.ellipse(ctr.wx, ctr.wy, rx, ry, 0, this._elapsedSec * 1.6, this._elapsedSec * 1.6 + Math.PI * 2);
        ctx.stroke();

        // 内环逆时针高亮细环
        ctx.strokeStyle = '#ffffff';
        ctx.shadowBlur = 6;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 9]);
        ctx.beginPath();
        ctx.ellipse(ctr.wx, ctr.wy, rx * 0.72, ry * 0.72, 0, -this._elapsedSec * 2.3, -this._elapsedSec * 2.3 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.shadowBlur = 0;

        // 立体上升光柱细丝 + 能量微粒（严格裁在草坪内）
        for (let m = 0; m < 10; m++) {
          const mp = (this._elapsedSec * 0.9 + m * 0.1) % 1;
          const ang = m * 0.628 + this._elapsedSec * 1.05;
          const mx = ctr.wx + Math.cos(ang) * rx * 0.68;
          const my = ctr.wy + Math.sin(ang) * ry * 0.68 - mp * 48;
          ctx.strokeStyle = m % 2 === 0 ? '#ffffff' : colMain;
          ctx.globalAlpha = Math.sin(mp * Math.PI) * 0.72;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(mx, my + 12);
          ctx.lineTo(mx, my);
          ctx.stroke();
          ctx.fillStyle = m % 2 === 0 ? '#ffffff' : colMain;
          ctx.globalAlpha = Math.sin(mp * Math.PI) * 0.95;
          ctx.beginPath();
          ctx.arc(mx, my, 3.0 * (1 - mp * 0.3), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    // 仅在合法落兵区悬停时显示柔和绿环（绝不在城墙脚下残留突兀红圆圈）
    if (viewCtx.hoverTile && viewCtx.hoverTile.valid && viewCtx.selectedCard && snapshot.mode === 'attack' && !snapshot.finished) {
      const { gx, gy } = viewCtx.hoverTile;
      const p = gridToWorld(gx, gy);
      ctx.save();
      ctx.strokeStyle = '#22c55e';
      ctx.fillStyle = 'rgba(74, 222, 128, 0.22)';
      ctx.lineWidth = 2.2;
      const rx = viewCtx.selectedCard.kind === 'spell' ? 92 : 22;
      ctx.beginPath();
      ctx.ellipse(p.wx, p.wy, rx, rx * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 相邻赛博城墙连线
    this._drawWallLinks(ctx, snapshot.buildings || []);

    // 按纵深排序绘制全部建筑、英雄、小兵、守城怪与 BOSS
    const overclockActive = snapshot.mode === 'defense' && (snapshot.overclockTimer || 0) > 0;
    const drawItems = [];
    for (const b of snapshot.buildings || []) {
      const sz = b.size || BUILDINGS[b.type]?.size || 2;
      drawItems.push({
        depth: b.x + b.y + sz * 0.9,
        draw: () =>
          this._drawBuildingSprite(ctx, b, {
            isBattle: true,
            overclockActive,
            fxState: this._buildingFxState.get(b.id),
            recordHitbox: !b.destroyed,
          }),
      });
    }

    for (const u of snapshot.troops || []) {
      if (u.state === 'dead' || u.hp <= 0) continue;
      drawItems.push({
        depth: u.x + u.y + 0.4,
        draw: () => this._drawUnitSprite(ctx, u, false, dt),
      });
    }

    drawItems.sort((a, b) => a.depth - b.depth);
    this._bossHudOverlays = [];
    for (const item of drawItems) item.draw();

    // 守城 BOSS 血条与暗红金属名牌置顶绘制（绝不被前方单位/建筑血条压字）
    for (const bo of this._bossHudOverlays) {
      this._drawHpBar(ctx, bo.x, bo.topY - 4, 48, bo.hpRatio, '#dc2626');
      this._drawBossPill(ctx, bo.x, bo.topY - 17, bo.label);
    }
    this._bossHudOverlays = null;

    // 选中防御塔塔名与射程紧凑标签
    if (selectedBattleB) {
      const cfg = BUILDINGS[selectedBattleB.type];
      const sz = selectedBattleB.size || cfg?.size || 2;
      const lv = clamp(Math.floor(Number(selectedBattleB.level) || 1), 1, 5);
      const lvCfg = cfg?.levels?.find((l) => l.level === lv) || cfg?.levels?.[0];
      const rangeVal = selectedBattleB.range ?? lvCfg?.range ?? 0;
      const cxGrid = selectedBattleB.x + sz * 0.5;
      const cyGrid = selectedBattleB.y + sz * 0.5;
      const center = gridToWorld(cxGrid, cyGrid);
      const pScale = getPerspectiveScale(cxGrid, cyGrid);
      const { res, meta } = this._getBuildingAssetAndMeta(selectedBattleB.type, lv);
      const lvScale = selectedBattleB.type === 'townhall' ? 1 : 1 + (lv - 1) * 0.014;
      const drawW = meta.drawW * pScale * lvScale;
      const aspect = res?.ok ? res.h / Math.max(1, res.w) : 1;
      const drawH = drawW * aspect;
      const drawY = center.wy - drawH * meta.anchorY;
      const tagY = selectedBattleB.hp < selectedBattleB.maxHp ? drawY - 22 : drawY - 12;
      const tagText = rangeVal > 0 ? `${cfg?.name || '防御塔'} · 射程${rangeVal}格` : (cfg?.name || '建筑');
      this._drawSmallPill(ctx, center.wx, tagY, tagText, '#ef4444');
    }

    // v17.1 守城模式边缘来袭方向放大加亮动态大红箭 + 下一波虚线方向预览！
    if (snapshot.mode === 'defense' && Array.isArray(snapshot.incomingWarnings) && snapshot.incomingWarnings.length > 0) {
      const wpulse = 0.5 + 0.5 * Math.sin(this._elapsedSec * 9.5);
      ctx.save();
      for (const w of snapshot.incomingWarnings) {
        const edgeP = gridToWorld(clamp(w.gx, 0.5, GRID_SIZE - 0.5), clamp(w.gy, 0.5, GRID_SIZE - 0.5));
        const ctrP = gridToWorld(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
        const ang = Math.atan2(ctrP.wy - edgeP.wy, ctrP.wx - edgeP.wx);
        const isImm = w.imminent !== false;
        ctx.save();
        ctx.translate(edgeP.wx, edgeP.wy);
        ctx.rotate(ang);
        const bounce = Math.sin(this._elapsedSec * (isImm ? 9 : 4.5)) * (isImm ? 8 : 4);
        ctx.translate(bounce, 0);
        if (isImm) {
          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 16;
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.88 + 0.12 * wpulse).toFixed(3)})`;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(28, 0);
          ctx.lineTo(-14, -19);
          ctx.lineTo(-6, 0);
          ctx.lineTo(-14, 19);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          // 下一波待进攻方向虚线预览箭头（白红双色高辨识度）
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 3.2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(22, 0);
          ctx.lineTo(-10, -14);
          ctx.lineTo(-4, 0);
          ctx.lineTo(-10, 14);
          ctx.closePath();
          ctx.stroke();
          ctx.strokeStyle = `rgba(239, 68, 68, ${(0.75 + 0.22 * wpulse).toFixed(3)})`;
          ctx.globalAlpha = 1;
          ctx.lineWidth = 2.0;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 单位落地/奔跑微尘 + 战斗弹道 + 英雄大招光效 + 世界坐标小跳字 + 日光微尘
    this._drawUnitParticles(ctx);
    this._drawBattleProjectiles(ctx, snapshot.projectiles || []);
    this._drawBattleEffects(ctx, snapshot.effects || []);
    this._drawBattleFloatingTexts(ctx, snapshot.floatingTexts || []);
    this._drawSunMotes(ctx);

    ctx.restore();

    // v17.3 守城强沉浸暗蓝黄昏警戒氛围（再提 20% 存在感）+ 四周更醒目红警呼吸边缘！
    if (snapshot.mode === 'defense' && this.viewW > 0 && this.viewH > 0) {
      const alertPulse = 0.5 + 0.5 * Math.sin(this._elapsedSec * 3.8);
      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      const duskGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
      duskGrad.addColorStop(0, 'rgba(6, 15, 48, 0.41)');
      duskGrad.addColorStop(0.5, 'rgba(10, 19, 52, 0.31)');
      duskGrad.addColorStop(1, 'rgba(24, 10, 38, 0.38)');
      ctx.fillStyle = duskGrad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      const vg = ctx.createRadialGradient(this.viewW * 0.5, this.viewH * 0.5, this.viewH * 0.22, this.viewW * 0.5, this.viewH * 0.5, this.viewW * 0.62);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.66, `rgba(220, 38, 38, ${(0.13 + 0.10 * alertPulse).toFixed(3)})`);
      vg.addColorStop(1, `rgba(239, 68, 68, ${(0.29 + 0.14 * alertPulse).toFixed(3)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.restore();
    }
    if ((this._ultSpotlightTimer || 0) > 0 && this.viewW > 0 && this.viewH > 0) {
      const k = clamp(this._ultSpotlightTimer / 0.20, 0, 1);
      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      const sg = ctx.createRadialGradient(this.viewW * 0.5, this.viewH * 0.5, this.viewH * 0.24, this.viewW * 0.5, this.viewH * 0.5, this.viewW * 0.72);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(1, `rgba(2, 6, 23, ${(0.34 * k).toFixed(3)})`);
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.restore();
    }

    // 屏幕层：重大战报防重叠专属队列（屏幕中上方，同时最多 2 条，强制按 dpr 缩放对齐 CSS 居中！）+ 战利品飞币粒子
    this._drawBattleMajorFloatingQueue(ctx, snapshot.floatingTexts || [], Boolean(snapshot.bossInfo));
    this._updateAndDrawFlyTokens(ctx, dt);
  }

  // 优雅《部落冲突》式贴边柔和红线禁放边界（外围连通 BFS 净化：城墙内部孤立 1~2 格小空洞绝不切零碎红方框！）
  _drawForbiddenZone(ctx, snapshot) {
    const N = GRID_SIZE;
    const grid = new Uint8Array(N * N);
    for (let gy = 0; gy < N; gy++) {
      for (let gx = 0; gx < N; gx++) {
        if (snapshot.isForbiddenTile(gx + 0.5, gy + 0.5)) {
          grid[gy * N + gx] = 1;
        }
      }
    }

    // 外围 4-连通 BFS：只保留能从草坪外边缘走通的可放空地；封闭城墙内部孤立小空洞统一吸收为禁放内区
    const outerReachable = new Uint8Array(N * N);
    const queue = [];
    const trySeed = (x, y) => {
      const idx = y * N + x;
      if (grid[idx] === 0 && outerReachable[idx] === 0) {
        outerReachable[idx] = 1;
        queue.push(idx);
      }
    };
    for (let i = 0; i < N; i++) {
      trySeed(i, 0);
      trySeed(i, N - 1);
      trySeed(0, i);
      trySeed(N - 1, i);
    }
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const cx = cur % N;
      const cy = (cur - cx) / N;
      if (cx > 0) trySeed(cx - 1, cy);
      if (cx + 1 < N) trySeed(cx + 1, cy);
      if (cy > 0) trySeed(cx, cy - 1);
      if (cy + 1 < N) trySeed(cx, cy + 1);
    }
    for (let idx = 0; idx < N * N; idx++) {
      if (outerReachable[idx] === 0) grid[idx] = 1;
    }

    const isF = (x, y) => x >= 0 && y >= 0 && x < N && y < N && grid[y * N + x] === 1;

    const edges = [];
    for (let gy = 0; gy < N; gy++) {
      for (let gx = 0; gx < N; gx++) {
        if (!isF(gx, gy)) continue;
        // 仅绘制与外部可放草坪相接的外轮廓边
        if (!isF(gx, gy - 1)) edges.push([gridToWorld(gx, gy), gridToWorld(gx + 1, gy)]);
        if (!isF(gx + 1, gy)) edges.push([gridToWorld(gx + 1, gy), gridToWorld(gx + 1, gy + 1)]);
        if (!isF(gx, gy + 1)) edges.push([gridToWorld(gx + 1, gy + 1), gridToWorld(gx, gy + 1)]);
        if (!isF(gx - 1, gy)) edges.push([gridToWorld(gx, gy + 1), gridToWorld(gx, gy)]);
      }
    }
    if (edges.length === 0) return;

    const pulse = 0.80 + 0.20 * Math.sin(this._elapsedSec * 3.8);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 柔和半透警戒红晕边 + 清晰内芯红线，手机小屏准备期一眼看清外圈可放兵红线
    ctx.strokeStyle = `rgba(220, 38, 38, ${(0.30 * pulse).toFixed(3)})`;
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    for (const [a, b] of edges) {
      ctx.moveTo(a.wx, a.wy);
      ctx.lineTo(b.wx, b.wy);
    }
    ctx.stroke();

    ctx.strokeStyle = `rgba(239, 68, 68, ${(0.76 * pulse).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 精致柔和虚线警戒外缘
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = `rgba(252, 165, 165, ${(0.72 * pulse).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (const [a, b] of edges) {
      ctx.moveTo(a.wx, a.wy);
      ctx.lineTo(b.wx, b.wy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 新手第 3 幕 & 连续误点红线内禁区时：在红线外侧安全草坪闪烁柔和绿圈，直观教会「红线外绿草放兵」
  _drawDeployGuideRings(ctx, snapshot, mode) {
    const spots = mode === 'tank'
      ? [{ gx: 15.5, gy: 24.5, lbl: '点绿圈放肉盾' }]
      : mode === 'dps'
        ? [{ gx: 22.5, gy: 22.5, lbl: '点侧面放输出' }]
        : [
            { gx: 15.5, gy: 24.5, lbl: '红线外绿草可放兵' },
            { gx: 24.0, gy: 16.5, lbl: '' },
          ];
    const pulse = 0.5 + 0.5 * Math.sin(this._elapsedSec * 5.2);
    ctx.save();
    for (const sp of spots) {
      let gx = sp.gx;
      let gy = sp.gy;
      if (snapshot.isForbiddenTile(gx, gy)) {
        for (let step = 1; step <= 6; step++) {
          if (!snapshot.isForbiddenTile(gx, Math.min(GRID_SIZE - 1.5, gy + step))) {
            gy = Math.min(GRID_SIZE - 1.5, gy + step);
            break;
          }
          if (!snapshot.isForbiddenTile(Math.min(GRID_SIZE - 1.5, gx + step), gy)) {
            gx = Math.min(GRID_SIZE - 1.5, gx + step);
            break;
          }
        }
      }
      const p = gridToWorld(gx, gy);
      const rx = 46 + pulse * 14;
      const ry = 23 + pulse * 7;
      ctx.fillStyle = `rgba(34, 197, 94, ${(0.16 + 0.14 * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(p.wx, p.wy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(134, 239, 172, ${(0.72 + 0.25 * pulse).toFixed(3)})`;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.ellipse(p.wx, p.wy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // v17.1 禁止在草坪上绘制白色裸字叠压建筑与血条，文字引导统一走顶部 Toast！
    }
    ctx.restore();
  }

  _drawBattleProjectiles(ctx, projectiles) {
    for (const p of projectiles) {
      if (!Number.isFinite(p.startX) || !Number.isFinite(p.startY) || !Number.isFinite(p.targetX) || !Number.isFinite(p.targetY)) continue;
      const t = clamp(p.progress || 0, 0, 1);
      const from = gridToWorld(p.startX, p.startY);
      const to = gridToWorld(p.targetX, p.targetY);
      const arcPx = (p.arcHeight || 0.45) * 38;
      const x = from.wx + (to.wx - from.wx) * t;
      const y = from.wy + (to.wy - from.wy) * t - Math.sin(t * Math.PI) * arcPx - 18;

      const tailT = Math.max(0, t - 0.24);
      const tx = from.wx + (to.wx - from.wx) * tailT;
      const ty = from.wy + (to.wy - from.wy) * tailT - Math.sin(tailT * Math.PI) * arcPx - 18;

      let color = '#f97316';
      let coreCol = '#ffffff';
      let r = 4.4;
      let width = 4.0;
      if (p.kind === 'graffitiRocket') { color = '#ec4899'; r = 5.2; width = 5.0; }
      else if (p.kind === 'mortar') { color = '#ea580c'; coreCol = '#fef08a'; r = 5.2; width = 4.5; }
      else if (p.kind === 'wizard') { color = '#a855f7'; r = 4.8; width = 4.6; }
      else if (p.kind === 'neonShield') { color = '#22d3ee'; r = 5.0; width = 4.6; }
      else if (p.kind === 'arrow') { color = '#38bdf8'; r = 3.1; width = 2.8; }
      else if (p.kind === 'cannon') { color = '#f97316'; coreCol = '#fef08a'; r = 4.1; width = 3.6; }
      else if (p.color) { color = p.color; }

      ctx.save();
      // 细长渐隐金属光尾
      const grad = ctx.createLinearGradient(tx, ty, x, y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.62, color);
      grad.addColorStop(1, '#fef9c3');
      ctx.strokeStyle = grad;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();

      // 立体径向金属高光炮弹（告别深灰粗描边 2D 靶心圆片）
      if (p.kind === 'cannon' || p.kind === 'mortar') {
        const sg = ctx.createRadialGradient(x - r * 0.32, y - r * 0.34, r * 0.14, x, y, r);
        sg.addColorStop(0, '#fffbeb');
        sg.addColorStop(0.32, p.kind === 'mortar' ? '#fdba74' : '#cbd5e1');
        sg.addColorStop(0.72, p.kind === 'mortar' ? '#7c2d12' : '#475569');
        sg.addColorStop(1, '#0f172a');
        ctx.fillStyle = sg;
        ctx.shadowColor = color;
        ctx.shadowBlur = 7;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(x - r * 0.32, y - r * 0.32, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = coreCol;
        ctx.shadowColor = color;
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawBattleEffects(ctx, effects) {
    for (const ef of effects) {
      if (!ef || !Number.isFinite(ef.x) || !Number.isFinite(ef.y)) continue;
      const p = clamp((ef.age || 0) / Math.max(0.05, Number.isFinite(ef.maxAge) && ef.maxAge > 0 ? ef.maxAge : 0.5), 0, 1);
      const alpha = 1 - p;
      const pos = gridToWorld(ef.x, ef.y);
      if (!Number.isFinite(pos.wx) || !Number.isFinite(pos.wy)) continue;
      const col = ef.color || '#22d3ee';
      const baseR = (Number.isFinite(ef.radius) && ef.radius > 0 ? ef.radius : 1) * 32;

      ctx.save();
      if (ef.kind === 'chainLightning' && Array.isArray(ef.points) && ef.points.length >= 2) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 4 * alpha + 1.5;
        ctx.shadowColor = col;
        ctx.shadowBlur = 12;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ef.points.forEach((pt, idx) => {
          const wp = gridToWorld(pt.x, pt.y);
          if (idx === 0) ctx.moveTo(wp.wx, wp.wy - 26);
          else ctx.lineTo(wp.wx + Math.sin(idx * 9 + p * 20) * 6, wp.wy - 26);
        });
        ctx.stroke();
      } else if (ef.kind === 'silverLaser' && ef.fromX != null) {
        const s = gridToWorld(ef.fromX, ef.fromY);
        ctx.strokeStyle = '#ffffff';
        ctx.shadowColor = col;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 5 * alpha + 1;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(s.wx, s.wy - 30);
        ctx.lineTo(pos.wx, pos.wy - 26);
        ctx.stroke();
      } else if (ef.kind === 'orbitalBeam' || ef.kind === 'animaStrike') {
        // 柔和径向冲击波，绝不画生硬方块柱且不过曝洗白英雄，v15 提亮大招地面光环可见度
        const r = Math.max(22, baseR * (0.44 + p * 0.86));
        const flashGrad = ctx.createRadialGradient(pos.wx, pos.wy - 14, 2, pos.wx, pos.wy - 14, r * 0.66);
        flashGrad.addColorStop(0, '#ffffff');
        flashGrad.addColorStop(0.45, col);
        flashGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.56;
        ctx.fillStyle = flashGrad;
        ctx.beginPath();
        ctx.arc(pos.wx, pos.wy - 14, r * 0.66, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 4.0 * alpha + 1.4;
        ctx.globalAlpha = alpha * 0.90;
        ctx.beginPath();
        ctx.ellipse(pos.wx, pos.wy, r, r * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ef.kind === 'explosion' || ef.kind === 'destroy' || ef.kind === 'cannonHit') {
        // 真实层次爆炸：克制通透不洗白英雄，中心亮芯 + 橙金焰环 + 飞溅火星 + 淡烟尘
        const r = Math.max(14, baseR * (0.26 + (1 - Math.pow(1 - p, 2.3)) * 0.72));
        // 1. 柔和灰白爆炸烟尘
        for (let sm = 0; sm < 3; sm++) {
          const sa = sm * 2.1 + 0.5;
          const sd = r * (0.25 + p * 0.46);
          const smx = pos.wx + Math.cos(sa) * sd;
          const smy = pos.wy - 8 - p * 18 + Math.sin(sa) * sd * 0.45;
          ctx.fillStyle = `rgba(226, 232, 240, ${(alpha * 0.34).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(smx, smy, (5.5 + p * 7.5) * (ef.kind === 'destroy' ? 1.25 : 0.9), 0, Math.PI * 2);
          ctx.fill();
        }
        // 2. 通透橙金爆炸火球（v17.1 提亮扩焰更有建筑爆破爽感，仍保持中心通透不糊脸）
        if (p < 0.72) {
          const fp = p / 0.72;
          const fr = Math.max(2, r * (0.36 + Math.sin(fp * Math.PI) * 0.44));
          const fGrad = ctx.createRadialGradient(pos.wx, pos.wy - 8, 1, pos.wx, pos.wy - 8, fr);
          fGrad.addColorStop(0, '#ffffff');
          fGrad.addColorStop(0.38, '#fef08a');
          fGrad.addColorStop(0.75, '#f97316');
          fGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.globalAlpha = (1 - fp) * 0.78;
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.arc(pos.wx, pos.wy - 8, fr, 0, Math.PI * 2);
          ctx.fill();
        }
        // 3. 冲击波地面环
        ctx.strokeStyle = col;
        ctx.globalAlpha = alpha * 0.78;
        ctx.lineWidth = 3.2 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.ellipse(pos.wx, pos.wy, r, r * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
        // 4. 抛物线飞溅炽热火星
        const sparkN = ef.kind === 'destroy' ? 10 : 8;
        for (let i = 0; i < sparkN; i++) {
          const a = (Math.PI * 2 * i) / sparkN + 0.35;
          const dist = r * (0.35 + p * 0.78);
          const px = pos.wx + Math.cos(a) * dist;
          const py = pos.wy - 6 + Math.sin(a) * dist * 0.42 - Math.sin(p * Math.PI) * 26;
          ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#fb923c';
          ctx.globalAlpha = alpha * 0.95;
          ctx.beginPath();
          ctx.arc(px, py, (2.6 - p * 1.4), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (ef.kind === 'dataWave') {
        const r = baseR * (0.32 + p * 0.96);
        const ang = ef.angle || 0;
        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 10 * alpha + 2.5;
        ctx.globalAlpha = alpha * 0.95;
        ctx.beginPath();
        ctx.arc(pos.wx, pos.wy - 12, r, ang - 0.72, ang + 0.72);
        ctx.stroke();
      } else {
        // 精致亮丽的冲击环与火花（提亮大招地面特效，混战清晰醒目）
        const r = Math.max(10, baseR * (0.22 + (1 - Math.pow(1 - p, 2.5)) * 0.68));
        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = ef.kind === 'hit' ? 0 : 10;
        ctx.globalAlpha = alpha * (ef.kind === 'hit' ? 0.68 : 0.86);
        ctx.lineWidth = (ef.kind === 'hit' ? 1.8 : 3.8) * (1 - p * 0.45);
        ctx.beginPath();
        ctx.ellipse(pos.wx, pos.wy, r, r * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();

        if (ef.kind !== 'hit' && ef.kind !== 'deploy') {
          ctx.fillStyle = col;
          ctx.globalAlpha = alpha * 0.14;
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = alpha * 0.82;
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI * 2 * i) / 6 + p * 0.8;
            const px = pos.wx + Math.cos(a) * r * 0.72;
            const py = pos.wy + Math.sin(a) * r * 0.34 - p * 18;
            ctx.beginPath();
            ctx.arc(px, py, 2.2 * alpha + 0.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }
  }

  _drawBattleFloatingTexts(ctx, texts) {
    // 轨道 1（世界空间）：普通资源/伤害/经验小跳字，扩大错位半径避免压边重叠
    const placed = [];
    const minors = texts.filter((ft) => !ft.isMajor).slice(-5);
    for (const ft of minors) {
      const p = clamp((ft.age || 0) / Math.max(0.1, ft.maxAge || 0.85), 0, 1);
      const pos = gridToWorld(ft.x, ft.y);
      let x = pos.wx;
      let y = pos.wy - 38 - (ft.stackOffsetPx || 0) - p * 34;

      for (let tries = 0; tries < 8; tries++) {
        const hit = placed.find((o) => Math.abs(o.x - x) < 76 && Math.abs(o.y - y) < 22);
        if (!hit) break;
        y = hit.y - 23;
        x += (tries % 2 === 0 ? 1 : -1) * 18;
      }
      placed.push({ x, y });

      ctx.save();
      ctx.globalAlpha = p < 0.72 ? 1 : (1 - p) / 0.28;
      ctx.font = '900 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4.4;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.96)';
      ctx.strokeText(ft.text || '', x, y);
      ctx.fillStyle = ft.color || '#fef08a';
      ctx.fillText(ft.text || '', x, y);
      ctx.restore();
    }
  }

  _drawBattleMajorFloatingQueue(ctx, texts, hasBossBar = false) {
    // 轨道 2（屏幕空间中上方专属队列）：重大战报（首星/摧毁大本营/英雄大招/击破首领）
    // v17.3 补齐 ctx.scale(this.dpr, this.dpr)，彻底修复高分手机横屏漂移到左上角盖住资源栏！
    const majors = texts.filter((ft) => ft.isMajor).slice(-2);
    if (majors.length === 0 || this.viewW <= 0 || this.viewH <= 0) return;

    const isCompact = this.viewH < 460;
    const baseX = this.viewW * 0.5;
    const baseY = isCompact ? (hasBossBar ? 108 : 56) : (hasBossBar ? 128 : 94);
    const rowGap = isCompact ? 28 : 34;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = isCompact
      ? '900 12.5px "PingFang SC", "Microsoft YaHei", sans-serif'
      : '900 14px "PingFang SC", "Microsoft YaHei", sans-serif';

    for (let idx = 0; idx < majors.length; idx++) {
      const ft = majors[idx];
      const p = clamp((ft.age || 0) / Math.max(0.1, ft.maxAge || 1.25), 0, 1);
      const enterScale = p < 0.14 ? 0.86 + (p / 0.14) * 0.14 : 1;
      const alpha = p < 0.76 ? 1 : (1 - p) / 0.24;
      const slideUp = p * 8;
      const cy = baseY + idx * rowGap - slideUp;
      const label = ft.text || '';
      const textW = Math.min(this.viewW * 0.62, ctx.measureText(label).width);
      const pillW = textW + (isCompact ? 22 : 28);
      const pillH = isCompact ? 23 : 27;
      const accent = ft.color || '#fbbf24';

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(baseX, cy);
      ctx.scale(enterScale, enterScale);

      // 精致半透深底胶囊 + 霓虹亮边
      const r = pillH * 0.5;
      ctx.beginPath();
      ctx.roundRect(-pillW * 0.5, -pillH * 0.5, pillW, pillH, r);
      ctx.fillStyle = 'rgba(22, 16, 12, 0.84)';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = accent;
      ctx.stroke();

      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.strokeText(label, 0, 0.5);
      ctx.fillStyle = accent;
      ctx.fillText(label, 0, 0.5);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawSunMotes(ctx) {
    ctx.save();
    for (const m of this._sunMotes) {
      const a = 0.22 + Math.sin(this._elapsedSec * 1.9 + m.phase) * 0.12;
      ctx.fillStyle = `rgba(254, 249, 195, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
