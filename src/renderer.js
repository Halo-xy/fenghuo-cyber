/**
 * 《烽火部落》4.0 重制版 2.5D 赛博生态渲染与立体 3D 全身人物引擎
 * 核心特性：
 * 1. 全地图立体 3D 全身人物（8 英雄全身 / 5 兵种全身 / 2 守城怪物与首领 BOSS），彻底告别圆头像棋子
 * 2. 1~5 级赛博生态大本营独立阶梯建模 + 10 座设施 2~5 级肉眼可见进化台基与顶冠 + 5 阶能量石墙
 * 3. 高精自然生态森谷场景：柔美贝塞尔蜿蜒溪流、2.5D 木质小栈桥、高精扣透立体树丛花石、鹅卵石步道与阳光微尘
 * 4. 6×4 生态赛博角斗场：四周森谷高精树木环绕，立体 3D 全身英雄实时面对面激战、零血条碰撞
 */

import * as Config from './config.js';
import * as GameArt from './game-art.js';

const GRID_SIZE = Config.GRID_SIZE || 18;
const BUILDINGS = Config.BUILDINGS || {};
const TROOPS = Config.TROOPS || {};
const SPELLS = Config.SPELLS || {};
const HEROES = Config.HEROES || {};
const ROLES = Config.ROLES || {};

const HALF_W = 27;
const HALF_H = 13.5;
const TILE_W = HALF_W * 2;
const TILE_H = HALF_H * 2;
const ISO_RANGE_RX = HALF_W * Math.SQRT2;
const ISO_RANGE_RY = HALF_H * Math.SQRT2;

const BG_MIN_X = -960;
const BG_MIN_Y = -520;
const BG_W = 1920;
const BG_H = 1660;
const BG_SCALE = 1.12;

const FONT_UI = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
const OUTLINE_DARK = '#16110c';

const DEFENSE_TYPES = new Set(['cannon', 'archertower', 'mortar', 'wizardtower']);

// 1~5 级大本营名称兜底（优先从 Config.TOWNHALL_TIERS 读取）
const FALLBACK_TH_NAMES = {
  1: '拓荒前哨',
  2: '合金石堡',
  3: '赛博要塞',
  4: '霓虹金堡',
  5: '圣光王城',
};

// 1~5 费英雄品质霓虹色阶
const COST_COLORS = {
  1: { main: '#cbd5e1', glow: 'rgba(203, 213, 225, 0.36)', rim: '#e2e8f0' },
  2: { main: '#4ade80', glow: 'rgba(74, 222, 128, 0.40)', rim: '#86efac' },
  3: { main: '#38bdf8', glow: 'rgba(56, 189, 248, 0.44)', rim: '#7dd3fc' },
  4: { main: '#c084fc', glow: 'rgba(192, 132, 252, 0.48)', rim: '#e9d5ff' },
  5: { main: '#fbbf24', glow: 'rgba(251, 191, 36, 0.56)', rim: '#fef08a' },
};

// 英雄全身立像基准高度（px，威武前排/BOSS更高大，敏捷/法师精致利落）
const HERO_HEIGHT_MAP = {
  poppy: 49,
  jinx: 49,
  vayne: 50,
  leona: 53,
  zeri: 50,
  neeko: 49,
  kobuko: 55,
  garen: 55,
};

// 士兵全身立像基准高度（px）
const TROOP_HEIGHT_MAP = {
  barbarian: 36,
  archer: 36,
  giant: 44,
  goblin: 33,
  wallbreaker: 35,
};

// 守城怪物/BOSS 全身立像基准高度（px）
const MONSTER_HEIGHT_MAP = {
  guardian: 45,
  boss_mech: 60,
};

// 1~5 级大本营画幅宽度阶梯（匹配各阶真实宽高比，1级精致前哨→5级宏伟圣光王城）
const TH_DRAW_WIDTHS = [0, 148, 152, 164, 170, 172];

if (
  typeof CanvasRenderingContext2D !== 'undefined' &&
  !CanvasRenderingContext2D.prototype.roundRect
) {
  CanvasRenderingContext2D.prototype.roundRect = function roundRectPolyfill(x, y, w, h, radii) {
    const r = Math.min(typeof radii === 'number' ? radii : 0, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
    return this;
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function gridToWorld(gx, gy) {
  return {
    wx: (gx - gy) * HALF_W,
    wy: (gx + gy) * HALF_H,
  };
}

function gridAngleToScreen(angleRad) {
  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);
  return Math.atan2((dx + dy) * HALF_H, (dx - dy) * HALF_W);
}

function formatCountdown(sec) {
  const s = Math.max(0, Math.ceil(sec));
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h}时${m}分`;
  }
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  }
  return `${s}秒`;
}

function getTownHallTierName(level) {
  const lv = clamp(Math.floor(Number(level) || 1), 1, 5);
  const tiers = Config.TOWNHALL_TIERS;
  if (tiers && tiers[lv] && tiers[lv].name) return tiers[lv].name;
  return FALLBACK_TH_NAMES[lv] || '赛博堡垒';
}

function getBuildingVisualHeight(type, level) {
  const lv = clamp(level || 1, 1, 5);
  const boost = (lv - 1) * 3.5;
  switch (type) {
    case 'townhall':
      return [0, 82, 108, 114, 128, 158][lv] || 96;
    case 'archertower':
      return 84 + boost;
    case 'wizardtower':
      return 86 + boost;
    case 'lab':
      return 62 + boost;
    case 'elixirstorage':
      return 62 + boost;
    case 'collector':
      return 62 + boost;
    case 'barracks':
      return 56 + boost;
    case 'goldmine':
      return 54 + boost;
    case 'goldstorage':
      return 54 + boost;
    case 'mortar':
      return 52 + boost;
    case 'cannon':
      return 48 + boost;
    case 'wall':
      return 22 + (lv - 1) * 2.4;
    default:
      return 50;
  }
}

function getBuildingSize(b) {
  if (b && typeof b.size === 'number') return b.size;
  const def = b && BUILDINGS ? BUILDINGS[b.type] : null;
  if (def && typeof def.size === 'number') return def.size;
  if (b && b.type === 'townhall') return 3;
  if (b && b.type === 'wall') return 1;
  return 2;
}

function getBuildingConstructionInfo(b, nowMs) {
  if (!b) return null;
  if (b.status === 'idle') return null;
  const endMs = b.finishAt ?? b.buildEndMs ?? b.upgradeEndMs ?? b.constructingUntil ?? 0;
  if (!endMs || endMs <= nowMs) return null;
  const startMs = b.buildStartMs ?? b.startAt ?? b.upgradeStartMs ?? 0;
  const totalSec =
    b.buildDurationSec ||
    b.buildTotalSec ||
    (startMs > 0 ? Math.max(1, (endMs - startMs) / 1000) : 10);
  const remSec = Math.max(0, (endMs - nowMs) / 1000);
  const progress = clamp(1 - remSec / Math.max(0.5, totalSec), 0, 1);
  const isUpgrade =
    b.status === 'upgrading' ||
    Boolean(b.isUpgrading || b.upgrading || b.buildAction === 'upgrade');
  return { remSec, progress, isUpgrade };
}

function getBuildingStoredAmount(b) {
  if (!b) return 0;
  if (typeof b.stored === 'number') return b.stored;
  if (typeof b.storedResource === 'number') return b.storedResource;
  if (typeof b.pending === 'number') return b.pending;
  return 0;
}

function getBuildingLevelConfig(type, level) {
  const def = BUILDINGS ? BUILDINGS[type] : null;
  if (!def || !Array.isArray(def.levels) || def.levels.length === 0) return null;
  const idx = clamp((level || 1) - 1, 0, def.levels.length - 1);
  return def.levels[idx];
}

function getHeroMeta(heroId) {
  const cfg = HEROES && heroId ? HEROES[heroId] : null;
  if (cfg) return cfg;
  const fallback = {
    poppy: { cost: 1, roleClass: 'tank', color: '#ec4899', accent: '#facc15' },
    jinx: { cost: 2, roleClass: 'marksman', color: '#22d3ee', accent: '#f43f5e' },
    vayne: { cost: 2, roleClass: 'marksman', color: '#38bdf8', accent: '#e2e8f0' },
    leona: { cost: 3, roleClass: 'tank', color: '#fbbf24', accent: '#f8fafc' },
    zeri: { cost: 3, roleClass: 'assassin', color: '#a3e635', accent: '#22d3ee' },
    neeko: { cost: 4, roleClass: 'mage', color: '#c084fc', accent: '#4ade80' },
    kobuko: { cost: 5, roleClass: 'tank', color: '#f43f5e', accent: '#fbbf24' },
    garen: { cost: 5, roleClass: 'assassin', color: '#fbbf24', accent: '#22d3ee' },
  };
  return fallback[heroId] || { cost: 1, roleClass: 'assassin', color: '#38bdf8', accent: '#f8fafc' };
}

function drawChamferRect(ctx, x, y, w, h, cut = 5) {
  const c = Math.min(cut, Math.abs(w) * 0.4, Math.abs(h) * 0.4);
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

function isImgReady(img) {
  return Boolean(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

// 贝塞尔采样工具：用于沿优美蜿蜒溪流曲线排布岸边浪沫、鹅卵石、花木与动态涟漪
function sampleCubic(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    wx: mt2 * mt * p0.wx + 3 * mt2 * t * p1.wx + 3 * mt * t2 * p2.wx + t2 * t * p3.wx,
    wy: mt2 * mt * p0.wy + 3 * mt2 * t * p1.wy + 3 * mt * t2 * p2.wy + t2 * t * p3.wy,
  };
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.viewWidth = canvas.clientWidth || window.innerWidth || 390;
    this.viewHeight = canvas.clientHeight || window.innerHeight || 844;

    this.tileW = TILE_W;
    this.tileH = TILE_H;
    this.camera = {
      offsetX: this.viewWidth * 0.5,
      offsetY: this.viewHeight * 0.25,
      zoom: 0.72,
      minZoom: 0.30,
      maxZoom: 2.1,
    };
    this._hasCentered = false;

    // 阳光森谷动态微尘与离屏缓存
    this._sunMotes = [];
    this._bgCanvas = null;
    this._bgDirty = false;
    this._riverSpine = this._createRiverSpine();

    // 复用离屏白闪/金闪遮罩画布（用于立体全身精灵精准轮廓闪白）
    this._fxCanvas = null;
    this._fxCtx = null;
    if (typeof document !== 'undefined') {
      this._fxCanvas = document.createElement('canvas');
      this._fxCanvas.width = 160;
      this._fxCanvas.height = 160;
      this._fxCtx = this._fxCanvas.getContext('2d');
    }

    // 主城活跃实体与瞬态特效
    this._villageEffects = [];
    this._drones = this._createInitialDrones();
    this._campUnits = [];
    this._campArmyKey = '';
    this._collectBubbles = [];
    this._epochMs = Date.now();
    this._lastNowMs = this._epochMs;
    this._lastFrameMs = 0;

    // 战斗打击感：震屏、爆破碎片与涂鸦溅射光斑
    this._forbiddenGrid = new Uint8Array(GRID_SIZE * GRID_SIZE);
    this._shakeAmp = 0;
    this._shakeTime = 0;
    this._shakeDur = 0.01;
    this._lastBattleRef = null;
    this._knownEffectIds = new Set();
    this._knownDestroyedTH = false;
    this._localDebris = [];
    this._localFlashes = [];
    this._graffitiStains = [];
    this._unitHitTrack = new Map();

    // 6x4 生态角斗场度量
    this._arenaMetrics = null;

    // 4.0 全套高精 3D 全身人物 / 怪物 / 1~5 级大本营 / 赛博生态建筑 / 自然树石预载
    this._heroFullImgs = {};
    this._troopFullImgs = {};
    this._monsterImgs = {};
    this._townhallTierImgs = {};
    this._buildingImgs = {};
    this._natureImgs = {};
    this._heroPortraitImgs = {};
    this._troopPortraitImgs = {};

    this._preloadAllAssets();
    this._initAtmosphere();
    this._buildBackgroundCache();
    this.resize();
    this.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
  }

  _preloadImageMap(dataMap, targetMap, onLoadCb = null) {
    if (typeof Image === 'undefined' || !dataMap) return;
    for (const [k, uri] of Object.entries(dataMap)) {
      if (!uri) continue;
      const img = new Image();
      if (onLoadCb) {
        img.onload = onLoadCb;
      }
      img.src = uri;
      targetMap[k] = img;
    }
  }

  _preloadAllAssets() {
    const markBgDirty = () => {
      this._bgDirty = true;
    };
    this._preloadImageMap(GameArt.HERO_FULLBODY_DATA, this._heroFullImgs);
    this._preloadImageMap(GameArt.TROOP_FULLBODY_DATA, this._troopFullImgs);
    this._preloadImageMap(GameArt.MONSTER_SPRITE_DATA, this._monsterImgs);
    this._preloadImageMap(GameArt.TOWNHALL_TIER_SPRITES, this._townhallTierImgs);
    this._preloadImageMap(GameArt.BUILDING_SPRITE_DATA, this._buildingImgs);
    this._preloadImageMap(GameArt.NATURE_PROP_DATA, this._natureImgs, markBgDirty);
    // 保留旧头像引用仅作极端缺失兜底，绝不用于圆盘棋子
    this._preloadImageMap(GameArt.HERO_PORTRAIT_DATA, this._heroPortraitImgs);
    this._preloadImageMap(GameArt.TROOP_PORTRAIT_DATA, this._troopPortraitImgs);
  }

  _createInitialDrones() {
    return [
      {
        id: 0,
        x: 7.4,
        y: 11.4,
        tx: 6.2,
        ty: 11.8,
        facing: 0.4,
        hoverPhase: 0,
        waitSec: 0.6,
        working: false,
        workTargetX: 7.5,
        workTargetY: 11.5,
      },
      {
        id: 1,
        x: 11.6,
        y: 8.2,
        tx: 12.4,
        ty: 10.6,
        facing: 2.2,
        hoverPhase: 2.1,
        waitSec: 1.4,
        working: false,
        workTargetX: 11.5,
        workTargetY: 8.5,
      },
    ];
  }

  _createRiverSpine() {
    // 右下森谷优美 S 型蜿蜒溪流中心线控制点（两段拼接的三次贝塞尔）
    const p0 = gridToWorld(21.2, -3.6);
    const p1 = gridToWorld(23.8, 3.4);
    const p2 = gridToWorld(19.9, 10.6);
    const p3 = gridToWorld(21.0, 17.6);
    const p4 = gridToWorld(22.1, 22.8);
    const p5 = gridToWorld(14.5, 22.0);
    const p6 = gridToWorld(4.2, 23.6);
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      pts.push(sampleCubic(p0, p1, p2, p3, i / 24));
    }
    for (let i = 1; i <= 24; i++) {
      pts.push(sampleCubic(p3, p4, p5, p6, i / 24));
    }
    return { p0, p1, p2, p3, p4, p5, p6, pts };
  }

  _distToRiverSpine(wx, wy) {
    let minD = Infinity;
    for (const pt of this._riverSpine.pts) {
      const d = Math.hypot(wx - pt.wx, wy - pt.wy);
      if (d < minD) minD = d;
    }
    return minD;
  }

  _initAtmosphere() {
    const rng = makeRng(20260404);
    for (let i = 0; i < 24; i++) {
      this._sunMotes.push({
        u: rng(),
        v: rng(),
        speedU: 0.01 + rng() * 0.015,
        speedV: 0.014 + rng() * 0.02,
        size: 1.8 + rng() * 1.8,
        phase: rng() * Math.PI * 2,
        petal: i % 3 === 0,
      });
    }
  }

  // =========================================================================
  // 高精自然生态森谷离屏背景缓存（细腻草坪 + 鹅卵石步道 + 蜿蜒溪流栈桥 + 高精立体树石）
  // =========================================================================
  _buildBackgroundCache() {
    if (typeof document === 'undefined') return;
    const c = document.createElement('canvas');
    c.width = Math.round(BG_W * BG_SCALE);
    c.height = Math.round(BG_H * BG_SCALE);
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const rng = makeRng(20264018);

    ctx.save();
    ctx.scale(BG_SCALE, BG_SCALE);
    ctx.translate(-BG_MIN_X, -BG_MIN_Y);

    // 1. 阳光绿野山谷柔和底色 + 远近明暗起伏草坡斑块
    const baseGrad = ctx.createLinearGradient(BG_MIN_X, BG_MIN_Y, BG_MIN_X + BG_W, BG_MIN_Y + BG_H);
    baseGrad.addColorStop(0, '#44912d');
    baseGrad.addColorStop(0.32, '#53a537');
    baseGrad.addColorStop(0.68, '#45902c');
    baseGrad.addColorStop(1, '#316f20');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(BG_MIN_X, BG_MIN_Y, BG_W, BG_H);

    // 自然地形柔光与林荫暗斑（打破单调平涂）
    const patches = [
      { x: -340, y: -90, r: 440, col: 'rgba(190, 242, 100, 0.16)' },
      { x: 260, y: 80, r: 360, col: 'rgba(254, 249, 195, 0.12)' },
      { x: -420, y: 420, r: 380, col: 'rgba(22, 68, 16, 0.18)' },
      { x: 460, y: -140, r: 320, col: 'rgba(24, 72, 18, 0.16)' },
      { x: 0, y: 245, r: 520, col: 'rgba(163, 230, 53, 0.11)' },
    ];
    for (const pt of patches) {
      const pg = ctx.createRadialGradient(pt.x, pt.y, 18, pt.x, pt.y, pt.r);
      pg.addColorStop(0, pt.col);
      pg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, pt.r, pt.r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 温暖清晨日光自左上柔洒全境
    const sunGrad = ctx.createRadialGradient(-280, -150, 40, -100, 120, 1050);
    sunGrad.addColorStop(0, 'rgba(254, 249, 195, 0.28)');
    sunGrad.addColorStop(0.42, 'rgba(217, 249, 157, 0.11)');
    sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(BG_MIN_X, BG_MIN_Y, BG_W, BG_H);

    // 2. 18×18 可建造大草坪（温润草缘 + 细腻棋盘绿草 + 鹅卵石自然步道 + 微风草纹与野花）
    this._drawBuildableMeadow(ctx, rng);

    // 3. 精致贝塞尔蜿蜒溪流、暖沙浅滩、翡翠浅水、湛蓝深水与 2.5D 木质小栈桥
    this._drawMeanderingStream(ctx, rng);

    // 4. 领地四周高精扣透立体森林（松树/橡树/开花暖阳树/苔藓巨石/野花灌木，彻底告别粗糙三角形！）
    this._drawForestProps(ctx, rng);

    ctx.restore();
    this._bgCanvas = c;
  }

  _drawBuildableMeadow(ctx, rng) {
    const padOuter = 1.12;
    const oT = gridToWorld(-padOuter, -padOuter);
    const oR = gridToWorld(GRID_SIZE + padOuter, -padOuter);
    const oB = gridToWorld(GRID_SIZE + padOuter, GRID_SIZE + padOuter);
    const oL = gridToWorld(-padOuter, GRID_SIZE + padOuter);

    // 外沿柔和自然过渡草边（双层柔边，无生硬线条）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(oT.wx, oT.wy);
    ctx.lineTo(oR.wx, oR.wy);
    ctx.lineTo(oB.wx, oB.wy);
    ctx.lineTo(oL.wx, oL.wy);
    ctx.closePath();
    ctx.fillStyle = '#5cb53b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(220, 252, 180, 0.34)';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 逐格绘制柔和温润的阳光交替草坪格
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        const p0 = gridToWorld(gx, gy);
        const p1 = gridToWorld(gx + 1, gy);
        const p2 = gridToWorld(gx + 1, gy + 1);
        const p3 = gridToWorld(gx, gy + 1);
        const alt = (gx + gy) % 2 === 0;
        const distCenter = Math.hypot(gx + 0.5 - 8.5, gy + 0.5 - 8.5);
        const warmLift = distCenter < 5.2;
        ctx.beginPath();
        ctx.moveTo(p0.wx, p0.wy);
        ctx.lineTo(p1.wx, p1.wy);
        ctx.lineTo(p2.wx, p2.wy);
        ctx.lineTo(p3.wx, p3.wy);
        ctx.closePath();
        if (warmLift) {
          ctx.fillStyle = alt ? '#77ce4c' : '#6dc344';
        } else {
          ctx.fillStyle = alt ? '#6fc746' : '#64ba3e';
        }
        ctx.fill();
      }
    }

    // 浅色鹅卵石自然步道：环绕中心 1 级大本营广场外圈 + 一条蜿蜒小径通向东岸木栈桥
    const drawPebble = (wx, wy, rx, ry, rot, col) => {
      ctx.fillStyle = 'rgba(38, 76, 22, 0.22)';
      ctx.beginPath();
      ctx.ellipse(wx + 0.8, wy + 1.1, rx + 0.5, ry + 0.4, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(wx, wy, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.beginPath();
      ctx.ellipse(wx - rx * 0.25, wy - ry * 0.28, rx * 0.45, ry * 0.38, rot, 0, Math.PI * 2);
      ctx.fill();
    };
    const pebblePalette = ['#e7dec8', '#ddd1b4', '#d2c4a3', '#ede5d2'];

    // 环绕中心开阔草坪的自然鹅卵石小环径（半径约 4.6 格）
    for (let i = 0; i < 42; i++) {
      const ang = (Math.PI * 2 * i) / 42 + (rng() - 0.5) * 0.08;
      const rad = 4.65 + (rng() - 0.5) * 0.48;
      const gx = 8.5 + Math.cos(ang) * rad;
      const gy = 8.5 + Math.sin(ang) * rad;
      const p = gridToWorld(gx, gy);
      drawPebble(
        p.wx,
        p.wy,
        3.4 + rng() * 2.8,
        1.8 + rng() * 1.4,
        (rng() - 0.5) * 0.5,
        pebblePalette[i % pebblePalette.length]
      );
      if (i % 2 === 0) {
        drawPebble(
          p.wx + (rng() - 0.5) * 11,
          p.wy + (rng() - 0.5) * 5,
          2.2 + rng() * 1.6,
          1.2 + rng() * 0.9,
          (rng() - 0.5) * 0.5,
          pebblePalette[(i + 1) % pebblePalette.length]
        );
      }
    }

    // 东侧通向溪流木栈桥的柔和鹅卵石自然步道
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const gx = lerp(13.2, 19.3, t) + Math.sin(t * Math.PI * 1.4) * 0.45;
      const gy = lerp(10.2, 12.6, t) + Math.cos(t * Math.PI) * 0.3;
      const p = gridToWorld(gx, gy);
      drawPebble(
        p.wx + (rng() - 0.5) * 5,
        p.wy + (rng() - 0.5) * 3,
        3.8 + rng() * 2.4,
        2.0 + rng() * 1.3,
        (rng() - 0.5) * 0.4,
        pebblePalette[i % pebblePalette.length]
      );
      if (i % 3 === 0) {
        drawPebble(
          p.wx + (rng() - 0.5) * 10,
          p.wy + 3.5 + (rng() - 0.5) * 3,
          2.3 + rng() * 1.4,
          1.3 + rng() * 0.8,
          0.2,
          pebblePalette[(i + 2) % pebblePalette.length]
        );
      }
    }

    // 细碎微风草纹短笔触 + 暖白/鹅黄/淡粉野花簇（180 处自然散布）
    for (let i = 0; i < 180; i++) {
      const gx = -0.6 + rng() * (GRID_SIZE + 1.2);
      const gy = -0.6 + rng() * (GRID_SIZE + 1.2);
      const p = gridToWorld(gx, gy);
      const roll = rng();
      if (roll < 0.62) {
        // 纤细三叶微风草簇
        ctx.strokeStyle = roll < 0.3 ? 'rgba(54, 122, 30, 0.34)' : 'rgba(190, 242, 100, 0.36)';
        ctx.lineWidth = 1.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.wx - 2.5, p.wy + 1);
        ctx.quadraticCurveTo(p.wx - 4, p.wy - 2.5, p.wx - 5.2, p.wy - 3.2);
        ctx.moveTo(p.wx, p.wy + 1);
        ctx.quadraticCurveTo(p.wx + 0.5, p.wy - 3, p.wx + 1.6, p.wy - 4.2);
        ctx.moveTo(p.wx + 2.4, p.wy + 1.2);
        ctx.quadraticCurveTo(p.wx + 4, p.wy - 2, p.wx + 5.4, p.wy - 2.6);
        ctx.stroke();
      } else if (roll < 0.82) {
        // 柔和草地斑点
        ctx.fillStyle = roll < 0.72 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(42, 104, 24, 0.14)';
        ctx.beginPath();
        ctx.ellipse(p.wx, p.wy, 3.8 + rng() * 2.5, 1.7 + rng() * 1.1, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 暖白/淡黄/浅粉精致小野花簇
        const flowerCol = roll < 0.9 ? '#fef9c3' : roll < 0.96 ? '#fff7ed' : '#fbcfe8';
        ctx.fillStyle = 'rgba(42, 104, 24, 0.25)';
        ctx.beginPath();
        ctx.ellipse(p.wx, p.wy + 1, 4.2, 2.1, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 3; k++) {
          const fx = p.wx + (k - 1) * 2.6 + (rng() - 0.5) * 1.4;
          const fy = p.wy - 0.8 + (rng() - 0.5) * 1.8;
          ctx.fillStyle = flowerCol;
          ctx.beginPath();
          ctx.arc(fx, fy, 1.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  _drawMeanderingStream(ctx, rng) {
    const { p0, p1, p2, p3, p4, p5, p6, pts } = this._riverSpine;
    const strokeRiverPath = (width, color) => {
      ctx.beginPath();
      ctx.moveTo(p0.wx, p0.wy);
      ctx.bezierCurveTo(p1.wx, p1.wy, p2.wx, p2.wy, p3.wx, p3.wy);
      ctx.bezierCurveTo(p4.wx, p4.wy, p5.wx, p5.wy, p6.wx, p6.wy);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    };

    ctx.save();
    // 1. 最外层湿润深绿草岸坡影
    strokeRiverPath(168, 'rgba(30, 82, 22, 0.36)');
    // 2. 温润暖米沙砾浅滩岸带
    strokeRiverPath(146, '#d9c48e');
    strokeRiverPath(136, '#e5d4a6');
    // 3. 湿润浅岸暖沙过渡边缘
    strokeRiverPath(122, '#c5b07c');
    // 4. 翡翠浅水清透过渡层
    strokeRiverPath(112, '#4fd1c5');
    strokeRiverPath(100, '#38bdf8');
    // 5. 湛蓝深水主河道渐变
    const deepG = ctx.createLinearGradient(p0.wx, p0.wy, p6.wx, p6.wy);
    deepG.addColorStop(0, '#0ea5e9');
    deepG.addColorStop(0.45, '#0284c7');
    deepG.addColorStop(1, '#0369a1');
    strokeRiverPath(76, deepG);
    // 6. 中心清亮高光水脉
    strokeRiverPath(34, 'rgba(125, 211, 252, 0.28)');

    // 柔和白色水岸浅浪泡沫细线（分别沿河岸内侧偏移绘制）
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.56)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 2; i < pts.length - 3; i += 3) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.wx - a.wx;
      const dy = b.wy - a.wy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      // 左/右浅滩水沫短弧
      for (const side of [-1, 1]) {
        const sx = a.wx + nx * side * 49;
        const sy = a.wy + ny * side * 49;
        ctx.beginPath();
        ctx.moveTo(sx - (dx / len) * 9, sy - (dy / len) * 9);
        ctx.quadraticCurveTo(sx + nx * side * 2.5, sy + ny * side * 2.5, sx + (dx / len) * 10, sy + (dy / len) * 10);
        ctx.stroke();
      }
    }

    // 河岸沿线细腻鹅卵石与水草芦苇丛
    for (let i = 1; i < pts.length - 1; i += 2) {
      const a = pts[i];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b.wx - a.wx;
      const dy = b.wy - a.wy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const side = i % 4 === 1 ? -1 : 1;
      const off = 58 + rng() * 14;
      const rx = a.wx + nx * side * off;
      const ry = a.wy + ny * side * off;

      // 岸边鹅卵石
      ctx.fillStyle = i % 3 === 0 ? '#a8a29e' : '#857d75';
      ctx.beginPath();
      ctx.ellipse(rx, ry, 5 + rng() * 4, 2.8 + rng() * 2, rng() * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 250, 240, 0.32)';
      ctx.beginPath();
      ctx.ellipse(rx - 1.2, ry - 0.9, 2.5, 1.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // 水岸芦苇草簇
      if (i % 3 === 0) {
        ctx.strokeStyle = '#388e2c';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(rx + 4, ry + 1);
        ctx.quadraticCurveTo(rx + 2, ry - 6, rx + 0.5, ry - 9.5);
        ctx.moveTo(rx + 6, ry + 1);
        ctx.quadraticCurveTo(rx + 8.5, ry - 5, rx + 10.5, ry - 8);
        ctx.stroke();
      }
    }

    // 精致 2.5D 木质小栈桥/小码头（建在东岸步道的尽头，向翡翠河面伸出！）
    this._drawWoodenJetty(ctx);
    ctx.restore();
  }

  _drawWoodenJetty(ctx) {
    // 沿等距 +X 方向从东岸伸入溪流浅水湾（稍微靠向主视角视野，一眼可见水岸小栈桥）
    const start = gridToWorld(18.7, 13.2);
    const end = gridToWorld(21.1, 13.2);
    const dx = end.wx - start.wx;
    const dy = end.wy - start.wy;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    // 桥面宽方向（沿等距 +Y）
    const perp = gridToWorld(18.7, 14.35);
    const wx = perp.wx - start.wx;
    const wy = perp.wy - start.wy;

    ctx.save();
    // 水中柔和木桥倒影
    ctx.fillStyle = 'rgba(7, 45, 78, 0.34)';
    ctx.beginPath();
    ctx.moveTo(start.wx + 3, start.wy + 9);
    ctx.lineTo(end.wx + 3, end.wy + 10);
    ctx.lineTo(end.wx + wx + 3, end.wy + wy + 10);
    ctx.lineTo(start.wx + wx + 3, start.wy + wy + 9);
    ctx.closePath();
    ctx.fill();

    // 浸入水中的木桩（带水面白色涟漪环）
    const posts = [
      { t: 0.25, side: 0 },
      { t: 0.25, side: 1 },
      { t: 0.92, side: 0 },
      { t: 0.92, side: 1 },
    ];
    for (const ps of posts) {
      const px = start.wx + dx * ps.t + wx * ps.side;
      const py = start.wy + dy * ps.t + wy * ps.side;
      // 浅水白圈
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(px, py + 8, 6.5, 3, 0, 0, Math.PI * 2);
      ctx.stroke();
      // 桥下木柱
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(px - 2.6, py - 2, 5.2, 11);
    }

    // 桥底纵梁
    ctx.strokeStyle = '#6b4226';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(start.wx + wx * 0.2, start.wy + wy * 0.2 + 2);
    ctx.lineTo(end.wx + wx * 0.2, end.wy + wy * 0.2 + 2);
    ctx.moveTo(start.wx + wx * 0.8, start.wy + wy * 0.8 + 2);
    ctx.lineTo(end.wx + wx * 0.8, end.wy + wy * 0.8 + 2);
    ctx.stroke();

    // 7 块等距原木跳板（温暖蜂蜜木色 + 细腻深木板缝）
    const planks = 7;
    for (let i = 0; i < planks; i++) {
      const t0 = i / planks + 0.02;
      const t1 = (i + 1) / planks - 0.02;
      const a = { x: start.wx + dx * t0, y: start.wy + dy * t0 };
      const b = { x: start.wx + dx * t1, y: start.wy + dy * t1 };
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x + wx, b.y + wy);
      ctx.lineTo(a.x + wx, a.y + wy);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#c48d56' : '#b57d46';
      ctx.fill();
      ctx.strokeStyle = '#6b4226';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // 木板顶边缘暖阳高光
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x + ux * 1, a.y + uy * 1);
      ctx.lineTo(a.x + wx - ux * 1, a.y + wy - uy * 1);
      ctx.stroke();
    }

    // 4 根精致桥柱顶帽与麻绳微栏
    for (const ps of posts) {
      const px = start.wx + dx * ps.t + wx * ps.side;
      const py = start.wy + dy * ps.t + wy * ps.side;
      ctx.fillStyle = '#7c4d2b';
      ctx.strokeStyle = '#452814';
      ctx.lineWidth = 1.1;
      ctx.fillRect(px - 2.6, py - 9, 5.2, 10);
      ctx.strokeRect(px - 2.6, py - 9, 5.2, 10);
      ctx.fillStyle = '#e5b880';
      ctx.beginPath();
      ctx.ellipse(px, py - 9, 3.2, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawNatureFallback(ctx, kind, wx, wy, targetH, flip) {
    // 仅在首帧异步图片未解码完成时触发的高质感水彩球冠兜底（绝不用简陋三角形！）
    ctx.save();
    ctx.translate(wx, wy);
    ctx.scale(flip, 1);
    const s = targetH / 88;
    if (kind === 'rock_cluster') {
      ctx.fillStyle = '#78716c';
      ctx.beginPath();
      ctx.ellipse(-6 * s, -10 * s, 18 * s, 12 * s, -0.1, 0, Math.PI * 2);
      ctx.ellipse(11 * s, -8 * s, 14 * s, 10 * s, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a8a29e';
      ctx.beginPath();
      ctx.ellipse(-8 * s, -14 * s, 11 * s, 6 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#57b83c';
      ctx.beginPath();
      ctx.ellipse(-3 * s, -16 * s, 8 * s, 3.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'bush_flower') {
      ctx.fillStyle = '#2d7a22';
      ctx.beginPath();
      ctx.arc(-10 * s, -10 * s, 12 * s, 0, Math.PI * 2);
      ctx.arc(10 * s, -9 * s, 11 * s, 0, Math.PI * 2);
      ctx.arc(0, -16 * s, 14 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#65c445';
      ctx.beginPath();
      ctx.arc(-4 * s, -17 * s, 9 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-6 * s, -14 * s, 2.5 * s, 0, Math.PI * 2);
      ctx.arc(7 * s, -12 * s, 2.3 * s, 0, Math.PI * 2);
      ctx.arc(1 * s, -21 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 蓬松多层暖阳林木（绝非粗糙三角形）
      ctx.fillStyle = '#734729';
      ctx.beginPath();
      ctx.roundRect(-5 * s, -24 * s, 10 * s, 26 * s, 3 * s);
      ctx.fill();
      const baseCol = kind === 'blossom' ? '#ec4899' : kind === 'pine' ? '#1f6422' : '#2d7a22';
      const midCol = kind === 'blossom' ? '#f472b6' : kind === 'pine' ? '#33882b' : '#46a335';
      const hiCol = kind === 'blossom' ? '#fbcfe8' : kind === 'pine' ? '#63c64a' : '#7ad654';
      const puffs =
        kind === 'pine'
          ? [
              [-14, -28, 16],
              [14, -27, 15],
              [0, -34, 18],
              [-10, -47, 13],
              [10, -46, 13],
              [0, -56, 14],
              [0, -68, 10],
            ]
          : [
              [-18, -38, 18],
              [18, -36, 17],
              [0, -44, 22],
              [-10, -54, 16],
              [11, -52, 15],
              [0, -60, 17],
            ];
      ctx.fillStyle = baseCol;
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(px * s, py * s, pr * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = midCol;
      for (let i = 1; i < puffs.length; i++) {
        const [px, py, pr] = puffs[i];
        ctx.beginPath();
        ctx.arc((px - 2) * s, (py - 2) * s, pr * 0.78 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = hiCol;
      const topP = puffs[puffs.length - 1];
      ctx.beginPath();
      ctx.arc((topP[0] - 3) * s, (topP[1] - 3) * s, topP[2] * 0.62 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawNatureProp(ctx, kind, wx, wy, scale = 1, flip = 1) {
    const img = this._natureImgs?.[kind];
    const baseHeightMap = {
      pine: 106,
      oak: 104,
      blossom: 100,
      rock_cluster: 48,
      bush_flower: 38,
    };
    const targetH = (baseHeightMap[kind] || 96) * scale;

    // 脚下自然草坪柔和椭圆投影
    const isSmall = kind === 'rock_cluster' || kind === 'bush_flower';
    ctx.fillStyle = 'rgba(18, 52, 12, 0.28)';
    ctx.beginPath();
    ctx.ellipse(
      wx + (isSmall ? 2 : 5) * scale,
      wy + (isSmall ? 2 : 4) * scale,
      (isSmall ? 22 : 30) * scale,
      (isSmall ? 10 : 13) * scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    if (isImgReady(img)) {
      const drawH = targetH;
      const drawW = (drawH * img.naturalWidth) / img.naturalHeight;
      ctx.save();
      ctx.translate(wx, wy + (isSmall ? 5 : 8) * scale);
      ctx.scale(flip, 1);
      ctx.drawImage(img, -drawW * 0.5, -drawH, drawW, drawH);
      ctx.restore();
    } else {
      this._drawNatureFallback(ctx, kind, wx, wy + 2 * scale, targetH, flip);
    }
  }

  _drawForestProps(ctx, rng) {
    const props = [];

    // A. 先沿溪流两岸精心布置岸边苔藓巨石、野花灌木与河畔垂树（增强水岸层次！）
    const pts = this._riverSpine.pts;
    for (let i = 2; i < pts.length - 2; i += 4) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.wx - a.wx;
      const dy = b.wy - a.wy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      // 避开木栈桥位置
      const jettyC = gridToWorld(20.2, 12.6);
      if (Math.hypot(a.wx - jettyC.wx, a.wy - jettyC.wy) < 88) continue;

      const side = i % 8 === 2 ? -1 : 1;
      const dist = 76 + rng() * 24;
      const wx = a.wx + nx * side * dist;
      const wy = a.wy + ny * side * dist;
      // 不要侵入 18x18 可建草坪内部
      const gx = 0.5 * (wx / HALF_W + wy / HALF_H);
      const gy = 0.5 * (wy / HALF_H - wx / HALF_W);
      if (gx > -1.3 && gx < GRID_SIZE + 1.3 && gy > -1.3 && gy < GRID_SIZE + 1.3) continue;

      props.push({
        wx,
        wy,
        kind: i % 3 === 0 ? 'rock_cluster' : 'bush_flower',
        scale: 0.78 + rng() * 0.36,
        flip: rng() > 0.5 ? 1 : -1,
      });
    }

    // B. 环绕 18×18 可建草坪四周的茂密森谷树林与点缀花木巨石
    for (let i = 0; i < 190; i++) {
      const gx = -7.5 + rng() * (GRID_SIZE + 15);
      const gy = -7.5 + rng() * (GRID_SIZE + 15);
      // 避开 18x18 可建草坪 + 外圈下兵安全带
      if (gx > -1.85 && gx < GRID_SIZE + 1.85 && gy > -1.85 && gy < GRID_SIZE + 1.85) continue;
      const p = gridToWorld(gx, gy);
      if (
        p.wx < BG_MIN_X + 65 ||
        p.wx > BG_MIN_X + BG_W - 65 ||
        p.wy < BG_MIN_Y + 80 ||
        p.wy > BG_MIN_Y + BG_H - 60
      ) {
        continue;
      }
      // 避开溪流主河道与浅滩
      if (this._distToRiverSpine(p.wx, p.wy) < 86) continue;
      // 适度排斥，防止两棵大树死死重叠在一起
      let tooClose = false;
      for (let j = 0; j < props.length; j++) {
        const ex = props[j];
        const minGap = ex.kind === 'rock_cluster' || ex.kind === 'bush_flower' ? 32 : 46;
        if (Math.hypot(p.wx - ex.wx, p.wy - ex.wy) < minGap) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const roll = rng();
      const kind =
        roll < 0.38
          ? 'pine'
          : roll < 0.70
            ? 'oak'
            : roll < 0.81
              ? 'blossom'
              : roll < 0.91
                ? 'rock_cluster'
                : 'bush_flower';

      props.push({
        wx: p.wx,
        wy: p.wy,
        kind,
        scale: 0.76 + rng() * 0.46,
        flip: rng() > 0.5 ? 1 : -1,
      });
    }

    // 按屏幕 Y 轴从远到近严格叠层绘制
    props.sort((a, b) => a.wy - b.wy);
    for (const pr of props) {
      this._drawNatureProp(ctx, pr.kind, pr.wx, pr.wy, pr.scale, pr.flip);
    }
  }

  // =========================================================================
  // 视口适配与坐标变换
  // =========================================================================
  resize() {
    const prevW = this.viewWidth || 1;
    const prevH = this.viewHeight || 1;
    const centerWorldX = (prevW * 0.5 - this.camera.offsetX) / this.camera.zoom;
    const centerWorldY = (prevH * 0.5 - this.camera.offsetY) / this.camera.zoom;

    const rectW =
      this.canvas.clientWidth ||
      (this.canvas.parentElement ? this.canvas.parentElement.clientWidth : 0) ||
      window.innerWidth ||
      390;
    const rectH =
      this.canvas.clientHeight ||
      (this.canvas.parentElement ? this.canvas.parentElement.clientHeight : 0) ||
      window.innerHeight ||
      844;

    this.viewWidth = Math.max(1, Math.round(rectW));
    this.viewHeight = Math.max(1, Math.round(rectH));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    const physW = Math.round(this.viewWidth * this.dpr);
    const physH = Math.round(this.viewHeight * this.dpr);
    if (this.canvas.width !== physW || this.canvas.height !== physH) {
      this.canvas.width = physW;
      this.canvas.height = physH;
    }

    this._arenaMetrics = this._computeArenaMetrics();

    if (this._hasCentered) {
      this.camera.offsetX = this.viewWidth * 0.5 - centerWorldX * this.camera.zoom;
      this.camera.offsetY = this.viewHeight * 0.5 - centerWorldY * this.camera.zoom;
      this._clampCamera();
    }
  }

  gridToScreen(gx, gy) {
    const { wx, wy } = gridToWorld(gx, gy);
    return {
      x: wx * this.camera.zoom + this.camera.offsetX,
      y: wy * this.camera.zoom + this.camera.offsetY,
    };
  }

  screenToGrid(sx, sy) {
    const wx = (sx - this.camera.offsetX) / this.camera.zoom;
    const wy = (sy - this.camera.offsetY) / this.camera.zoom;
    const gx = 0.5 * (wx / HALF_W + wy / HALF_H);
    const gy = 0.5 * (wy / HALF_H - wx / HALF_W);
    return { gx, gy };
  }

  centerOnGrid(gx = GRID_SIZE * 0.5, gy = GRID_SIZE * 0.5, zoom, isBattle = false) {
    const w = this.viewWidth || 844;
    const h = this.viewHeight || 390;
    const isLandscape = w > h;
    let targetZoom = zoom;
    if (typeof targetZoom !== 'number' || Number.isNaN(targetZoom)) {
      if (isLandscape) {
        // 横屏主城略拉远 ~10% 且重心微下移，让 5 级圣光王城光翼与顶铭牌完整落于资源栏下方
        const idealByW = isBattle ? w / 1060 : w / 915;
        const idealByH = isBattle ? h / 540 : h / 500;
        targetZoom = clamp(Math.min(idealByW, idealByH), isBattle ? 0.52 : 0.62, 1.25);
      } else {
        const idealByW = isBattle ? w / 1020 : w / 575;
        const idealByH = isBattle ? h / 580 : h / 455;
        targetZoom = clamp(Math.min(idealByW, idealByH), isBattle ? 0.36 : 0.64, 1.2);
      }
    } else {
      targetZoom = clamp(targetZoom, this.camera.minZoom, this.camera.maxZoom);
    }

    this.camera.zoom = targetZoom;
    const { wx, wy } = gridToWorld(gx, gy);
    this.camera.offsetX = w * 0.5 - wx * targetZoom;
    this.camera.offsetY = h * (isBattle ? 0.45 : isLandscape ? 0.545 : 0.49) - wy * targetZoom;
    this._hasCentered = true;
    this._clampCamera();
  }

  getCollectBubbleScreenRect(buildingType = 'goldmine') {
    if (!Array.isArray(this._collectBubbles) || this._collectBubbles.length === 0) return null;
    const hit =
      this._collectBubbles.find((item) => item.building && item.building.type === buildingType) ||
      this._collectBubbles[0];
    if (!hit) return null;
    const r = Math.max(20, Math.min(30, hit.r || 24));
    return {
      left: hit.sx - r,
      top: hit.sy - r,
      width: r * 2,
      height: r * 2,
      cx: hit.sx,
      cy: hit.sy,
    };
  }

  getBuildingScreenRect(b) {
    if (!b) return null;
    const size = getBuildingSize(b);
    const center = this.gridToScreen(b.x + size * 0.5, b.y + size * 0.5);
    const z = this.camera.zoom;
    const w = Math.max(54, size * HALF_W * 1.75 * z);
    const h = Math.max(56, (getBuildingVisualHeight(b.type, b.level) + size * HALF_H) * 1.15 * z);
    return {
      left: center.x - w * 0.5,
      top: center.y - h * 0.68,
      width: w,
      height: h,
      cx: center.x,
      cy: center.y - h * 0.18,
    };
  }

  pan(dx, dy) {
    this.camera.offsetX += dx;
    this.camera.offsetY += dy;
    this._clampCamera();
  }

  zoomAt(factor, sx, sy) {
    const oldZoom = this.camera.zoom;
    const newZoom = clamp(oldZoom * factor, this.camera.minZoom, this.camera.maxZoom);
    if (Math.abs(newZoom - oldZoom) < 1e-5) return;

    const wx = (sx - this.camera.offsetX) / oldZoom;
    const wy = (sy - this.camera.offsetY) / oldZoom;
    this.camera.zoom = newZoom;
    this.camera.offsetX = sx - wx * newZoom;
    this.camera.offsetY = sy - wy * newZoom;
    this._clampCamera();
  }

  _clampCamera() {
    const z = this.camera.zoom;
    const centerWx = (this.viewWidth * 0.5 - this.camera.offsetX) / z;
    const centerWy = (this.viewHeight * 0.5 - this.camera.offsetY) / z;

    const clampedWx = clamp(centerWx, -560, 560);
    const clampedWy = clamp(centerWy, -40, 550);

    this.camera.offsetX = this.viewWidth * 0.5 - clampedWx * z;
    this.camera.offsetY = this.viewHeight * 0.5 - clampedWy * z;
  }

  // =========================================================================
  // 6x4 生态赛博竞技场几何变换与全身人物命中检测
  // =========================================================================
  _computeArenaMetrics() {
    const w = this.viewWidth || 844;
    const h = this.viewHeight || 390;
    const isLandscape = w > h;
    if (isLandscape) {
      const topMargin = clamp(h * 0.14, 50, 72);
      const bottomMargin = clamp(h * 0.265, 98, 122);
      const availH = Math.max(146, h - topMargin - bottomMargin);
      const boardH = clamp(availH * 0.92, 146, 305);
      const bottomW = clamp(Math.min(w * 0.58, boardH * 2.15), 316, 585);
      const topY = topMargin + Math.max(0, (availH - boardH) * 0.44);
      return {
        cx: w * 0.5,
        topY,
        bottomY: topY + boardH,
        boardH,
        topW: bottomW * 0.83,
        bottomW,
        cols: 6,
        rows: 4,
      };
    }
    const bottomW = Math.min(w - 20, 520);
    const topMargin = Math.min(188, Math.max(84, h * 0.23));
    const bottomMargin = Math.min(198, Math.max(118, h * 0.25));
    const availH = Math.max(132, h - topMargin - bottomMargin);
    const maxBoardH = Math.min(286, availH);
    const minBoardH = Math.min(224, maxBoardH);
    const boardH = clamp(bottomW * 0.68, minBoardH, maxBoardH);
    const minTopY = Math.min(topMargin, Math.max(72, h - boardH - bottomMargin));
    const maxTopY = Math.max(minTopY, h - boardH - bottomMargin);
    const idealTopY = minTopY + Math.max(0, (maxTopY - minTopY) * 0.48);
    const topY = clamp(h >= 720 ? Math.max(212, idealTopY) : idealTopY, minTopY, maxTopY);
    const bottomY = topY + boardH;
    const topW = bottomW * 0.80;
    return {
      cx: w * 0.5,
      topY,
      bottomY,
      boardH,
      topW,
      bottomW,
      cols: 6,
      rows: 4,
    };
  }

  _getArenaHeroBodyHeight(heroId, scale, isBossFinal = false) {
    const m = this._arenaMetrics || this._computeArenaMetrics();
    const cellH = m.boardH / m.rows;
    const baseHeroH = HERO_HEIGHT_MAP[heroId] || 49;
    const typeMult = baseHeroH / 50;
    const bossMult = isBossFinal ? 1.1 : 1.0;
    // 兼顾 3D 手办清晰度与上下排 ≥ 8px 呼吸空气带（彻底杜绝贴排与叠星）
    const fitted = clamp(cellH * 0.68, 33, 44) * typeMult * bossMult;
    return fitted * scale;
  }

  hitTestArenaAllyToken(sx, sy, squadHeroes) {
    if (!Array.isArray(squadHeroes) || squadHeroes.length === 0) return null;
    let best = null;
    let bestScore = Infinity;
    for (const h of squadHeroes) {
      if (!h || !Number.isFinite(Number(h.col)) || !Number.isFinite(Number(h.row))) continue;
      const pos = this._arenaCellToScreen(h.col + 0.5, h.row + 0.5);
      const s = pos.scale;
      const footY = pos.y + 4.5 * s;
      const bodyH = this._getArenaHeroBodyHeight(h.heroId || 'poppy', s, Boolean(h.isCyberBossFinal));
      const cy = footY - bodyH * 0.48;
      const rx = 21 * s;
      const ry = Math.max(20 * s, bodyH * 0.58);
      const nx = (sx - pos.x) / rx;
      const ny = (sy - cy) / ry;
      const ellipDist = Math.hypot(nx, ny);
      if (ellipDist <= 1.08 && ellipDist < bestScore) {
        bestScore = ellipDist;
        best = h;
      }
    }
    return best;
  }

  _arenaCellToScreen(col, row) {
    const m = this._arenaMetrics || this._computeArenaMetrics();
    const v = row / m.rows;
    const sy = m.topY + v * m.boardH;
    const rowW = lerp(m.topW, m.bottomW, v);
    const sx = m.cx + (col / m.cols - 0.5) * rowW;
    return { x: sx, y: sy, scale: lerp(0.86, 1.08, clamp(v, 0, 1)) };
  }

  arenaScreenToCell(sx, sy) {
    const m = this._arenaMetrics || this._computeArenaMetrics();
    const v = (sy - m.topY) / m.boardH;
    if (v < -0.1 || v > 1.1) return null;
    const row = Math.floor(v * m.rows);
    const clampedV = clamp(v, 0, 1);
    const rowW = lerp(m.topW, m.bottomW, clampedV);
    const col = Math.floor(((sx - m.cx) / rowW + 0.5) * m.cols);
    if (col < 0 || col >= m.cols || row < 0 || row >= m.rows) return null;
    return { col, row, valid: row >= 2 };
  }

  // =========================================================================
  // 命中检测与主城动效
  // =========================================================================
  hitTestBuilding(sx, sy, buildings) {
    if (!Array.isArray(buildings) || buildings.length === 0) return null;

    const wx = (sx - this.camera.offsetX) / this.camera.zoom;
    const wy = (sy - this.camera.offsetY) / this.camera.zoom;
    const { gx, gy } = this.screenToGrid(sx, sy);

    const sorted = [...buildings].sort((a, b) => {
      const sa = getBuildingSize(a);
      const sb = getBuildingSize(b);
      return b.x + b.y + sb - (a.x + a.y + sa);
    });

    for (const b of sorted) {
      if (b.destroyed) continue;
      const size = getBuildingSize(b);
      const pad = size === 1 ? 0.14 : 0.08;
      if (gx >= b.x - pad && gx <= b.x + size + pad && gy >= b.y - pad && gy <= b.y + size + pad) {
        return b;
      }

      const center = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
      const halfSpanW = size * HALF_W * (size === 1 ? 0.85 : 0.78);
      const hUp = getBuildingVisualHeight(b.type, b.level) * 0.9;
      const hDown = size * HALF_H * 0.75;

      if (
        wx >= center.wx - halfSpanW &&
        wx <= center.wx + halfSpanW &&
        wy >= center.wy - hUp &&
        wy <= center.wy + hDown
      ) {
        return b;
      }
    }
    return null;
  }

  hitTestCollectBubble(sx, sy, state) {
    for (let i = this._collectBubbles.length - 1; i >= 0; i--) {
      const item = this._collectBubbles[i];
      const hitR = Math.max(item.r * 1.4, 24);
      const dx = sx - item.sx;
      const dy = sy - item.sy;
      if (dx * dx + dy * dy <= hitR * hitR) {
        return item.building;
      }
    }

    if (state && Array.isArray(state.buildings)) {
      const nowMs = Date.now();
      for (const b of state.buildings) {
        if (b.type !== 'goldmine' && b.type !== 'collector') continue;
        if (getBuildingConstructionInfo(b, nowMs)) continue;
        if (getBuildingStoredAmount(b) < 5) continue;
        const size = getBuildingSize(b);
        const pos = this.gridToScreen(b.x + size * 0.5, b.y + size * 0.5);
        const by = pos.y - (getBuildingVisualHeight(b.type, b.level) + 18) * this.camera.zoom;
        const dx = sx - pos.x;
        const dy = sy - by;
        if (dx * dx + dy * dy <= 28 * 28) {
          return b;
        }
      }
    }
    return null;
  }

  spawnVillageEffect(type, gx, gy, text) {
    const { wx, wy } = gridToWorld(gx, gy);
    const particles = [];
    const now = this._lastNowMs || Date.now();

    if (type === 'collectGold' || type === 'collectElixir') {
      const isGold = type === 'collectGold';
      for (let i = 0; i < 12; i++) {
        const ang = -Math.PI * 0.88 + (Math.PI * 0.76 * i) / 11 + (Math.random() - 0.5) * 0.2;
        const spd = 52 + Math.random() * 62;
        particles.push({
          x: wx + (Math.random() - 0.5) * 14,
          y: wy - 24 + (Math.random() - 0.5) * 10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 38,
          gravity: 155,
          size: 4.5 + Math.random() * 2.5,
          color: isGold ? '#fbbf24' : '#e879f9',
          rim: isGold ? '#fef08a' : '#f5d0fe',
          kind: isGold ? 'chip' : 'shard',
        });
      }
      this._villageEffects.push({
        type,
        wx,
        wy: wy - 38,
        text: text || (isGold ? '+金币' : '+圣水'),
        color: isGold ? '#fde047' : '#f0abfc',
        startMs: now,
        durationMs: 1180,
        particles,
      });
    } else if (type === 'buildDone' || type === 'upgrade') {
      const colors = ['#22d3ee', '#fbbf24', '#4ade80', '#f472b6', '#fef08a'];
      for (let i = 0; i < 22; i++) {
        const ang = (Math.PI * 2 * i) / 22 + Math.random() * 0.2;
        const spd = 58 + Math.random() * 88;
        particles.push({
          x: wx,
          y: wy - 30,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          gravity: 125,
          size: 4 + Math.random() * 3.2,
          color: colors[i % colors.length],
          rim: '#ffffff',
          kind: 'star',
        });
      }
      this._villageEffects.push({
        type,
        wx,
        wy: wy - 44,
        text:
          text !== undefined && text !== null
            ? text
            : type === 'upgrade'
              ? '升级完成！'
              : '建造完成！',
        color: '#fef08a',
        startMs: now,
        durationMs: 1450,
        particles,
      });
    } else {
      this._villageEffects.push({
        type: type || 'error',
        wx,
        wy: wy - 28,
        text: text || '',
        color: '#fb7185',
        startMs: now,
        durationMs: 900,
        particles,
      });
    }
  }

  // =========================================================================
  // 主城赛博生态渲染 (renderVillage)
  // =========================================================================
  renderVillage(state, uiCtx = {}) {
    const ctx = this.ctx;
    if (!ctx || !state) return;

    const nowMs = uiCtx.nowMs ?? Date.now();
    this._lastNowMs = nowMs;
    const dtSec = this._computeDt(nowMs);
    const tSec = this._toAnimSeconds(nowMs);

    this._collectBubbles.length = 0;
    this._lastBattleRef = null;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#3f882b';
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    ctx.translate(this.camera.offsetX, this.camera.offsetY);
    ctx.scale(this.camera.zoom, this.camera.zoom);

    // 1. 高精阳光森谷生态舞台与动态溪流水波
    this._drawCyberStage(ctx, tSec);

    // 2. 建造/移动模式浅白柔和网格
    const isEditing = Boolean(uiCtx.placingType || uiCtx.movingBuildingId);
    if (isEditing) {
      this._drawBuildGrid(ctx);
    }

    const buildings = Array.isArray(state.buildings) ? state.buildings : [];
    const selectedB = uiCtx.selectedId ? buildings.find((b) => b.id === uiCtx.selectedId) : null;
    if (selectedB && DEFENSE_TYPES.has(selectedB.type) && selectedB.id !== uiCtx.movingBuildingId) {
      const size = getBuildingSize(selectedB);
      this._drawDefenseRange(
        ctx,
        selectedB.type,
        selectedB.level,
        selectedB.x + size * 0.5,
        selectedB.y + size * 0.5,
        false
      );
    }

    if (uiCtx.ghostPos && (uiCtx.placingType || uiCtx.movingBuildingId)) {
      const gType =
        uiCtx.placingType || buildings.find((b) => b.id === uiCtx.movingBuildingId)?.type;
      const gLevel = uiCtx.placingType
        ? 1
        : buildings.find((b) => b.id === uiCtx.movingBuildingId)?.level || 1;
      if (gType && DEFENSE_TYPES.has(gType)) {
        const gSize = getBuildingSize({ type: gType });
        this._drawDefenseRange(
          ctx,
          gType,
          gLevel,
          uiCtx.ghostPos.gx + gSize * 0.5,
          uiCtx.ghostPos.gy + gSize * 0.5,
          !uiCtx.ghostPos.valid
        );
      }
    }

    // 3. 更新施工工匠与主城演武坪列阵英雄/小兵（自动避让建筑与城墙）
    this._updateDrones(buildings, nowMs, dtSec);
    this._updateCampUnits(state, buildings, dtSec);

    const wallSet = this._buildWallSet(buildings, uiCtx.movingBuildingId);
    const fillRatios = this._computeVillageFillRatios(state, buildings);

    // 4. 选中建筑青金全息底座高亮
    if (selectedB && selectedB.id !== uiCtx.movingBuildingId) {
      this._drawSelectionHighlight(ctx, selectedB, tSec);
    }

    // 5. 等距深度排序：建筑 + 立体全身英雄与小兵 + 施工工匠
    const renderables = [];
    for (const b of buildings) {
      const size = getBuildingSize(b);
      renderables.push({ kind: 'building', depth: b.x + b.y + size, data: b });
    }
    for (const cu of this._campUnits) {
      renderables.push({ kind: 'campUnit', depth: cu.x + cu.y + 0.14, data: cu });
    }
    for (const dr of this._drones) {
      renderables.push({ kind: 'drone', depth: dr.x + dr.y + 0.35, data: dr });
    }
    renderables.sort((a, b) => a.depth - b.depth);

    for (const item of renderables) {
      if (item.kind === 'building') {
        const b = item.data;
        const isMovingSource = b.id === uiCtx.movingBuildingId;
        const constructInfo = getBuildingConstructionInfo(b, nowMs);
        ctx.save();
        if (isMovingSource) ctx.globalAlpha = 0.32;
        this._drawBuilding(ctx, b, {
          tSec,
          nowMs,
          wallSet,
          fillRatios,
          isSelected: b.id === uiCtx.selectedId,
          constructInfo,
          isBattle: false,
        });
        ctx.restore();
      } else if (item.kind === 'drone') {
        this._drawRepairDrone(ctx, item.data, tSec);
      } else if (item.kind === 'campUnit') {
        if (item.data.isHero) {
          this._drawHeroUnit(ctx, item.data, tSec, false);
        } else {
          this._drawTroop(ctx, item.data, tSec, false);
        }
      }
    }

    // 6. 建造/移动虚影预览
    if (uiCtx.ghostPos && (uiCtx.placingType || uiCtx.movingBuildingId)) {
      const movingB = uiCtx.movingBuildingId
        ? buildings.find((b) => b.id === uiCtx.movingBuildingId)
        : null;
      const gType = uiCtx.placingType || (movingB ? movingB.type : null);
      const gLevel = movingB ? movingB.level : 1;
      if (gType) {
        this._drawGhostBuilding(ctx, gType, gLevel, uiCtx.ghostPos, wallSet, tSec, fillRatios);
      }
    }

    // 7. 前景覆盖层：施工进度条 + 资源收集圆泡 + 等级阶梯铭牌
    for (const b of buildings) {
      if (b.id === uiCtx.movingBuildingId) continue;
      const constructInfo = getBuildingConstructionInfo(b, nowMs);
      let hasBubble = false;
      if (constructInfo) {
        this._drawConstructionBar(ctx, b, constructInfo);
      } else if (b.type === 'goldmine' || b.type === 'collector') {
        hasBubble = this._drawCollectBubbleIfReady(ctx, b, tSec);
      }
      if (!constructInfo && b.type !== 'wall' && (b.id === uiCtx.selectedId || b.type === 'townhall')) {
        const size = getBuildingSize(b);
        this._drawLevelBadge(ctx, b, size, clamp(b.level || 1, 1, 5), hasBubble);
      }
    }

    // 8. 瞬态主城粒子与飘字
    this._updateAndDrawVillageEffects(ctx, nowMs, dtSec);
    ctx.restore();

    // 9. 屏幕空间柔和日光微尘与花瓣
    this._drawScreenRain(ctx, tSec, 0.85);
  }

  // =========================================================================
  // 攻城打怪 / 战役闯关 / 秘境 / 守城渲染 (renderBattle)
  // =========================================================================
  renderBattle(snapshot, uiCtx = {}) {
    const ctx = this.ctx;
    if (!ctx || !snapshot) return;

    const nowMs = uiCtx.nowMs ?? Date.now();
    this._lastNowMs = nowMs;
    const dtSec = this._computeDt(nowMs);
    const tSec = this._toAnimSeconds(nowMs);

    const buildings = Array.isArray(snapshot.buildings) ? snapshot.buildings : [];
    const effects = Array.isArray(snapshot.effects) ? snapshot.effects : [];

    this._syncBattleImpacts(snapshot, buildings, effects, dtSec);
    const shake = this._computeShakeOffset(tSec);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#3f882b';
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    ctx.translate(this.camera.offsetX + shake.x, this.camera.offsetY + shake.y);
    ctx.scale(this.camera.zoom, this.camera.zoom);

    // 1. 高精阳光森谷舞台与动态溪流
    this._drawCyberStage(ctx, tSec);

    // 2. 街头恶魔彩绘签名格
    if (Array.isArray(snapshot.paintedHexes) && snapshot.paintedHexes.length > 0) {
      this._drawPaintedHexesIso(ctx, snapshot.paintedHexes, tSec);
    }

    // 3. 禁放区提示轮廓（或守城敌军进军红虚线）
    if (uiCtx.showForbidden) {
      this._drawForbiddenZone(ctx, buildings, tSec);
    } else if (snapshot.mode === 'defense') {
      const liveB = buildings.filter((b) => !b.destroyed && !b.isWall);
      const invaders = Array.isArray(snapshot.troops) ? snapshot.troops : [];
      if (liveB.length > 0 && invaders.length > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.44)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -tSec * 22;
        for (let i = 0; i < Math.min(invaders.length, 8); i++) {
          const inv = invaders[i];
          if (inv.state === 'dead' || inv.hp <= 0) continue;
          let best = liveB[0];
          let bestD = Infinity;
          for (const b of liveB) {
            const sz = getBuildingSize(b);
            const d = Math.hypot(b.x + sz * 0.5 - inv.x, b.y + sz * 0.5 - inv.y);
            if (d < bestD) {
              bestD = d;
              best = b;
            }
          }
          const sz = getBuildingSize(best);
          const p0 = gridToWorld(inv.x, inv.y);
          const p1 = gridToWorld(best.x + sz * 0.5, best.y + sz * 0.5);
          ctx.beginPath();
          ctx.moveTo(p0.wx, p0.wy);
          ctx.lineTo(p1.wx, p1.wy);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // 下兵/法术落点悬浮圈
    if (uiCtx.hoverTile && typeof uiCtx.hoverTile.gx === 'number' && typeof uiCtx.hoverTile.gy === 'number') {
      this._drawBattleHoverIndicator(ctx, uiCtx.hoverTile, uiCtx.selectedCard, snapshot, tSec);
    }

    // 4. 地面法术阵与涂鸦溅射光斑
    const spells = Array.isArray(snapshot.spells) ? snapshot.spells : [];
    for (const sp of spells) {
      this._drawGroundSpell(ctx, sp, tSec);
    }
    this._drawGraffitiStains(ctx, dtSec);

    // 5. 被摧毁建筑废墟
    for (const b of buildings) {
      if (b.destroyed) {
        this._drawRubble(ctx, b, tSec);
      }
    }

    // 6. 深度排序渲染存活建筑 + 立体全身英雄 + 立体全身士兵 + 敌方守城怪物/BOSS
    const wallSet = this._buildWallSet(buildings, null);
    const renderables = [];
    for (const b of buildings) {
      if (b.destroyed) continue;
      const size = getBuildingSize(b);
      renderables.push({ kind: 'building', depth: b.x + b.y + size, data: b });
    }

    const troops = Array.isArray(snapshot.troops) ? snapshot.troops : [];
    this._syncUnitHitFlashes(troops, dtSec);
    for (const tr of troops) {
      if (tr.state === 'dead' || tr.hp <= 0) continue;
      renderables.push({ kind: 'unit', depth: tr.x + tr.y + 0.16, data: tr });
    }
    // 兼容若 battle.js 额外将守城怪放在 snapshot.monsters 数组
    const extraMonsters = Array.isArray(snapshot.monsters) ? snapshot.monsters : [];
    for (const mon of extraMonsters) {
      if (mon.state === 'dead' || mon.hp <= 0) continue;
      renderables.push({ kind: 'unit', depth: mon.x + mon.y + 0.18, data: { ...mon, isMonster: true } });
    }

    renderables.sort((a, b) => a.depth - b.depth);

    for (const item of renderables) {
      if (item.kind === 'building') {
        const b = item.data;
        const hpRatio = b.maxHp > 0 ? clamp(b.hp / b.maxHp, 0, 1) : 1;
        const goldFill =
          b._initialLootGold > 0 ? clamp((b.lootGold || 0) / b._initialLootGold, 0, 1) : hpRatio;
        const elixirFill =
          b._initialLootElixir > 0
            ? clamp((b.lootElixir || 0) / b._initialLootElixir, 0, 1)
            : hpRatio;
        this._drawBuilding(ctx, b, {
          tSec,
          nowMs,
          wallSet,
          fillRatios: { gold: goldFill, elixir: elixirFill },
          isSelected: false,
          constructInfo: null,
          isBattle: true,
          hpRatio,
        });
      } else {
        const u = item.data;
        if (u.isMonster || u.monsterId) {
          this._drawMonster(ctx, u, tSec);
        } else if (u.isHero || u.heroId) {
          this._drawHeroUnit(ctx, u, tSec, true);
        } else {
          this._drawTroop(ctx, u, tSec, true, snapshot.mode === 'defense' || u.team === 'enemy');
        }
      }
    }

    // 7. 上升法术能量粒子
    for (const sp of spells) {
      this._drawSpellParticles(ctx, sp, tSec);
    }

    // 8. 弹道
    const projectiles = Array.isArray(snapshot.projectiles) ? snapshot.projectiles : [];
    for (const p of projectiles) {
      this._drawProjectile(ctx, p, tSec, false);
    }

    // 9. 战斗大招特效 + 渲染器飞溅碎片
    for (const ef of effects) {
      this._drawBattleEffect(ctx, ef, tSec, false);
    }
    this._updateAndDrawLocalBattleFx(ctx, dtSec);

    // 10. 建筑血条 + 立体全身单位头顶血蓝条（留足清晰头顶空气带，永不遮脸）
    for (const b of buildings) {
      if (!b.destroyed && b.maxHp > 0 && b.hp < b.maxHp) {
        this._drawBuildingHpBar(ctx, b);
      }
    }
    const allUnits = extraMonsters.length > 0
      ? [...troops, ...extraMonsters.map((m) => ({ ...m, isMonster: true }))]
      : troops;
    for (const tr of allUnits) {
      if (tr.state === 'dead' || tr.hp <= 0) continue;
      if (tr.isMonster || tr.monsterId) {
        this._drawMonsterHpBar(ctx, tr);
      } else if (tr.isHero || tr.heroId) {
        const { wx, wy } = gridToWorld(tr.x, tr.y);
        const bossScale = tr.isCyberBossFinal ? 1.18 : 1.0;
        const heroH = (HERO_HEIGHT_MAP[tr.heroId || tr.troopId] || 49) * bossScale;
        this._drawHeroBars(ctx, wx, wy - heroH - 12, tr, 1.0, true);
      } else if (tr.maxHp > 0 && (snapshot.mode === 'defense' || tr.team === 'enemy' || tr.hp < tr.maxHp)) {
        this._drawTroopHpBar(ctx, tr, snapshot.mode === 'defense' || tr.team === 'enemy');
      }
    }

    // 11. 战斗与打怪经验/掠夺飘字
    const floatingTexts = Array.isArray(snapshot.floatingTexts) ? snapshot.floatingTexts : [];
    for (const ft of floatingTexts) {
      this._drawBattleFloatingText(ctx, ft, false);
    }

    ctx.restore();
    this._drawScreenRain(ctx, tSec, 0.65);
  }

  // =========================================================================
  // 6×4 生态赛博竞技场渲染 (renderArena)
  // =========================================================================
  renderArena(snapshot, uiCtx = {}) {
    const ctx = this.ctx;
    if (!ctx) return;

    const nowMs = uiCtx.nowMs ?? Date.now();
    this._lastNowMs = nowMs;
    const dtSec = this._computeDt(nowMs);
    const tSec = this._toAnimSeconds(nowMs);

    const m = this._computeArenaMetrics();
    this._arenaMetrics = m;

    const snap = snapshot || {};
    const effects = Array.isArray(snap.effects) ? snap.effects : [];
    this._syncArenaImpacts(snap, effects, dtSec);
    const shake = this._computeShakeOffset(tSec);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. 阳光绿野森林竞技场底色与柔洒日光
    const bgG = ctx.createLinearGradient(0, 0, 0, this.viewHeight);
    bgG.addColorStop(0, '#317324');
    bgG.addColorStop(0.32, '#51a137');
    bgG.addColorStop(0.72, '#418a2c');
    bgG.addColorStop(1, '#285e1d');
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    const sunArena = ctx.createRadialGradient(
      m.cx - 80,
      m.topY - 30,
      20,
      m.cx,
      m.topY + m.boardH * 0.45,
      Math.max(this.viewWidth, this.viewHeight) * 0.68
    );
    sunArena.addColorStop(0, 'rgba(254, 249, 195, 0.28)');
    sunArena.addColorStop(0.5, 'rgba(190, 242, 100, 0.10)');
    sunArena.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sunArena;
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    // 淡淡自然草坪小花点缀
    const rngArena = makeRng(4064);
    for (let i = 0; i < 48; i++) {
      const fx = rngArena() * this.viewWidth;
      const fy = rngArena() * this.viewHeight;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(254, 249, 195, 0.35)' : 'rgba(22, 68, 16, 0.16)';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 3.2, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(shake.x, shake.y);

    // 2. 四周高精扣透自然树木、花丛与苔藓巨石（彻底告别粗糙三角形！）
    const pTL = this._arenaCellToScreen(0, 0);
    const pTR = this._arenaCellToScreen(6, 0);
    const pBR = this._arenaCellToScreen(6, 4);
    const pBL = this._arenaCellToScreen(0, 4);

    const arenaProps = [
      { kind: 'pine', x: pTL.x - 126, y: pTL.y + 8, s: 0.72, flip: 1 },
      { kind: 'oak', x: pTL.x - 72, y: pTL.y + 18, s: 0.76, flip: -1 },
      { kind: 'blossom', x: pTL.x - 134, y: pTL.y + 84, s: 0.74, flip: 1 },
      { kind: 'rock_cluster', x: pTL.x - 62, y: pTL.y + 74, s: 0.66, flip: 1 },
      { kind: 'bush_flower', x: pBL.x - 68, y: pBL.y - 16, s: 0.68, flip: -1 },
      { kind: 'pine', x: pBL.x - 122, y: pBL.y + 4, s: 0.80, flip: 1 },
      { kind: 'oak', x: pBL.x - 164, y: pBL.y + 26, s: 0.80, flip: -1 },

      { kind: 'oak', x: pTR.x + 118, y: pTR.y + 6, s: 0.74, flip: -1 },
      { kind: 'pine', x: pTR.x + 68, y: pTR.y + 20, s: 0.78, flip: 1 },
      { kind: 'rock_cluster', x: pTR.x + 56, y: pTR.y + 78, s: 0.68, flip: -1 },
      { kind: 'blossom', x: pTR.x + 124, y: pTR.y + 88, s: 0.76, flip: -1 },
      { kind: 'bush_flower', x: pBR.x + 48, y: pBR.y - 24, s: 0.72, flip: 1 },
      { kind: 'oak', x: pBR.x + 96, y: pBR.y - 4, s: 0.84, flip: 1 },
      { kind: 'pine', x: pBR.x + 148, y: pBR.y + 24, s: 0.82, flip: -1 },
    ];
    arenaProps.sort((a, b) => a.y - b.y);
    for (const pr of arenaProps) {
      if (pr.x > -70 && pr.x < this.viewWidth + 70) {
        this._drawNatureProp(ctx, pr.kind, pr.x, pr.y, pr.s, pr.flip);
      }
    }

    // 3. 6×4 阳光石砌赛博融合立体角斗场基座
    ctx.fillStyle = 'rgba(18, 48, 12, 0.40)';
    ctx.beginPath();
    ctx.moveTo(pTL.x - 18, pTL.y - 4);
    ctx.lineTo(pTR.x + 18, pTR.y - 4);
    ctx.lineTo(pBR.x + 24, pBR.y + 26);
    ctx.lineTo(pBL.x - 24, pBL.y + 26);
    ctx.closePath();
    ctx.fill();

    // 厚重石金立体前侧壁（带青金能量嵌入线）
    ctx.beginPath();
    ctx.moveTo(pBL.x - 14, pBL.y + 8);
    ctx.lineTo(pBR.x + 14, pBR.y + 8);
    ctx.lineTo(pBR.x + 10, pBR.y + 21);
    ctx.lineTo(pBL.x - 10, pBL.y + 21);
    ctx.closePath();
    ctx.fillStyle = '#5a4938';
    ctx.fill();
    ctx.strokeStyle = '#d4b483';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 侧壁青蓝赛博能量导光细条
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(pBL.x + 8, pBL.y + 14.5);
    ctx.lineTo(pBR.x - 8, pBR.y + 14.5);
    ctx.stroke();

    // 角斗场暖砂岩白钛外框甲板
    ctx.beginPath();
    ctx.moveTo(pTL.x - 14, pTL.y - 8);
    ctx.lineTo(pTR.x + 14, pTR.y - 8);
    ctx.lineTo(pBR.x + 14, pBR.y + 8);
    ctx.lineTo(pBL.x - 14, pBL.y + 8);
    ctx.closePath();
    const deckG = ctx.createLinearGradient(0, pTL.y - 8, 0, pBL.y + 8);
    deckG.addColorStop(0, '#9b876a');
    deckG.addColorStop(1, '#7a674d');
    ctx.fillStyle = deckG;
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 内侧精致赛博青金装饰线
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(pTL.x - 9, pTL.y - 4);
    ctx.lineTo(pTR.x + 9, pTR.y - 4);
    ctx.lineTo(pBR.x + 9, pBR.y + 4);
    ctx.lineTo(pBL.x - 9, pBL.y + 4);
    ctx.closePath();
    ctx.stroke();

    // 四隅石金能源火盆柱（红=敌阵 / 青蓝=我阵）
    const drawEnergyPillar = (bx, by, bannerCol, glowCol) => {
      ctx.save();
      ctx.fillStyle = '#786855';
      ctx.strokeStyle = '#3b2e23';
      ctx.lineWidth = 1.2;
      ctx.fillRect(bx - 6, by - 14, 12, 16);
      ctx.strokeRect(bx - 6, by - 14, 12, 16);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(bx - 7.5, by - 16.5, 15, 3.5);
      const flk = Math.sin(tSec * 8 + bx) * 1.4;
      const og = ctx.createRadialGradient(bx, by - 20, 1, bx, by - 20, 10 + flk * 0.4);
      og.addColorStop(0, '#ffffff');
      og.addColorStop(0.45, glowCol);
      og.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(bx, by - 20, 10 + flk * 0.4, 0, Math.PI * 2);
      ctx.fill();
      // 小战旗
      ctx.fillStyle = bannerCol;
      ctx.beginPath();
      ctx.moveTo(bx - 4, by - 12);
      ctx.lineTo(bx + 4, by - 12);
      ctx.lineTo(bx + 4, by - 2);
      ctx.lineTo(bx, by - 5);
      ctx.lineTo(bx - 4, by - 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawEnergyPillar(pTL.x - 16, pTL.y - 2, '#dc2626', '#fb7185');
    drawEnergyPillar(pTR.x + 16, pTR.y - 2, '#dc2626', '#fb7185');
    drawEnergyPillar(pBL.x - 16, pBL.y + 4, '#0284c7', '#38bdf8');
    drawEnergyPillar(pBR.x + 16, pBR.y + 4, '#0284c7', '#38bdf8');

    // 彩绘增益格查找表
    const paintedMap = new Map();
    const paintedHexes = Array.isArray(snap.paintedHexes)
      ? snap.paintedHexes
      : Array.isArray(uiCtx.paintedHexes)
        ? uiCtx.paintedHexes
        : [];
    for (const ph of paintedHexes) {
      const c = Math.floor(ph.col ?? ph.x ?? -1);
      const r = Math.floor(ph.row ?? ph.y ?? -1);
      if (c >= 0 && c < 6 && r >= 0 && r < 4) {
        paintedMap.set(`${c},${r}`, ph);
      }
    }

    const isPrep = Boolean(uiCtx.phase === 'prep' || uiCtx.isPrep || snap.phase === 'prep');
    const hoverCell = uiCtx.hoverCell || null;
    const selectedCell = uiCtx.selectedCell || null;

    // 提前收集场上英雄并标记被占据的格子（有英雄站立的金色增益格隐藏中央文字，彻底零叠字！）
    const units = [];
    if (Array.isArray(snap.troops) && snap.troops.length > 0) {
      for (const tr of snap.troops) {
        if (tr.state === 'dead' || tr.hp <= 0) continue;
        units.push(tr);
      }
    } else if (Array.isArray(uiCtx.prepUnits)) {
      for (const u of uiCtx.prepUnits) {
        units.push({
          ...u,
          x: (u.col ?? 0) + 0.5,
          y: (u.row ?? 2) + 0.5,
          isHero: true,
          hp: u.hp ?? 100,
          maxHp: u.maxHp ?? 100,
          mana: u.mana ?? 0,
          maxMana: u.maxMana ?? 100,
          facing: u.team === 'enemy' ? Math.PI : 0,
          walkPhase: 0,
          attackAnim: 0,
        });
      }
    }
    const occupiedCells = new Set();
    for (const u of units) {
      const uc = Math.floor(u.x ?? u.col ?? -1);
      const ur = Math.floor(u.y ?? u.row ?? -1);
      if (uc >= 0 && uc < 6 && ur >= 0 && ur < 4) {
        occupiedCells.add(`${uc},${ur}`);
      }
    }

    // 4. 逐格绘制 24 个清晰石砖战棋格
    for (let row = 0; row < 4; row++) {
      const isAllyRow = row >= 2;
      for (let col = 0; col < 6; col++) {
        const a = this._arenaCellToScreen(col + 0.05, row + 0.06);
        const b = this._arenaCellToScreen(col + 0.95, row + 0.06);
        const c = this._arenaCellToScreen(col + 0.95, row + 0.94);
        const d = this._arenaCellToScreen(col + 0.05, row + 0.94);

        const cellKey = `${col},${row}`;
        const isPainted = paintedMap.has(cellKey);
        const isOccupied = occupiedCells.has(cellKey);
        const isHover = hoverCell && hoverCell.col === col && hoverCell.row === row;
        const isSel = selectedCell && selectedCell.col === col && selectedCell.row === row;

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();

        if (isHover) {
          ctx.fillStyle = isAllyRow ? 'rgba(56, 189, 248, 0.46)' : 'rgba(244, 63, 94, 0.42)';
        } else if (isSel) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.48)';
        } else if (isPainted) {
          const pulse = 0.28 + 0.12 * Math.sin(tSec * 3.8 + col + row);
          ctx.fillStyle = `rgba(245, 158, 11, ${pulse.toFixed(3)})`;
        } else {
          const alt = (col + row) % 2 === 0;
          ctx.fillStyle = isAllyRow
            ? alt
              ? '#dbe8d5'
              : '#cbdcca'
            : alt
              ? '#e6d4c8'
              : '#d8c2b4';
        }
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 251, 235, 0.42)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(a.x + 2, a.y + 1);
        ctx.lineTo(b.x - 2, b.y + 1);
        ctx.stroke();

        ctx.lineWidth = isHover || isSel ? 2.4 : isPainted ? 2.0 : 1.1;
        ctx.strokeStyle = isHover
          ? isAllyRow
            ? '#0284c7'
            : '#e11d48'
          : isSel
            ? '#d97706'
            : isPainted
              ? '#f59e0b'
              : isAllyRow
                ? 'rgba(72, 116, 86, 0.46)'
                : 'rgba(146, 76, 62, 0.42)';
        ctx.stroke();

        if (isPainted) {
          const ph = paintedMap.get(cellKey);
          const mid = this._arenaCellToScreen(col + 0.5, row + 0.5);
          ctx.save();
          if (isOccupied) {
            // 有英雄站立时仅保留柔和金辉内框 + 右上角精巧金色角标星，彻底告别中央叠字！
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.ellipse(mid.x, mid.y + 4, 18, 8.2, 0, 0, Math.PI * 2);
            ctx.stroke();
            const cornerX = b.x - 8;
            const cornerY = b.y + 8;
            ctx.fillStyle = 'rgba(120, 53, 15, 0.90)';
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(cornerX, cornerY, 5.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#fef08a';
            ctx.font = `900 7.5px ${FONT_UI}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('★', cornerX, cornerY + 0.3);
          } else {
            // 无人占据的空增益格才展示中央符文徽与 +28%攻防 引导文字
            ctx.strokeStyle = 'rgba(217, 119, 6, 0.85)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.ellipse(mid.x, mid.y - 2, 15, 7.6, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(120, 53, 15, 0.82)';
            ctx.beginPath();
            ctx.arc(mid.x, mid.y - 2.5, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.font = `900 8.5px ${FONT_UI}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('★', mid.x, mid.y - 2.2);
            if (isPrep && ph?.buffLabel) {
              ctx.font = `800 8.5px ${FONT_UI}`;
              ctx.fillStyle = 'rgba(66, 32, 6, 0.90)';
              ctx.beginPath();
              ctx.roundRect(mid.x - 25, mid.y + 6, 50, 12.5, 4);
              ctx.fill();
              ctx.fillStyle = '#fef08a';
              ctx.fillText(ph.buffLabel, mid.x, mid.y + 12.4);
            }
          }
          ctx.restore();
        }
      }
    }

    // 布阵期清晰标注「前排·肉盾/突袭」与「后排·射手/法师」
    if (isPrep && this.viewWidth > 520) {
      const r2L = this._arenaCellToScreen(0, 2.5);
      const r3L = this._arenaCellToScreen(0, 3.5);
      ctx.save();
      ctx.font = `800 10px ${FONT_UI}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const item of [
        { y: r2L.y, x: r2L.x - 26, text: '前排 · 肉盾/突袭', col: '#7dd3fc' },
        { y: r3L.y, x: r3L.x - 26, text: '后排 · 射手/法师', col: '#fda4af' },
      ]) {
        const tw = ctx.measureText(item.text).width + 14;
        ctx.fillStyle = 'rgba(26, 18, 12, 0.84)';
        ctx.beginPath();
        ctx.roundRect(item.x - tw, item.y - 10, tw, 20, 6);
        ctx.fill();
        ctx.strokeStyle = item.col;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = item.col;
        ctx.fillText(item.text, item.x - 7, item.y);
      }
      ctx.restore();
    }

    // 5. 敌我分界鎏金战线
    const midL = this._arenaCellToScreen(0, 2);
    const midR = this._arenaCellToScreen(6, 2);
    const divGrad = ctx.createLinearGradient(midL.x, midL.y, midR.x, midR.y);
    divGrad.addColorStop(0, 'rgba(251, 191, 36, 0.35)');
    divGrad.addColorStop(0.5, '#f59e0b');
    divGrad.addColorStop(1, 'rgba(251, 191, 36, 0.35)');
    ctx.strokeStyle = divGrad;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(midL.x - 10, midL.y);
    ctx.lineTo(midR.x + 10, midR.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(254, 249, 195, 0.78)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(midL.x + 14, midL.y);
    ctx.lineTo(midR.x - 14, midR.y);
    ctx.stroke();

    // 6. 按纵坐标从远到近绘制真正的 3D 全身人物
    units.sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
    if (!isPrep) {
      this._syncUnitHitFlashes(units, dtSec);
    }

    for (const u of units) {
      const pos = this._arenaCellToScreen(u.x, u.y);
      const footY = pos.y + 4.5 * pos.scale;
      const isSelectedUnit = uiCtx.selectedUid && u.uid === uiCtx.selectedUid;
      if (isSelectedUnit) {
        ctx.save();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(pos.x, footY, 21 * pos.scale, 9.5 * pos.scale, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      this._drawArenaHeroToken(ctx, u, pos.x, footY, pos.scale, tSec, !isPrep);
    }

    // 7. 竞技场弹道与大招特效
    const projectiles = Array.isArray(snap.projectiles) ? snap.projectiles : [];
    for (const p of projectiles) {
      this._drawProjectile(ctx, p, tSec, true);
    }
    for (const ef of effects) {
      this._drawBattleEffect(ctx, ef, tSec, true);
    }
    this._updateAndDrawLocalBattleFx(ctx, dtSec);

    // 8. 竞技场立体全身英雄头顶血/护盾/蓝三联条（精准置于头顶上方留足空气带，永不遮脸、永不碰上排脚底！）
    if (!isPrep) {
      for (const u of units) {
        const pos = this._arenaCellToScreen(u.x, u.y);
        const footY = pos.y + 4.5 * pos.scale;
        const bodyH = this._getArenaHeroBodyHeight(
          u.heroId || u.troopId || 'poppy',
          pos.scale,
          Boolean(u.isCyberBossFinal)
        );
        const barY = footY - bodyH - 8.0 * pos.scale;
        this._drawHeroBars(ctx, pos.x, barY, u, pos.scale * 0.85, false);
      }
    }

    // 9. 漂浮伤害/技能飘字（竞技场专属轻量防叠字排布，零糊团、零撞倒计时框）
    const floatingTexts = Array.isArray(snap.floatingTexts) ? snap.floatingTexts : [];
    this._drawArenaFloatingTexts(ctx, floatingTexts, m);

    ctx.restore();
    this._drawScreenRain(ctx, tSec, 0.5);
  }

  // =========================================================================
  // 生态舞台动态水波光影与暖阳微尘
  // =========================================================================
  _toAnimSeconds(nowMs) {
    if (nowMs > 1e11) {
      return (nowMs - this._epochMs) * 0.001;
    }
    return nowMs * 0.001;
  }

  _computeDt(nowMs) {
    if (!this._lastFrameMs || Math.abs(nowMs - this._lastFrameMs) > 5000) {
      this._lastFrameMs = nowMs;
      return 0.016;
    }
    const dt = clamp((nowMs - this._lastFrameMs) * 0.001, 0.001, 0.05);
    this._lastFrameMs = nowMs;
    return dt;
  }

  _drawCyberStage(ctx, tSec) {
    // 一旦 NATURE_PROP_DATA 图片解码就绪，自动无缝重建离屏森谷背景缓存
    if (this._bgDirty) {
      this._bgDirty = false;
      this._buildBackgroundCache();
    }
    if (this._bgCanvas) {
      ctx.drawImage(this._bgCanvas, BG_MIN_X, BG_MIN_Y, BG_W, BG_H);
    }

    // 动态漂动蜿蜒溪流波光涟漪与阳光水星微闪
    const pts = this._riverSpine.pts;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const flow = ((i / 12 + tSec * 0.032) % 1 + 1) % 1;
      const idxF = flow * (pts.length - 2);
      const idx = Math.floor(idxF);
      const frac = idxF - idx;
      const a = pts[idx];
      const b = pts[idx + 1];
      const wx = lerp(a.wx, b.wx, frac);
      const wy = lerp(a.wy, b.wy, frac);
      const dx = b.wx - a.wx;
      const dy = b.wy - a.wy;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const laneOff = ((i % 3) - 1) * 18;
      const rx = wx + nx * laneOff;
      const ry = wy + ny * laneOff;
      const segLen = 11 + Math.sin(tSec * 2.4 + i * 1.9) * 4;
      const alpha = 0.24 + 0.34 * Math.sin(tSec * 2.8 + i * 1.7);

      ctx.strokeStyle = i % 2 === 0 ? `rgba(224, 242, 254, ${alpha.toFixed(2)})` : `rgba(186, 230, 253, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(rx - ux * segLen, ry - uy * segLen);
      ctx.quadraticCurveTo(rx + nx * 2.5, ry + ny * 2.5, rx + ux * segLen, ry + uy * segLen);
      ctx.stroke();

      // 水面阳光星芒闪点
      if (i % 2 === 0) {
        const spark = Math.max(0, Math.sin(tSec * 3.6 + i * 2.3));
        if (spark > 0.55) {
          this._drawSparkleStar(ctx, rx + nx * 6, ry + ny * 6, 4.2 * spark, '#f0f9ff');
        }
      }
    }
    ctx.restore();
  }

  _drawScreenRain(ctx, tSec, intensity = 0.8) {
    // 柔美温暖的日光金微尘与白花瓣轻盈飘舞
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = this.viewWidth;
    const h = this.viewHeight;
    for (let i = 0; i < this._sunMotes.length; i++) {
      const r = this._sunMotes[i];
      const u = (((r.u + tSec * r.speedU + Math.sin(tSec * 0.85 + r.phase) * 0.015) % 1) + 1) % 1;
      const v = (((r.v + tSec * r.speedV) % 1) + 1) % 1;
      const sx = u * w;
      const sy = v * h;
      const twinkle = 0.18 + 0.24 * Math.sin(tSec * 2.1 + r.phase);
      ctx.fillStyle = r.petal ? '#fffbeb' : '#fef08a';
      ctx.globalAlpha = twinkle * clamp(intensity, 0, 1);
      ctx.beginPath();
      ctx.ellipse(sx, sy, r.size, r.size * (r.petal ? 0.58 : 1), tSec + r.phase, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawBuildGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    for (let i = 0; i <= GRID_SIZE; i++) {
      const a = gridToWorld(i, 0);
      const b = gridToWorld(i, GRID_SIZE);
      ctx.moveTo(a.wx, a.wy);
      ctx.lineTo(b.wx, b.wy);

      const c = gridToWorld(0, i);
      const d = gridToWorld(GRID_SIZE, i);
      ctx.moveTo(c.wx, c.wy);
      ctx.lineTo(d.wx, d.wy);
    }
    ctx.stroke();
    ctx.restore();
  }

  _drawDefenseRange(ctx, type, level, cx, cy, isInvalid) {
    const lvCfg = getBuildingLevelConfig(type, level);
    const range =
      lvCfg && lvCfg.range
        ? lvCfg.range
        : type === 'mortar'
          ? 9
          : type === 'archertower'
            ? 7.5
            : 6;
    const minRange = lvCfg && lvCfg.minRange ? lvCfg.minRange : type === 'mortar' ? 2.8 : 0;
    const { wx, wy } = gridToWorld(cx, cy);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(wx, wy, range * ISO_RANGE_RX, range * ISO_RANGE_RY, 0, 0, Math.PI * 2);
    ctx.fillStyle = isInvalid ? 'rgba(244, 63, 94, 0.14)' : 'rgba(34, 211, 238, 0.12)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isInvalid ? 'rgba(251, 113, 133, 0.88)' : 'rgba(103, 232, 249, 0.85)';
    ctx.stroke();

    if (minRange > 0) {
      ctx.beginPath();
      ctx.ellipse(wx, wy, minRange * ISO_RANGE_RX, minRange * ISO_RANGE_RY, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
      ctx.fill();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.92)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawSelectionHighlight(ctx, b, tSec) {
    const size = getBuildingSize(b);
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 5.2);
    const pad = 0.08 + pulse * 0.05;
    const p0 = gridToWorld(b.x - pad, b.y - pad);
    const p1 = gridToWorld(b.x + size + pad, b.y - pad);
    const p2 = gridToWorld(b.x + size + pad, b.y + size + pad);
    const p3 = gridToWorld(b.x - pad, b.y + size + pad);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0.wx, p0.wy);
    ctx.lineTo(p1.wx, p1.wy);
    ctx.lineTo(p2.wx, p2.wy);
    ctx.lineTo(p3.wx, p3.wy);
    ctx.closePath();
    ctx.fillStyle = `rgba(34, 211, 238, ${(0.18 + pulse * 0.12).toFixed(3)})`;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#67e8f9';
    ctx.stroke();

    for (const pt of [p0, p1, p2, p3]) {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(pt.wx, pt.wy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawGhostBuilding(ctx, type, level, ghostPos, wallSet, tSec, fillRatios) {
    const size = getBuildingSize({ type });
    const gx = ghostPos.gx;
    const gy = ghostPos.gy;
    const valid = Boolean(ghostPos.valid);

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
    ctx.fillStyle = valid ? 'rgba(74, 222, 128, 0.34)' : 'rgba(244, 63, 94, 0.40)';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = valid ? '#4ade80' : '#fb7185';
    ctx.stroke();

    ctx.globalAlpha = valid ? 0.85 : 0.6;
    const fakeWallSet =
      type === 'wall' ? new Set([...wallSet, `${Math.round(gx)},${Math.round(gy)}`]) : wallSet;
    this._drawBuilding(
      ctx,
      { id: '__ghost__', type, x: gx, y: gy, level, size },
      {
        tSec,
        nowMs: tSec * 1000,
        wallSet: fakeWallSet,
        fillRatios,
        isSelected: false,
        constructInfo: null,
        isBattle: false,
      }
    );
    ctx.restore();
  }

  // =========================================================================
  // 2.5D 赛博生态建筑与 1~5 级阶梯进化系统（草坪融合底座 + 独立大本营建模 + 设施升级层）
  // =========================================================================
  _drawIsoPrism(ctx, gx, gy, w, d, z0, h, topCol, leftCol, rightCol, strokeCol = OUTLINE_DARK, lineWidth = 1.1) {
    const t0 = gridToWorld(gx, gy);
    const r0 = gridToWorld(gx + w, gy);
    const b0 = gridToWorld(gx + w, gy + d);
    const l0 = gridToWorld(gx, gy + d);

    const ty0 = t0.wy - z0;
    const ry0 = r0.wy - z0;
    const by0 = b0.wy - z0;
    const ly0 = l0.wy - z0;

    const ty1 = ty0 - h;
    const ry1 = ry0 - h;
    const by1 = by0 - h;
    const ly1 = ly0 - h;

    ctx.beginPath();
    ctx.moveTo(l0.wx, ly0);
    ctx.lineTo(b0.wx, by0);
    ctx.lineTo(b0.wx, by1);
    ctx.lineTo(l0.wx, ly1);
    ctx.closePath();
    ctx.fillStyle = leftCol;
    ctx.fill();
    if (strokeCol) {
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(b0.wx, by0);
    ctx.lineTo(r0.wx, ry0);
    ctx.lineTo(r0.wx, ry1);
    ctx.lineTo(b0.wx, by1);
    ctx.closePath();
    ctx.fillStyle = rightCol;
    ctx.fill();
    if (strokeCol) {
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(t0.wx, ty1);
    ctx.lineTo(r0.wx, ry1);
    ctx.lineTo(b0.wx, by1);
    ctx.lineTo(l0.wx, ly1);
    ctx.closePath();
    ctx.fillStyle = topCol;
    ctx.fill();
    if (strokeCol) {
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  _buildWallSet(buildings, ignoreId) {
    const set = new Set();
    for (const b of buildings) {
      if (b.type !== 'wall' || b.destroyed || b.id === ignoreId) continue;
      set.add(`${Math.round(b.x)},${Math.round(b.y)}`);
    }
    return set;
  }

  _computeVillageFillRatios(state, buildings) {
    let goldCap = 0;
    let elixirCap = 0;
    for (const b of buildings) {
      if (b.status === 'building') continue;
      const cfg = getBuildingLevelConfig(b.type, b.level);
      if (!cfg || !cfg.capacity) continue;
      if (b.type === 'townhall') {
        goldCap += cfg.capacity;
        elixirCap += cfg.capacity;
      } else if (b.type === 'goldstorage') {
        goldCap += cfg.capacity;
      } else if (b.type === 'elixirstorage') {
        elixirCap += cfg.capacity;
      }
    }
    goldCap = Math.max(goldCap, 1000);
    elixirCap = Math.max(elixirCap, 1000);
    return {
      gold: clamp((state.gold || 0) / goldCap, 0, 1),
      elixir: clamp((state.elixir || 0) / elixirCap, 0, 1),
    };
  }

  // 草坪自然融合投影与地基过渡（让赛博设施自然扎根在阳光绿野里）
  _drawBuildingGrassBase(ctx, b, size, level, c, tSec) {
    const isTH = b.type === 'townhall';
    const rx = size * HALF_W * (isTH ? 0.96 : 0.90);
    const ry = size * HALF_H * (isTH ? 0.96 : 0.90);

    // 1. 柔和暖绿草坪接缝地晕（柔和过渡阴影，绝不生硬）
    const gBlend = ctx.createRadialGradient(c.wx, c.wy + 4, rx * 0.25, c.wx, c.wy + 4, rx * 1.15);
    gBlend.addColorStop(0, 'rgba(34, 72, 20, 0.38)');
    gBlend.addColorStop(0.62, 'rgba(54, 108, 32, 0.22)');
    gBlend.addColorStop(1, 'rgba(54, 108, 32, 0)');
    ctx.fillStyle = gBlend;
    ctx.beginPath();
    ctx.ellipse(c.wx + 3, c.wy + (isTH ? 9 : 6), rx * 1.12, ry * 1.12, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 极轻暖鹅卵石土垫底座（1 级质朴暖石，2+ 级开始呈现精工阶梯台基）
    const pad = 0.09;
    const p0 = gridToWorld(b.x + pad, b.y + pad);
    const p1 = gridToWorld(b.x + size - pad, b.y + pad);
    const p2 = gridToWorld(b.x + size - pad, b.y + size - pad);
    const p3 = gridToWorld(b.x + pad, b.y + size - pad);

    ctx.beginPath();
    ctx.moveTo(p0.wx, p0.wy);
    ctx.lineTo(p1.wx, p1.wy);
    ctx.lineTo(p2.wx, p2.wy);
    ctx.lineTo(p3.wx, p3.wy);
    ctx.closePath();
    ctx.fillStyle = level === 1 ? 'rgba(214, 198, 162, 0.42)' : 'rgba(226, 220, 204, 0.56)';
    ctx.fill();

    // 3. 2~5 级清晰肉眼可见的实体进化台基层次（非大本营设施，大本营另有专属 3~5 级圣光阵）
    if (!isTH && level >= 2) {
      // 2 级起：石金加厚棱面底座 + 铜金加固角柱
      const rimCol =
        level >= 5
          ? '#fbbf24'
          : level === 4
            ? '#f59e0b'
            : level === 3
              ? '#22d3ee'
              : '#c8a96e';
      const baseH = level >= 4 ? 5.5 : 4;

      // 前左 & 前右加厚台基侧壁
      ctx.beginPath();
      ctx.moveTo(p3.wx, p3.wy);
      ctx.lineTo(p2.wx, p2.wy);
      ctx.lineTo(p2.wx, p2.wy + baseH);
      ctx.lineTo(p3.wx, p3.wy + baseH);
      ctx.closePath();
      ctx.fillStyle = level >= 4 ? '#7c5a2b' : level === 3 ? '#3b5169' : '#8f7b5e';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(p2.wx, p2.wy);
      ctx.lineTo(p1.wx, p1.wy);
      ctx.lineTo(p1.wx, p1.wy + baseH);
      ctx.lineTo(p2.wx, p2.wy + baseH);
      ctx.closePath();
      ctx.fillStyle = level >= 4 ? '#5a3f1a' : level === 3 ? '#293a4d' : '#6c5b43';
      ctx.fill();

      // 棱面边框描线
      ctx.beginPath();
      ctx.moveTo(p0.wx, p0.wy);
      ctx.lineTo(p1.wx, p1.wy);
      ctx.lineTo(p2.wx, p2.wy);
      ctx.lineTo(p3.wx, p3.wy);
      ctx.closePath();
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = level >= 4 ? 2.1 : 1.6;
      ctx.stroke();

      // 四角铜金/能量加固角柱
      for (const pt of [p0, p1, p2, p3]) {
        ctx.fillStyle = level >= 4 ? '#fbbf24' : level === 3 ? '#64748b' : '#b48a4c';
        ctx.strokeStyle = '#3b2b18';
        ctx.lineWidth = 0.9;
        ctx.fillRect(pt.wx - 2.6, pt.wy - 5.5, 5.2, 6.5);
        ctx.strokeRect(pt.wx - 2.6, pt.wy - 5.5, 5.2, 6.5);
        if (level >= 3) {
          const glow = 0.55 + 0.45 * Math.sin(tSec * 4.2 + pt.wx * 0.08);
          ctx.fillStyle = level >= 4 ? `rgba(253, 224, 71, ${glow.toFixed(2)})` : `rgba(34, 211, 238, ${glow.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.wx, pt.wy - 5.8, level >= 5 ? 3.2 : 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3 级：青蓝赛博能量底环
      if (level === 3) {
        const pulse = 0.42 + 0.25 * Math.sin(tSec * 3.8 + b.x);
        ctx.strokeStyle = `rgba(34, 211, 238, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(c.wx, c.wy + 2, rx * 0.88, ry * 0.86, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 4 级：炽金能量导轨双线框 + 护盾微辉
      if (level === 4) {
        const pulse = 0.5 + 0.28 * Math.sin(tSec * 4.2 + b.y);
        ctx.strokeStyle = `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(c.wx, c.wy + 2, rx * 0.92, ry * 0.9, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(c.wx, c.wy + 2, rx * 0.78, ry * 0.75, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 5 级：流光鎏金双光环圣阵
      if (level >= 5) {
        const pulse = 0.62 + 0.3 * Math.sin(tSec * 4.6 + b.x);
        const aura = ctx.createRadialGradient(c.wx, c.wy + 2, 4, c.wx, c.wy + 2, rx * 1.02);
        aura.addColorStop(0, 'rgba(254, 240, 138, 0.26)');
        aura.addColorStop(0.65, 'rgba(251, 191, 36, 0.12)');
        aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.ellipse(c.wx, c.wy + 2, rx * 1.02, ry * 1.0, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.ellipse(c.wx, c.wy + 2, rx * 0.96, ry * 0.94, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(103, 232, 249, 0.68)';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -tSec * 16;
        ctx.beginPath();
        ctx.ellipse(c.wx, c.wy + 2, rx * 0.84, ry * 0.82, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 4. 大本营 3~5 级宏伟基底能量法阵
    if (isTH && level >= 3) {
      const pulse = 0.5 + 0.3 * Math.sin(tSec * 3.6);
      const col = level >= 5 ? '#fbbf24' : level === 4 ? '#f59e0b' : '#22d3ee';
      const thGlow = ctx.createRadialGradient(c.wx, c.wy + 6, 12, c.wx, c.wy + 6, rx * 1.08);
      thGlow.addColorStop(
        0,
        level >= 5 ? 'rgba(254, 240, 138, 0.30)' : level === 4 ? 'rgba(251, 191, 36, 0.22)' : 'rgba(34, 211, 238, 0.20)'
      );
      thGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = thGlow;
      ctx.beginPath();
      ctx.ellipse(c.wx, c.wy + 6, rx * 1.08, ry * 1.06, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = col;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = level >= 5 ? 2.6 : 1.9;
      ctx.beginPath();
      ctx.ellipse(c.wx, c.wy + 5, rx * 0.96, ry * 0.94, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (level >= 5) {
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([10, 6]);
        ctx.lineDashOffset = -tSec * 18;
        ctx.beginPath();
        ctx.ellipse(c.wx, c.wy + 5, rx * 1.04, ry * 1.02, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    }
  }

  // 建筑前缘点缀几簇细腻绿草叶轻搭底座，彻底消除贴图边界感
  _drawBuildingGrassTufts(ctx, b, size) {
    const spots = [
      gridToWorld(b.x + 0.22, b.y + size - 0.04),
      gridToWorld(b.x + size * 0.52, b.y + size + 0.02),
      gridToWorld(b.x + size - 0.16, b.y + size - 0.22),
      gridToWorld(b.x + size + 0.02, b.y + size * 0.45),
    ];
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      ctx.strokeStyle = i % 2 === 0 ? '#4ca832' : '#7ad654';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sp.wx - 2.5, sp.wy + 2);
      ctx.quadraticCurveTo(sp.wx - 4.2, sp.wy - 2, sp.wx - 5.4, sp.wy - 4);
      ctx.moveTo(sp.wx, sp.wy + 2.5);
      ctx.quadraticCurveTo(sp.wx + 0.5, sp.wy - 2.5, sp.wx + 1.5, sp.wy - 5.2);
      ctx.moveTo(sp.wx + 2.5, sp.wy + 2);
      ctx.quadraticCurveTo(sp.wx + 4.5, sp.wy - 1.8, sp.wx + 5.8, sp.wy - 3.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3~5 级设施与高本大本营顶部/侧身精致能量进化叠层
  _drawBuildingTierCrown(ctx, b, level, c, drawW, drawH, footY, tSec) {
    const isTH = b.type === 'townhall';
    const topY = footY - drawH;
    ctx.save();

    if (isTH) {
      if (level >= 4) {
        // 4~5 级大本营两侧升腾金青星辉光点
        const count = level >= 5 ? 6 : 3;
        for (let i = 0; i < count; i++) {
          const ph = ((tSec * 0.55 + i / count) % 1 + 1) % 1;
          const sx = c.wx + Math.sin(i * 2.1 + tSec * 1.4) * (drawW * 0.34);
          const sy = footY - 22 - ph * (drawH * 0.78);
          ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.88;
          this._drawSparkleStar(ctx, sx, sy, level >= 5 ? 4.4 : 3.2, i % 2 === 0 ? '#fef08a' : '#67e8f9');
        }
        ctx.globalAlpha = 1;
      }
      if (level >= 5) {
        // 5 级圣光王城顶端自带宏伟光翼王冠，在两侧轻盈点缀璀璨星辉流光不遮王冠
        const topSparkY = topY + 18 + Math.sin(tSec * 2.8) * 2.5;
        this._drawSparkleStar(ctx, c.wx - 28, topSparkY + 12, 4.5 + Math.sin(tSec * 4.5) * 1.1, '#67e8f9');
        this._drawSparkleStar(ctx, c.wx + 28, topSparkY + 12, 4.5 + Math.cos(tSec * 4.5) * 1.1, '#fef08a');
        this._drawSparkleStar(ctx, c.wx, topSparkY - 2, 5.8 + Math.sin(tSec * 5.2) * 1.2, '#fffbeb');
      }
      ctx.restore();
      return;
    }

    // 非大本营设施 3~5 级顶冠与能量演化层次
    if (level === 3) {
      // 3 级：左右对称呼吸青蓝能源晶点
      const bob = Math.sin(tSec * 3.6 + b.x) * 2.2;
      const cy = footY - drawH * 0.56 + bob;
      for (const side of [-1, 1]) {
        const px = c.wx + side * (drawW * 0.34);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.34)';
        ctx.beginPath();
        ctx.arc(px, cy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#a5f3fc';
        ctx.beginPath();
        ctx.moveTo(px, cy - 4);
        ctx.lineTo(px + 2.8, cy);
        ctx.lineTo(px, cy + 4);
        ctx.lineTo(px - 2.8, cy);
        ctx.closePath();
        ctx.fill();
      }
    } else if (level === 4) {
      // 4 级：炽金能源护盾弧纹 + 升腾金蓝晶点
      const cy = footY - drawH * 0.54;
      const pulse = 0.45 + 0.3 * Math.sin(tSec * 4.2 + b.y);
      ctx.strokeStyle = `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(c.wx, cy, drawW * 0.36, -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const ph = ((tSec * 0.65 + i * 0.33 + b.x * 0.1) % 1 + 1) % 1;
        const px = c.wx + Math.sin(i * 2.2 + tSec) * (drawW * 0.3);
        const py = footY - 14 - ph * (drawH * 0.72);
        ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.85;
        this._drawSparkleStar(ctx, px, py, 3.2, i % 2 === 0 ? '#fde047' : '#38bdf8');
      }
      ctx.globalAlpha = 1;
    } else if (level >= 5) {
      // 5 级：建筑顶端悬浮流光鎏金能量冠 + 青金双星芒（适当上提避免压盖水晶球）
      const crownLift = b.type === 'wizardtower' || b.type === 'elixirstorage' ? -3 : 4;
      const crownY = topY + crownLift + Math.sin(tSec * 3.4 + b.x) * 2.0;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.88)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(c.wx, crownY, 15, 5.4, Math.sin(tSec * 1.6) * 0.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(c.wx, crownY, 11, 3.8, -Math.sin(tSec * 1.8) * 0.2, 0, Math.PI * 2);
      ctx.stroke();
      this._drawSparkleStar(ctx, c.wx, crownY - 1, 5.2 + Math.sin(tSec * 5.2) * 1.1, '#fef9c3');
    }

    ctx.restore();
  }

  _getBuildingSprite(type, level) {
    if (type === 'townhall') {
      const lv = clamp(level || 1, 1, 5);
      const tierImg = this._townhallTierImgs?.[lv] || this._townhallTierImgs?.[String(lv)];
      if (isImgReady(tierImg)) return tierImg;
    }
    const baseImg = this._buildingImgs?.[type];
    if (isImgReady(baseImg)) return baseImg;
    return null;
  }

  _drawBuilding(ctx, b, opt) {
    const size = getBuildingSize(b);
    const level = clamp(b.level || 1, 1, 5);
    const tSec = opt.tSec || 0;

    ctx.save();
    if (opt.isBattle && b.hitFlash > 0) {
      const shake = Math.sin(tSec * 72) * 1.8 * Math.min(1, b.hitFlash * 4);
      ctx.translate(shake, 0);
    }

    if (b.type === 'wall') {
      this._drawWall(ctx, b, level, opt.wallSet, tSec);
    } else {
      const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
      // 1. 柔和草坪融合阴影与 2~5 级阶梯台基
      this._drawBuildingGrassBase(ctx, b, size, level, c, tSec);

      const sprite = this._getBuildingSprite(b.type, level);
      if (sprite) {
        const natW = sprite.naturalWidth;
        const natH = sprite.naturalHeight;
        const isTH = b.type === 'townhall';
        const baseW = isTH
          ? TH_DRAW_WIDTHS[level] || 166
          : b.type === 'wizardtower'
            ? 72
            : b.type === 'archertower'
              ? 76
              : b.type === 'collector' || b.type === 'elixirstorage'
                ? 92
                : 104;
        const drawW = isTH ? baseW : baseW * (1 + (level - 1) * 0.032);
        const drawH = (drawW * natH) / natW;
        const footY = c.wy + (isTH ? 42 : 25);

        // 战斗开火微后坐力呼吸
        const recoil = opt.isBattle && DEFENSE_TYPES.has(b.type) && (b.cooldown || 0) > 0.75 ? -1.8 : 0;
        ctx.drawImage(sprite, c.wx - drawW * 0.5, footY - drawH + recoil, drawW, drawH);

        // 建筑前缘草叶轻搭，实现草地零违和融合
        this._drawBuildingGrassTufts(ctx, b, size);

        // 动态生命力微光 + 3~5 级顶冠/能量演进
        if (!opt.constructInfo) {
          if (b.type === 'collector' || b.type === 'elixirstorage') {
            const bp = 0.24 + 0.2 * Math.sin(tSec * 4 + b.x);
            ctx.fillStyle = `rgba(240, 171, 252, ${bp.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(c.wx, footY - drawH * 0.56, 7 + Math.sin(tSec * 5) * 1.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (b.type === 'wizardtower') {
            const wp = 0.34 + 0.28 * Math.sin(tSec * 5.2 + b.y);
            ctx.fillStyle = `rgba(216, 180, 254, ${wp.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(c.wx, footY - drawH + 14, 11, 0, Math.PI * 2);
            ctx.fill();
          } else if (b.type === 'goldmine') {
            const sp = Math.max(0, Math.sin(tSec * 4.4 + b.x * 1.7));
            if (sp > 0.55) {
              this._drawSparkleStar(ctx, c.wx + 12, footY - drawH * 0.38, 4.5 * sp, '#fef08a');
            }
          }
          this._drawBuildingTierCrown(ctx, b, level, c, drawW, drawH, footY, tSec);
        }
      } else {
        // 极端兜底：赛博生态立体棱柱城堡
        this._drawBuildingFallback(ctx, b, size, level, c, tSec);
        this._drawBuildingGrassTufts(ctx, b, size);
      }
    }

    if (opt.isBattle && b.hitFlash > 0) {
      const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
      const h = getBuildingVisualHeight(b.type, level);
      ctx.fillStyle = `rgba(224, 242, 254, ${clamp(b.hitFlash * 2.2, 0, 0.52).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(c.wx, c.wy - h * 0.42, size * HALF_W * 0.48, h * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (opt.isBattle && opt.hpRatio < 0.72) {
      this._drawBattleDamageOverlay(ctx, b, size, opt.hpRatio, tSec);
    }

    if (opt.isBattle && (b.stunTimer || 0) > 0) {
      const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
      const h = getBuildingVisualHeight(b.type, level);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(c.wx, c.wy - h * 0.85, 16, 7, Math.sin(tSec * 8) * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (opt.constructInfo) {
      this._drawHoloBlueprint(ctx, b, size, tSec);
    }

    ctx.restore();
  }

  _drawBuildingFallback(ctx, b, size, level, c, tSec) {
    const h = 24 + level * 4;
    const accent = level >= 5 ? '#fbbf24' : level >= 3 ? '#22d3ee' : '#d97706';
    this._drawIsoPrism(
      ctx,
      b.x + 0.18,
      b.y + 0.18,
      size - 0.36,
      size - 0.36,
      0,
      h,
      '#e2e8f0',
      '#94a3b8',
      '#64748b',
      '#334155',
      1.2
    );
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(c.wx, c.wy - h - 6 + Math.sin(tSec * 3) * 2, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 1~5 级赛博能量石墙（1级木石低墙 → 2级合金石垛 → 3级青蓝能量连接石墙 → 4级紫晶重甲壁 → 5级鎏金光幕圣墙）
  _drawWall(ctx, b, level, wallSet, tSec) {
    const gx = Math.round(b.x);
    const gy = Math.round(b.y);
    const lv = clamp(level || 1, 1, 5);
    const hasUp = wallSet.has(`${gx},${gy - 1}`);
    const hasLeft = wallSet.has(`${gx - 1},${gy}`);
    const hasRight = wallSet.has(`${gx + 1},${gy}`);
    const hasDown = wallSet.has(`${gx},${gy + 1}`);

    const wallTiers = [
      null,
      // 1级：朴素木石低墙
      { top: '#dfd2b8', left: '#a98e6a', right: '#806848', mortar: '#543f29', cap: '#c99c62', beam: null, crystal: null, h: 15 },
      // 2级：合金石垛
      { top: '#e2e8f0', left: '#94a3b8', right: '#64748b', mortar: '#334155', cap: '#f8fafc', beam: null, crystal: '#cbd5e1', h: 18 },
      // 3级：青蓝能量连接石墙
      { top: '#e0f2fe', left: '#64748b', right: '#475569', mortar: '#1e3a5f', cap: '#bae6fd', beam: '#22d3ee', crystal: '#38bdf8', h: 20 },
      // 4级：紫晶重甲壁
      { top: '#ede9fe', left: '#4c3a6e', right: '#31224a', mortar: '#1e1033', cap: '#d8b4fe', beam: '#c084fc', crystal: '#a855f7', h: 22 },
      // 5级：鎏金光幕圣墙
      { top: '#fef9c3', left: '#d97706', right: '#92400e', mortar: '#5c2808', cap: '#fffbeb', beam: '#fbbf24', crystal: '#fde047', h: 24 },
    ];
    const st = wallTiers[lv];
    const c = gridToWorld(b.x + 0.5, b.y + 0.5);

    // 底部草坪软阴影
    ctx.fillStyle = 'rgba(20, 50, 14, 0.30)';
    ctx.beginPath();
    ctx.ellipse(c.wx + 1, c.wy + 4, 15.5, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawWallSpan = (nx, ny) => {
      const n = gridToWorld(nx + 0.5, ny + 0.5);
      const midX = (c.wx + n.wx) * 0.5;
      const midY = (c.wy + n.wy) * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(c.wx, c.wy + 1);
      ctx.lineTo(midX, midY + 1);
      ctx.lineTo(midX, midY - st.h + 4);
      ctx.lineTo(c.wx, c.wy - st.h + 4);
      ctx.closePath();
      ctx.fillStyle = nx > b.x || ny > b.y ? st.right : st.left;
      ctx.fill();
      ctx.strokeStyle = st.mortar;
      ctx.lineWidth = 1;
      ctx.stroke();

      // 墙顶缘
      ctx.strokeStyle = st.cap;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(c.wx, c.wy - st.h + 4);
      ctx.lineTo(midX, midY - st.h + 4);
      ctx.stroke();

      // 3~5 级：相邻城墙之间亮起赛博能量连接束 / 鎏金光幕！
      if (st.beam) {
        const pulse = 0.65 + 0.35 * Math.sin(tSec * 5 + gx + gy);
        if (lv >= 5) {
          // 5 级顶部悬浮鎏金透明光幕屏障
          ctx.fillStyle = `rgba(251, 191, 36, ${(0.28 * pulse).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(c.wx, c.wy - st.h + 3);
          ctx.lineTo(midX, midY - st.h + 3);
          ctx.lineTo(midX, midY - st.h - 6);
          ctx.lineTo(c.wx, c.wy - st.h - 6);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = st.beam;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = lv >= 5 ? 2.6 : 2.0;
        ctx.beginPath();
        ctx.moveTo(c.wx, c.wy - st.h * 0.55);
        ctx.lineTo(midX, midY - st.h * 0.55);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.restore();
    };

    if (hasLeft) drawWallSpan(b.x - 1, b.y);
    if (hasUp) drawWallSpan(b.x, b.y - 1);

    // 主城墙立体石墩
    this._drawIsoPrism(
      ctx,
      b.x + 0.14,
      b.y + 0.14,
      0.72,
      0.72,
      0,
      st.h,
      st.top,
      st.left,
      st.right,
      st.mortar,
      1.15
    );

    // 石砖中缝横纹（3~5 级泛微弱能量脉）
    ctx.strokeStyle = st.beam ? st.beam : st.mortar;
    ctx.globalAlpha = st.beam ? 0.72 : 0.52;
    ctx.lineWidth = st.beam ? 1.4 : 1;
    const pL = gridToWorld(b.x + 0.14, b.y + 0.86);
    const pB = gridToWorld(b.x + 0.86, b.y + 0.86);
    const pR = gridToWorld(b.x + 0.86, b.y + 0.14);
    ctx.beginPath();
    ctx.moveTo(pL.wx, pL.wy - st.h * 0.48);
    ctx.lineTo(pB.wx, pB.wy - st.h * 0.48);
    ctx.lineTo(pR.wx, pR.wy - st.h * 0.48);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 1 级木质护桩 / 2~5 级锯齿立体垛口
    if (lv === 1) {
      for (const [mx, my] of [
        [b.x + 0.18, b.y + 0.18],
        [b.x + 0.62, b.y + 0.62],
      ]) {
        this._drawIsoPrism(ctx, mx, my, 0.22, 0.22, st.h, 3.6, '#d6a469', '#8c5a30', '#69401f', '#42250e', 0.85);
      }
    } else {
      const merlons = [
        [b.x + 0.16, b.y + 0.16],
        [b.x + 0.56, b.y + 0.16],
        [b.x + 0.16, b.y + 0.56],
        [b.x + 0.56, b.y + 0.56],
      ];
      for (const [mx, my] of merlons) {
        this._drawIsoPrism(ctx, mx, my, 0.28, 0.28, st.h, 4.0, st.cap, st.left, st.right, st.mortar, 0.85);
      }
    }

    // 3~5 级顶心赛博能量晶棱
    if (st.crystal && lv >= 3) {
      const cy = c.wy - st.h - 4 + (lv >= 5 ? Math.sin(tSec * 4 + gx) * 1.3 : 0);
      ctx.fillStyle = st.crystal;
      ctx.beginPath();
      ctx.moveTo(c.wx, cy - 4.6);
      ctx.lineTo(c.wx + 3.4, cy);
      ctx.lineTo(c.wx, cy + 3.2);
      ctx.lineTo(c.wx - 3.4, cy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(c.wx, cy - 0.8, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (hasRight) drawWallSpan(b.x + 1, b.y);
    if (hasDown) drawWallSpan(b.x, b.y + 1);
  }

  _drawSparkleStar(ctx, x, y, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.28, y - r * 0.28);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x + r * 0.28, y + r * 0.28);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.28, y + r * 0.28);
    ctx.lineTo(x - r, y);
    ctx.lineTo(x - r * 0.28, y - r * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // =========================================================================
  // 施工脚手架、资源气泡、阶梯等级铭牌、工匠与主城演武坪
  // =========================================================================
  _drawHoloBlueprint(ctx, b, size, tSec) {
    const h = getBuildingVisualHeight(b.type, b.level) * 0.66;
    const pT = gridToWorld(b.x + 0.12, b.y + 0.12);
    const pR = gridToWorld(b.x + size - 0.12, b.y + 0.12);
    const pB = gridToWorld(b.x + size - 0.12, b.y + size - 0.12);
    const pL = gridToWorld(b.x + 0.12, b.y + size - 0.12);

    ctx.save();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.6;
    for (const p of [pL, pB, pR]) {
      ctx.beginPath();
      ctx.moveTo(p.wx, p.wy);
      ctx.lineTo(p.wx, p.wy - h);
      ctx.stroke();
    }
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pL.wx, pL.wy - h * 0.55);
    ctx.lineTo(pB.wx, pB.wy - h * 0.55);
    ctx.lineTo(pR.wx, pR.wy - h * 0.55);
    ctx.moveTo(pT.wx, pT.wy - h);
    ctx.lineTo(pR.wx, pR.wy - h);
    ctx.lineTo(pB.wx, pB.wy - h);
    ctx.lineTo(pL.wx, pL.wy - h);
    ctx.closePath();
    ctx.stroke();

    // 挥锤施工工匠
    const bx = pB.wx + 10;
    const by = pB.wy + 2;
    const swing = Math.sin(tSec * 12) * 0.85;
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.roundRect(bx - 4.5, by - 12, 9, 10, 3);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(bx, by - 15.5, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(bx, by - 17, 4.8, Math.PI, 0);
    ctx.fill();
    ctx.save();
    ctx.translate(bx - 4, by - 10);
    ctx.rotate(swing - 0.5);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-9, -6);
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-12, -10, 6, 4.5);
    ctx.restore();
    ctx.restore();
  }

  _drawConstructionBar(ctx, b, info) {
    const size = getBuildingSize(b);
    const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
    const h = getBuildingVisualHeight(b.type, b.level);
    const inv = clamp(1 / this.camera.zoom, 0.78, 1.32);

    ctx.save();
    ctx.translate(c.wx, c.wy - h - 10);
    ctx.scale(inv, inv);

    const w = 84;
    const barH = 11;
    const label = `${info.isUpgrade ? '升级中' : '建造中'} ${formatCountdown(info.remSec)}`;

    ctx.font = `800 11px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(28, 18, 10, 0.95)';
    ctx.strokeText(label, 0, -4);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(label, 0, -4);

    ctx.fillStyle = 'rgba(34, 22, 12, 0.9)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-w * 0.5, 0, w, barH, 4);
    ctx.fill();
    ctx.stroke();

    const fillW = Math.max(4, (w - 4) * info.progress);
    const grad = ctx.createLinearGradient(-w * 0.5, 0, w * 0.5, 0);
    grad.addColorStop(0, '#4ade80');
    grad.addColorStop(1, '#fbbf24');
    ctx.fillStyle = grad;
    ctx.fillRect(-w * 0.5 + 2, 2, fillW, barH - 4);
    ctx.restore();
  }

  _drawCollectBubbleIfReady(ctx, b, tSec) {
    const stored = getBuildingStoredAmount(b);
    const lvCfg = getBuildingLevelConfig(b.type, b.level);
    const cap = (lvCfg && lvCfg.capacity) || 300;
    const threshold = Math.min(10, Math.max(1, cap * 0.04));
    if (stored < threshold) return false;

    const isGold = b.type === 'goldmine';
    const isFull = stored >= cap * 0.9;
    const size = getBuildingSize(b);
    const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
    const bob = Math.sin(tSec * 3.8 + b.x * 1.1) * 4;
    const worldBy = c.wy - getBuildingVisualHeight(b.type, b.level) - 18 + bob;
    const inv = clamp(1 / this.camera.zoom, 0.72, 1.15);
    const r = 14.5;

    const screenX = c.wx * this.camera.zoom + this.camera.offsetX;
    const screenY = worldBy * this.camera.zoom + this.camera.offsetY;
    this._collectBubbles.push({
      building: b,
      sx: screenX,
      sy: screenY,
      r: Math.max(22, r * inv * this.camera.zoom * 1.4),
    });

    ctx.save();
    ctx.translate(c.wx, worldBy);
    ctx.scale(inv, inv);

    const ringCol = isGold ? '#f59e0b' : '#d946ef';
    const glowG = ctx.createRadialGradient(0, 0, 2, 0, 0, r + (isFull ? 10 : 6));
    glowG.addColorStop(0, isGold ? 'rgba(251, 191, 36, 0.65)' : 'rgba(232, 121, 249, 0.65)');
    glowG.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glowG;
    ctx.beginPath();
    ctx.arc(0, 0, r + (isFull ? 10 : 6), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 251, 235, 0.96)';
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isGold) {
      const cg = ctx.createRadialGradient(-2.5, -2.5, 1, 0, 0, 9.5);
      cg.addColorStop(0, '#fef9c3');
      cg.addColorStop(0.45, '#fbbf24');
      cg.addColorStop(1, '#b45309');
      ctx.fillStyle = cg;
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 6.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.font = `900 9px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 0.5);
    } else {
      ctx.fillStyle = '#d946ef';
      ctx.strokeStyle = '#701a75';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -8.5);
      ctx.bezierCurveTo(6.5, -1, 7.5, 7, 0, 8.2);
      ctx.bezierCurveTo(-7.5, 7, -6.5, -1, 0, -8.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fae8ff';
      ctx.beginPath();
      ctx.ellipse(-2.2, 1.5, 1.8, 3.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return true;
  }

  _drawLevelBadge(ctx, b, size, level, hasBubble = false) {
    const inv = clamp(1 / this.camera.zoom, 0.74, 1.16);
    const isTH = b.type === 'townhall';
    const label = isTH ? `${level}级 ${getTownHallTierName(level)}` : `${level}级`;

    let bx;
    let by;
    if (hasBubble || !isTH) {
      const front = gridToWorld(b.x + size * 0.5, b.y + size);
      bx = front.wx;
      by = front.wy + 10;
    } else {
      const topC = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
      const h = getBuildingVisualHeight(b.type, level);
      bx = topC.wx;
      by = topC.wy - h - 12;

      // 顶部资源栏安全线钳制：大本营可见时确保 1~5 级铭牌完整露在顶部资源栏下方（y >= 58）绝不被截半！
      const minScreenY = this.viewWidth > this.viewHeight ? 58 : 74;
      const centerSy = topC.wy * this.camera.zoom + this.camera.offsetY;
      const badgeSy = by * this.camera.zoom + this.camera.offsetY;
      if (badgeSy < minScreenY && centerSy > minScreenY - 10 && centerSy < this.viewHeight + 40) {
        by = (minScreenY - this.camera.offsetY) / this.camera.zoom;
      }
    }

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(inv, inv);

    ctx.font = `800 10px ${FONT_UI}`;
    const pillW = Math.max(isTH ? 76 : 32, ctx.measureText(label).width + 16);
    const pillH = 17;
    const borderCol =
      level >= 5 ? '#fbbf24' : level === 4 ? '#f59e0b' : level === 3 ? '#38bdf8' : '#fde68a';

    ctx.fillStyle = 'rgba(28, 20, 12, 0.90)';
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = isTH ? 1.7 : 1.4;
    ctx.beginPath();
    ctx.roundRect(-pillW * 0.5, -pillH * 0.5, pillW, pillH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = level >= 5 ? '#fef08a' : '#fffbeb';
    ctx.fillText(label, 0, 0.5);
    ctx.restore();
  }

  _updateDrones(buildings, nowMs, dtSec) {
    const activeSites = [];
    for (const b of buildings) {
      if (getBuildingConstructionInfo(b, nowMs)) activeSites.push(b);
    }

    for (let i = 0; i < this._drones.length; i++) {
      const dr = this._drones[i];
      dr.hoverPhase += dtSec * 4.5;
      const site = activeSites[i] || activeSites[0] || null;
      if (site) {
        const size = getBuildingSize(site);
        const goalX = site.x + (i % 2 === 0 ? size + 0.25 : -0.25);
        const goalY = site.y + size * 0.55;
        const dx = goalX - dr.x;
        const dy = goalY - dr.y;
        const dist = Math.hypot(dx, dy);
        dr.workTargetX = site.x + size * 0.5;
        dr.workTargetY = site.y + size * 0.5;
        if (dist > 0.25) {
          const step = Math.min(dist, 3.2 * dtSec);
          dr.x += (dx / dist) * step;
          dr.y += (dy / dist) * step;
          dr.facing = Math.atan2(dy, dx);
          dr.working = false;
        } else {
          dr.working = true;
          dr.facing = Math.atan2(dr.workTargetY - dr.y, dr.workTargetX - dr.x);
        }
      } else {
        dr.working = false;
      }
    }
  }

  _drawRepairDrone(ctx, dr, tSec) {
    if (!dr.working) return;
    const { wx, wy } = gridToWorld(dr.x, dr.y);

    ctx.save();
    ctx.fillStyle = 'rgba(20, 46, 14, 0.35)';
    ctx.beginPath();
    ctx.ellipse(wx, wy + 2, 7.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    const by = wy;
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#3b2410';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(wx - 4.8, by - 10.5, 9.6, 10, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(wx, by - 14, 4.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(wx, by - 15.2, 4.8, Math.PI, 0);
    ctx.fill();
    const swing = Math.sin(tSec * 14 + dr.id) * 0.95;
    ctx.save();
    ctx.translate(wx + 4.2, by - 8.5);
    ctx.rotate(swing);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(7.5, -5.5);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(5.2, -8.5, 5, 3.8);
    ctx.restore();
    if (Math.sin(tSec * 18 + dr.id) > 0.35) {
      this._drawSparkleStar(ctx, wx + 10, by - 13, 4.6, '#fef08a');
    }
    ctx.restore();
  }

  _isSpotClearOfBuildings(gx, gy, buildings, pad = 0.75) {
    if (gx < 1.1 || gx > GRID_SIZE - 1.1 || gy < 1.1 || gy > GRID_SIZE - 1.1) return false;
    const pt = gridToWorld(gx, gy);
    const unitDepth = gx + gy + 0.14;
    for (const b of buildings) {
      if (b.destroyed) continue;
      const sz = getBuildingSize(b);
      // 1. 地基占用区检测
      if (gx >= b.x - pad && gx <= b.x + sz + pad && gy >= b.y - pad && gy <= b.y + sz + pad) {
        return false;
      }
      // 2. 2.5D 建筑屋顶投影遮挡区检测：禁止英雄站在任何建筑北侧/西北侧屋顶后面被切半身穿模！
      const bDepth = b.x + b.y + sz;
      if (unitDepth < bDepth) {
        const bc = gridToWorld(b.x + sz * 0.5, b.y + sz * 0.5);
        const bH = getBuildingVisualHeight(b.type, b.level);
        const halfW = sz * HALF_W * 1.0 + 26;
        if (
          Math.abs(pt.wx - bc.wx) < halfW &&
          pt.wy >= bc.wy - bH - 28 &&
          pt.wy <= bc.wy + sz * HALF_H + 18
        ) {
          return false;
        }
      }
    }
    return true;
  }

  _findOpenSlotNear(gx, gy, buildings, usedSlots, minSpacing = 1.65) {
    const isOk = (x, y) => {
      // 严守底栏 UI 安全线（避开最南端贴近右下操作坞与左下进攻按钮的区域）
      if (x + y > 24.4) return false;
      if (!this._isSpotClearOfBuildings(x, y, buildings, 0.85)) return false;
      for (const u of usedSlots) {
        if (Math.hypot(x - u[0], y - u[1]) < minSpacing) return false;
      }
      return true;
    };
    if (isOk(gx, gy)) return [gx, gy];

    // 优先搜索城池左右开阔绿野与中南安全草坪（全部满足 sy <= 282px，离底栏 ≥ 32px，100% 完整露脚且零屋顶遮挡！）
    const foregroundCandidates = [
      [9.4, 12.8],
      [15.0, 9.0],
      [2.6, 10.4],
      [14.4, 7.0],
      [2.2, 12.4],
      [16.0, 8.2],
      [3.8, 13.2],
      [15.6, 6.4],
      [2.2, 8.4],
      [13.4, 5.4],
      [4.2, 14.8],
      [14.8, 10.2],
      [6.2, 15.2],
      [3.0, 6.4],
      [16.4, 5.2],
    ];
    for (const [cx, cy] of foregroundCandidates) {
      if (isOk(cx, cy)) return [cx, cy];
    }

    // 次级螺旋保底（依然严格校验屋顶遮挡区与底栏安全线）
    for (let rad = 1; rad <= 8; rad++) {
      const steps = rad * 8;
      for (let i = 0; i < steps; i++) {
        const ang = (Math.PI * 2 * i) / steps;
        const cx = clamp(gx + Math.cos(ang) * rad * 0.9, 1.5, GRID_SIZE - 1.5);
        const cy = clamp(gy + Math.sin(ang) * rad * 0.9, 1.5, GRID_SIZE - 1.5);
        if (isOk(cx, cy)) return [cx, cy];
      }
    }
    return [15.0, 8.8];
  }

  _updateCampUnits(state, buildings, dtSec) {
    const army = state.army || {};
    const troopKeys = ['barbarian', 'archer', 'giant', 'goblin', 'wallbreaker'];

    const squadUids = Array.isArray(state.heroSquad) ? state.heroSquad : [];
    const bench = Array.isArray(state.heroBench) ? state.heroBench : [];
    const squadHeroes = [];
    for (const uid of squadUids) {
      const h = bench.find((item) => item && item.uid === uid);
      if (h) squadHeroes.push(h);
    }

    const heroSig = squadHeroes.map((h) => `${h.uid}:${h.heroId}:${h.star}`).join(',');
    const bSig = buildings.map((b) => `${b.type}@${b.x},${b.y}:${b.level || 1}`).join(';');
    const key = `${bSig}|${troopKeys.map((k) => army[k] || 0).join(',')}|${heroSig}`;

    if (key !== this._campArmyKey) {
      this._campArmyKey = key;
      this._campUnits = [];
      const usedSlots = [];

      // 已编队英雄优先列阵在城池中南安全位（1本）及左右开阔绿野（5本满城），100% 完整露脚不贴底栏、零屋顶穿模！
      const heroSlots = [
        [9.4, 12.8],
        [15.0, 9.0],
        [2.6, 10.4],
        [14.4, 7.0],
        [2.2, 12.4],
        [16.0, 8.2],
      ];
      squadHeroes.forEach((h, idx) => {
        const pref = heroSlots[idx % heroSlots.length];
        const [bx, by] = this._findOpenSlotNear(pref[0], pref[1], buildings, usedSlots, 1.65);
        usedSlots.push([bx, by]);
        this._campUnits.push({
          isHero: true,
          heroId: h.heroId,
          star: h.star || 1,
          team: 'ally',
          homeX: bx,
          homeY: by,
          x: bx,
          y: by,
          tx: bx,
          ty: by,
          facing: Math.PI * 0.15,
          walkPhase: idx * 1.3,
          waitSec: 999,
          attackAnim: 0,
          rageTimer: 0,
          healFlash: 0,
          hitFlash: 0,
        });
      });

      // 部落士兵在演武坪左前空地巡逻，严格避让建筑与英雄
      const pool = [];
      for (const tid of troopKeys) {
        const count = Math.min(army[tid] || 0, tid === 'giant' ? 1 : 2);
        for (let i = 0; i < count; i++) pool.push(tid);
      }
      const capped = pool.slice(0, 5);
      const troopSlots = [
        [5.2, 12.2],
        [4.1, 13.3],
        [5.8, 13.7],
        [3.4, 11.9],
        [6.6, 12.6],
      ];
      for (let i = 0; i < capped.length; i++) {
        const pref = troopSlots[i % troopSlots.length];
        const [bx, by] = this._findOpenSlotNear(pref[0], pref[1], buildings, usedSlots, 1.15);
        usedSlots.push([bx, by]);
        this._campUnits.push({
          isHero: false,
          troopId: capped[i],
          homeX: bx,
          homeY: by,
          x: bx,
          y: by,
          tx: bx,
          ty: by,
          facing: 0.3,
          walkPhase: i * 1.1,
          waitSec: 1.4 + (i % 3) * 0.8,
          attackAnim: 0,
          rageTimer: 0,
          healFlash: 0,
          hitFlash: 0,
        });
      }
    }

    for (const u of this._campUnits) {
      if (u.isHero) continue;
      const dx = u.tx - u.x;
      const dy = u.ty - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.14) {
        const step = Math.min(dist, 0.85 * dtSec);
        u.x += (dx / dist) * step;
        u.y += (dy / dist) * step;
        u.facing = Math.atan2(dy, dx);
        u.walkPhase += dtSec * 6.5;
      } else {
        u.waitSec -= dtSec;
        if (u.waitSec <= 0) {
          const ang = Math.random() * Math.PI * 2;
          const r = 0.25 + Math.random() * 0.35;
          const nx = clamp(u.homeX + Math.cos(ang) * r, 1.0, GRID_SIZE - 1.0);
          const ny = clamp(u.homeY + Math.sin(ang) * r, 1.0, GRID_SIZE - 1.0);
          if (this._isSpotClearOfBuildings(nx, ny, buildings, 0.6)) {
            u.tx = nx;
            u.ty = ny;
          }
          u.waitSec = 2.4 + Math.random() * 2.5;
        }
      }
    }
  }

  _updateAndDrawVillageEffects(ctx, nowMs, dtSec) {
    if (this._villageEffects.length === 0) return;
    const inv = clamp(1 / this.camera.zoom, 0.78, 1.32);

    for (let i = this._villageEffects.length - 1; i >= 0; i--) {
      const ef = this._villageEffects[i];
      const age = nowMs - ef.startMs;
      if (age >= ef.durationMs) {
        this._villageEffects.splice(i, 1);
        continue;
      }
      const p = clamp(age / ef.durationMs, 0, 1);

      for (const pt of ef.particles) {
        pt.x += pt.vx * dtSec;
        pt.y += pt.vy * dtSec;
        pt.vy += pt.gravity * dtSec;
        ctx.save();
        ctx.globalAlpha = clamp(1 - p * 1.05, 0, 1);
        if (pt.kind === 'chip' || pt.kind === 'shard') {
          ctx.fillStyle = pt.color;
          ctx.strokeStyle = pt.rim;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y - pt.size);
          ctx.lineTo(pt.x + pt.size * 0.75, pt.y);
          ctx.lineTo(pt.x, pt.y + pt.size);
          ctx.lineTo(pt.x - pt.size * 0.75, pt.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          this._drawSparkleStar(ctx, pt.x, pt.y, pt.size * (1.2 - p * 0.5), pt.color);
        }
        ctx.restore();
      }

      if (ef.type === 'buildDone' || ef.type === 'upgrade') {
        ctx.save();
        ctx.strokeStyle = `rgba(34, 211, 238, ${(1 - p).toFixed(3)})`;
        ctx.lineWidth = 3 * (1 - p) + 1;
        ctx.beginPath();
        ctx.ellipse(ef.wx, ef.wy + 36, 18 + p * 58, 9 + p * 29, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (ef.text) {
        ctx.save();
        ctx.globalAlpha = p < 0.7 ? 1 : clamp((1 - p) / 0.3, 0, 1);
        ctx.translate(ef.wx, ef.wy - p * 36);
        ctx.scale(inv, inv);
        ctx.font = `800 15px ${FONT_UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20, 12, 6, 0.94)';
        ctx.strokeText(ef.text, 0, 0);
        ctx.fillStyle = ef.color;
        ctx.fillText(ef.text, 0, 0);
        ctx.restore();
      }
    }
  }

  // =========================================================================
  // 4.0 全地图真正立体 3D 全身人物引擎（英雄 / 士兵 / 敌方守城怪物与首领 BOSS）
  // =========================================================================
  _syncUnitHitFlashes(units, dtSec) {
    if (!Array.isArray(units) || units.length === 0) {
      this._unitHitTrack.clear();
      return;
    }
    const aliveKeys = new Set();
    for (const u of units) {
      if (!u || u.state === 'dead' || (u.hp ?? 0) <= 0) continue;
      const key = u.id || u.uid;
      if (!key) continue;
      aliveKeys.add(key);
      const curHp = Number(u.hp) || 0;
      const prev = this._unitHitTrack.get(key);
      if (!prev) {
        this._unitHitTrack.set(key, { hp: curHp, flash: 0 });
      } else {
        if (curHp < prev.hp - 0.5) {
          prev.flash = 1.0;
        } else if (prev.flash > 0) {
          prev.flash = Math.max(0, prev.flash - dtSec * 6.2);
        }
        prev.hp = curHp;
      }
    }
    if (this._unitHitTrack.size > aliveKeys.size + 16) {
      for (const k of this._unitHitTrack.keys()) {
        if (!aliveKeys.has(k)) this._unitHitTrack.delete(k);
      }
    }
  }

  _getUnitHitFlash(u) {
    const key = u && (u.id || u.uid);
    const rec = key ? this._unitHitTrack.get(key) : null;
    return Math.max(clamp(u?.hitFlash || 0, 0, 1), rec ? rec.flash : 0);
  }

  _drawTintedOverlay(ctx, img, drawX, drawY, drawW, drawH, color, alpha) {
    const fc = this._fxCanvas;
    const fctx = this._fxCtx;
    if (!fc || !fctx || !isImgReady(img) || alpha <= 0.02) return;
    const iw = Math.min(156, Math.max(24, Math.ceil(drawW)));
    const ih = Math.min(156, Math.max(24, Math.ceil(drawH)));
    fctx.clearRect(0, 0, fc.width, fc.height);
    fctx.globalCompositeOperation = 'source-over';
    fctx.drawImage(img, 0, 0, iw, ih);
    fctx.globalCompositeOperation = 'source-in';
    fctx.fillStyle = color;
    fctx.fillRect(0, 0, iw, ih);
    fctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 0.92);
    ctx.drawImage(fc, 0, 0, iw, ih, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  // 极端情况（图片尚未解码瞬间）全身站姿剪影兜底（绝非圆盘大头贴！）
  _drawFullBodyFallback(ctx, targetH, color, accent, isBoss) {
    const s = targetH / 48;
    ctx.save();
    // 躯干与战靴
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.roundRect(-8 * s, -30 * s, 16 * s, 21 * s, 4 * s);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.fillRect(-7 * s, -10 * s, 5.5 * s, 10 * s);
    ctx.fillRect(1.5 * s, -10 * s, 5.5 * s, 10 * s);
    // 头盔与面甲
    ctx.fillStyle = isBoss ? '#7f1d1d' : '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -37 * s, 7.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(-5 * s, -39 * s, 10 * s, 3 * s);
    // 标志武器轮廓
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8 * s, -16 * s);
    ctx.lineTo(17 * s, -34 * s);
    ctx.stroke();
    ctx.restore();
  }

  // 统一立体 3D 全身人物渲染核心（严格无圆盾牌、无圆盘大头贴！）
  _drawFullBodyEntity(ctx, opt) {
    const {
      img,
      targetH,
      sx,
      sy,
      flip,
      walkPhase = 0,
      isMoving = false,
      atk = 0,
      hitFlash = 0,
      castFlash = 0,
      lungeDirX = 1,
      lungeDirY = 0,
      isEnemy = false,
      ringColor = '#38bdf8',
      ringGlow = 'rgba(56, 189, 248, 0.22)',
      isBoss = false,
      isClone = false,
      rageTimer = 0,
      shield = 0,
      overchargeTimer = 0,
      stunTimer = 0,
      healFlash = 0,
      manaRatio = 0,
      roleMeta = null,
      star = 0,
      cost = 1,
      showFootStar = false,
      attackStyle = 'melee', // 'melee' | 'ranged' | 'mage' | 'boss'
      accentColor = '#fef08a',
      tSec = 0,
      seed = 0,
      scale = 1,
      isBattle = false,
    } = opt;

    const atkSin = atk > 0 ? Math.sin(atk * Math.PI) : 0;
    const castJump = castFlash > 0.04 ? Math.sin(castFlash * Math.PI) * 9.5 * scale : 0;
    const walkBounce = isMoving && atk <= 0 ? Math.abs(Math.sin(walkPhase)) * 3.8 * scale : 0;
    const walkTilt = isMoving && atk <= 0 ? Math.sin(walkPhase) * 0.075 : 0;
    const idleBreathe = Math.sin(tSec * 3.4 + seed) * 0.024;
    const atkScale = 1 + atkSin * 0.095 + castFlash * 0.06;
    const atkTilt = atkSin * 0.16 * flip;
    const lungePx = atkSin * 7.5 * scale;
    const drawX = sx + lungeDirX * lungePx;
    const drawY = sy + lungeDirY * lungePx - walkBounce - castJump;

    ctx.save();

    // 1. 施放大招瞬间：冲天能量光柱 + 扩张震波环
    if (castFlash > 0.04) {
      const pW = 20 * scale * (0.6 + castFlash * 0.65);
      const beamG = ctx.createLinearGradient(sx - pW, sy, sx + pW, sy);
      beamG.addColorStop(0, 'rgba(0, 0, 0, 0)');
      beamG.addColorStop(0.28, accentColor);
      beamG.addColorStop(0.5, '#fffbeb');
      beamG.addColorStop(0.72, accentColor);
      beamG.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = castFlash * 0.82;
      ctx.fillStyle = beamG;
      ctx.fillRect(sx - pW, sy - 148 * scale, pW * 2, 152 * scale);

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(
        sx,
        sy,
        (20 + (1 - castFlash) * 28) * scale,
        (9 + (1 - castFlash) * 12) * scale,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 2. 脚下柔和椭圆草地阴影（跃起/腾空时自然微缩变淡）
    const airFactor = clamp(1 - (walkBounce + castJump) / (36 * scale), 0.62, 1);
    const shRx = Math.max(10, targetH * 0.34) * airFactor;
    const shRy = shRx * 0.44;
    const shGrad = ctx.createRadialGradient(sx, sy + 1.5, 1, sx, sy + 1.5, shRx * 1.15);
    shGrad.addColorStop(0, `rgba(16, 42, 10, ${(0.44 * airFactor).toFixed(2)})`);
    shGrad.addColorStop(0.68, `rgba(16, 42, 10, ${(0.22 * airFactor).toFixed(2)})`);
    shGrad.addColorStop(1, 'rgba(16, 42, 10, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1.5, shRx * 1.15, shRy * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. 精致微细阵营底环（极克制、清透不抢戏）
    const ringRx = Math.max(11, targetH * 0.34);
    const ringRy = ringRx * 0.44;
    ctx.fillStyle = ringGlow;
    ctx.beginPath();
    ctx.ellipse(sx, sy, ringRx, ringRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = isBoss ? 2.2 : 1.45;
    ctx.beginPath();
    ctx.ellipse(sx, sy, ringRx, ringRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    // BOSS / 满蓝专属外环特效
    if (isBoss) {
      ctx.strokeStyle = isEnemy ? 'rgba(251, 113, 133, 0.85)' : 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -tSec * 16;
      ctx.beginPath();
      ctx.ellipse(sx, sy, ringRx * 1.28, ringRy * 1.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isBattle && manaRatio >= 0.88) {
      const mp = 0.45 + 0.45 * Math.sin(tSec * 11);
      ctx.strokeStyle = `rgba(253, 224, 71, ${mp.toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(sx, sy, ringRx * 1.18, ringRy * 1.18, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (isBattle && rageTimer > 0) {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(sx, sy, ringRx * 1.24, ringRy * 1.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. 立体 3D 全身人物精灵本体（按朝向翻转 + 呼吸/行走/前冲攻击/白闪/金闪）
    let drawW = targetH * 0.85;
    let drawH = targetH;
    ctx.save();
    if (isClone) ctx.globalAlpha = 0.72;
    ctx.translate(drawX, drawY + 2 * scale);
    ctx.rotate(walkTilt + atkTilt);
    ctx.scale(flip * atkScale * (1 - idleBreathe * 0.45), atkScale * (1 + idleBreathe));

    if (isImgReady(img)) {
      drawH = targetH;
      drawW = (drawH * img.naturalWidth) / img.naturalHeight;
      // 防止超宽武器导致单人物横向膨胀过度，微控合理纵横比上限
      const maxW = targetH * 1.28;
      if (drawW > maxW) {
        drawW = maxW;
        drawH = (drawW * img.naturalHeight) / img.naturalWidth;
      }
      ctx.drawImage(img, -drawW * 0.5, -drawH, drawW, drawH);

      // 受击瞬间精准轮廓高亮白闪脉冲
      if (hitFlash > 0.04) {
        this._drawTintedOverlay(
          ctx,
          img,
          -drawW * 0.5,
          -drawH,
          drawW,
          drawH,
          '#ffffff',
          clamp(hitFlash * 1.8, 0.25, 0.78)
        );
      } else if (castFlash > 0.12) {
        // 施放大招瞬间金色轮廓辉光
        this._drawTintedOverlay(
          ctx,
          img,
          -drawW * 0.5,
          -drawH,
          drawW,
          drawH,
          '#fef08a',
          clamp(castFlash * 0.55, 0, 0.55)
        );
      }
    } else {
      this._drawFullBodyFallback(ctx, targetH, ringColor, accentColor, isBoss);
    }

    // 全息分身扫描细纹
    if (isClone) {
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
      ctx.lineWidth = 1;
      for (let yy = -drawH + 4; yy <= -2; yy += 6) {
        ctx.beginPath();
        ctx.moveTo(-drawW * 0.35, yy + ((tSec * 14) % 6));
        ctx.lineTo(drawW * 0.35, yy + ((tSec * 14) % 6));
        ctx.stroke();
      }
    }

    // 5. 攻击瞬间武器斩击光弧 / 枪口星火 / 奥术能量脉冲（在人物朝向前方绘制）
    if (isBattle && atk > 0.12) {
      ctx.save();
      ctx.globalAlpha = clamp(atkSin * 1.15, 0, 1);
      if (attackStyle === 'ranged') {
        const mzX = drawW * 0.44;
        const mzY = -drawH * 0.54;
        this._drawSparkleStar(ctx, mzX, mzY, 9.5 * scale * atkSin + 3, '#fffbeb');
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 2.4 * scale;
        ctx.beginPath();
        ctx.moveTo(mzX, mzY);
        ctx.lineTo(mzX + 14 * scale, mzY);
        ctx.stroke();
      } else if (attackStyle === 'mage') {
        const orbX = drawW * 0.42;
        const orbY = -drawH * 0.58;
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 2.4 * scale;
        ctx.beginPath();
        ctx.arc(orbX, orbY, (6 + atkSin * 7) * scale, 0, Math.PI * 2);
        ctx.stroke();
        this._drawSparkleStar(ctx, orbX, orbY, 8 * scale, '#f5d0fe');
      } else {
        // 近战猛力新月斩击光弧（BOSS 更宽更炽烈）
        const slashR = drawH * (attackStyle === 'boss' ? 0.62 : 0.48);
        const scY = -drawH * 0.48;
        ctx.strokeStyle = attackStyle === 'boss' ? '#fb7185' : accentColor;
        ctx.lineWidth = (attackStyle === 'boss' ? 4.8 : 3.4) * scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(drawW * 0.14, scY, slashR, -0.95, 0.72);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6 * scale;
        ctx.beginPath();
        ctx.arc(drawW * 0.16, scY, slashR * 0.94, -0.82, 0.58);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore(); // 结束全身精灵变换

    // 6. 护盾光罩 / 超频闪电 / 眩晕电环 / 治疗十字
    if (isBattle && shield > 0) {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(drawX, drawY - drawH * 0.5, drawW * 0.54, drawH * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (isBattle && overchargeTimer > 0) {
      const a = 0.45 + 0.45 * Math.sin(tSec * 18);
      ctx.globalAlpha = a;
      this._drawSparkleStar(ctx, drawX - drawW * 0.36, drawY - drawH * 0.72, 4.5 * scale, '#a3e635');
      this._drawSparkleStar(ctx, drawX + drawW * 0.36, drawY - drawH * 0.36, 4.0 * scale, '#22d3ee');
      ctx.globalAlpha = 1;
    }

    if (isBattle && stunTimer > 0) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(drawX, drawY - drawH - 3, 10 * scale, 4 * scale, Math.sin(tSec * 10) * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (isBattle && healFlash > 0) {
      const a = clamp(healFlash * 1.5, 0, 0.9);
      ctx.strokeStyle = `rgba(74, 222, 128, ${a.toFixed(2)})`;
      ctx.lineWidth = 2;
      const py = drawY - drawH * 0.65 - (1 - a) * 10;
      ctx.beginPath();
      ctx.moveTo(drawX - 4, py);
      ctx.lineTo(drawX + 4, py);
      ctx.moveTo(drawX, py - 4);
      ctx.lineTo(drawX, py + 4);
      ctx.stroke();
    }

    // 7. 脚侧极简小巧职业色徽（盾/袭/射/法，贴近脚底外侧，100% 永不叠脸！）
    if (roleMeta) {
      const bx = sx - Math.max(11, ringRx * 0.86);
      const by = sy + 0.5 * scale;
      const br = clamp(5.2 * scale, 4.2, 6.2);
      ctx.fillStyle = 'rgba(24, 16, 10, 0.92)';
      ctx.strokeStyle = roleMeta.color;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = roleMeta.color;
      ctx.font = `900 ${Math.max(6, Math.round(br * 1.25))}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(roleMeta.short, bx, by + 0.35);
    }

    // 8. 脚底正前下方精巧紧凑星级（仅在备战/主城展示，战斗中收进头顶血条绝不碰下排！）
    if (showFootStar && star > 0) {
      this._drawHeroStarPip(ctx, sx, sy + 5.6 * scale, star, cost);
    }

    ctx.restore();
  }

  // 竞技场 3D 全身立体英雄
  _drawArenaHeroToken(ctx, h, sx, sy, scale, tSec, isBattle) {
    const heroId = h.heroId || h.troopId || 'poppy';
    const meta = getHeroMeta(heroId);
    const roleMeta = ROLES[meta.roleClass || 'assassin'] || ROLES.assassin;
    const costStyle = COST_COLORS[meta.cost] || COST_COLORS[1];
    const isEnemy = h.team === 'enemy';
    const targetH = this._getArenaHeroBodyHeight(heroId, scale, Boolean(h.isCyberBossFinal));

    // 竞技场真实面对面朝向：备战我方面右、敌方面左；战斗时实时随 facing 转向敌人
    let flip = isEnemy ? -1 : 1;
    let lungeDirX = 0;
    let lungeDirY = isEnemy ? 1 : -1;
    if (isBattle && typeof h.facing === 'number') {
      const fx = Math.cos(h.facing);
      const fy = Math.sin(h.facing);
      if (Math.abs(fx) > 0.08) flip = fx < 0 ? -1 : 1;
      lungeDirX = fx;
      lungeDirY = fy;
    }

    const attackStyle =
      meta.roleClass === 'marksman' ? 'ranged' : meta.roleClass === 'mage' ? 'mage' : 'melee';
    const fullImg = this._heroFullImgs?.[heroId];

    this._drawFullBodyEntity(ctx, {
      img: fullImg,
      targetH,
      sx,
      sy,
      flip,
      walkPhase: h.walkPhase || 0,
      isMoving: isBattle && h.state === 'move',
      atk: clamp(h.attackAnim || 0, 0, 1),
      hitFlash: this._getUnitHitFlash(h),
      castFlash: clamp(h.skillCastFlash || 0, 0, 1),
      lungeDirX,
      lungeDirY,
      isEnemy,
      ringColor: isEnemy ? '#fb7185' : costStyle.main,
      ringGlow: isEnemy ? 'rgba(244, 63, 94, 0.22)' : costStyle.glow,
      isBoss: Boolean(h.isCyberBossFinal),
      isClone: Boolean(h.isClone || h.isHologram),
      rageTimer: h.rageTimer || 0,
      shield: h.shield || 0,
      overchargeTimer: h.overchargeTimer || 0,
      stunTimer: h.stunTimer || 0,
      healFlash: h.healFlash || 0,
      manaRatio: clamp((h.mana || 0) / Math.max(1, h.maxMana || 100), 0, 1),
      roleMeta,
      star: h.star || 1,
      cost: meta.cost || 1,
      showFootStar: !isBattle,
      attackStyle,
      accentColor: meta.color || costStyle.main,
      tSec,
      seed: (h.x || 0) * 1.7 + (h.y || 0) * 1.3,
      scale,
      isBattle,
    });
  }

  // 主城 & 攻城战场 3D 全身立体英雄
  _drawHeroUnit(ctx, h, tSec, isBattle) {
    const { wx, wy } = gridToWorld(h.x, h.y);
    const heroId = h.heroId || h.troopId || 'poppy';
    const meta = getHeroMeta(heroId);
    const roleMeta = ROLES[meta.roleClass || 'assassin'] || ROLES.assassin;
    const costStyle = COST_COLORS[meta.cost] || COST_COLORS[1];
    const isEnemy = h.team === 'enemy';
    const bossScale = h.isCyberBossFinal ? 1.18 : 1.0;
    const targetH = (HERO_HEIGHT_MAP[heroId] || 49) * bossScale;

    const scAng = typeof h.facing === 'number' ? gridAngleToScreen(h.facing) : 0;
    const flip = Math.cos(scAng) < -0.05 ? -1 : 1;
    const attackStyle =
      meta.roleClass === 'marksman' ? 'ranged' : meta.roleClass === 'mage' ? 'mage' : 'melee';
    const fullImg = this._heroFullImgs?.[heroId];

    this._drawFullBodyEntity(ctx, {
      img: fullImg,
      targetH,
      sx: wx,
      sy: wy,
      flip,
      walkPhase: h.walkPhase || 0,
      isMoving: isBattle && h.state !== 'attack' && h.state !== 'idle',
      atk: clamp(h.attackAnim || 0, 0, 1),
      hitFlash: this._getUnitHitFlash(h),
      castFlash: clamp(h.skillCastFlash || 0, 0, 1),
      lungeDirX: Math.cos(scAng),
      lungeDirY: Math.sin(scAng) * 0.65,
      isEnemy,
      ringColor: isEnemy ? '#fb7185' : costStyle.main,
      ringGlow: isEnemy ? 'rgba(244, 63, 94, 0.22)' : costStyle.glow,
      isBoss: Boolean(h.isCyberBossFinal),
      isClone: Boolean(h.isClone || h.isHologram),
      rageTimer: h.rageTimer || 0,
      shield: h.shield || 0,
      overchargeTimer: h.overchargeTimer || 0,
      stunTimer: h.stunTimer || 0,
      healFlash: h.healFlash || 0,
      manaRatio: clamp((h.mana || 0) / Math.max(1, h.maxMana || 100), 0, 1),
      roleMeta,
      star: h.star || 1,
      cost: meta.cost || 1,
      showFootStar: !isBattle,
      attackStyle,
      accentColor: meta.color || costStyle.main,
      tSec,
      seed: (h.x || 0) * 1.9 + (h.y || 0),
      scale: bossScale,
      isBattle,
    });
  }

  // 主城 & 攻城战场 3D 全身立体士兵
  _drawTroop(ctx, tr, tSec, isBattle, isDefenseInvader = false) {
    const { wx, wy } = gridToWorld(tr.x, tr.y);
    const troopId = tr.troopId || 'barbarian';
    const cfg = TROOPS[troopId] || TROOPS.barbarian;
    const roleMeta = ROLES[cfg?.roleClass || 'assassin'] || ROLES.assassin;
    const scale = isDefenseInvader ? 1.08 : 1.0;
    const targetH = (TROOP_HEIGHT_MAP[troopId] || 35) * scale;

    const scAng = typeof tr.facing === 'number' ? gridAngleToScreen(tr.facing) : 0;
    const flip = Math.cos(scAng) < -0.05 ? -1 : 1;
    const attackStyle = troopId === 'archer' ? 'ranged' : 'melee';
    const fullImg = this._troopFullImgs?.[troopId];

    this._drawFullBodyEntity(ctx, {
      img: fullImg,
      targetH,
      sx: wx,
      sy: wy,
      flip,
      walkPhase: tr.walkPhase || 0,
      isMoving: tr.state !== 'attack' && (isBattle || Math.hypot((tr.tx ?? tr.x) - tr.x, (tr.ty ?? tr.y) - tr.y) > 0.14),
      atk: clamp(tr.attackAnim || 0, 0, 1),
      hitFlash: this._getUnitHitFlash(tr),
      castFlash: 0,
      lungeDirX: Math.cos(scAng),
      lungeDirY: Math.sin(scAng) * 0.65,
      isEnemy: isDefenseInvader,
      ringColor: isDefenseInvader ? '#fb7185' : roleMeta.color,
      ringGlow: isDefenseInvader ? 'rgba(244, 63, 94, 0.22)' : 'rgba(56, 189, 248, 0.16)',
      isBoss: false,
      isClone: false,
      rageTimer: tr.rageTimer || 0,
      shield: tr.shield || 0,
      overchargeTimer: tr.overchargeTimer || 0,
      stunTimer: tr.stunTimer || 0,
      healFlash: tr.healFlash || 0,
      manaRatio: 0,
      roleMeta,
      star: 0,
      cost: 1,
      showFootStar: false,
      attackStyle,
      accentColor: isDefenseInvader ? '#fda4af' : '#fef08a',
      tSec,
      seed: (tr.x || 0) * 2.3 + (tr.y || 0),
      scale: scale * 0.85,
      isBattle,
    });
  }

  // 4.0 新增：敌方守城怪物与城堡首领 BOSS 立体全身渲染
  _drawMonster(ctx, mon, tSec) {
    const { wx, wy } = gridToWorld(mon.x, mon.y);
    const rawId = mon.monsterId || (mon.isBoss ? 'boss_mech' : 'guardian');
    const isBoss = rawId === 'boss_mech' || Boolean(mon.isBoss) || String(rawId).includes('boss');
    const key = isBoss ? 'boss_mech' : 'guardian';
    const targetH = MONSTER_HEIGHT_MAP[key] || (isBoss ? 58 : 44);
    const scAng = typeof mon.facing === 'number' ? gridAngleToScreen(mon.facing) : Math.PI;
    const flip = Math.cos(scAng) < -0.05 ? -1 : 1;
    const fullImg = this._monsterImgs?.[key] || this._monsterImgs?.[rawId];

    // 守城怪警戒冲锋脉冲底环 / BOSS 熔核光池
    if (isBoss) {
      const pulse = 0.26 + 0.14 * Math.sin(tSec * 4.5);
      const bg = ctx.createRadialGradient(wx, wy, 4, wx, wy, 36);
      bg.addColorStop(0, `rgba(244, 63, 94, ${(pulse * 1.4).toFixed(2)})`);
      bg.addColorStop(0.6, `rgba(251, 146, 60, ${(pulse * 0.6).toFixed(2)})`);
      bg.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(wx, wy, 36, 17, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (mon.alerted) {
      const pulse = 0.35 + 0.25 * Math.sin(tSec * 7.5 + (mon.x || 0));
      ctx.strokeStyle = `rgba(251, 113, 133, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(wx, wy, 19, 8.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    this._drawFullBodyEntity(ctx, {
      img: fullImg,
      targetH,
      sx: wx,
      sy: wy,
      flip,
      walkPhase: mon.walkPhase || 0,
      isMoving: mon.state === 'move' || mon.state === 'chase' || mon.state === 'patrol',
      atk: clamp(mon.attackAnim || 0, 0, 1),
      hitFlash: this._getUnitHitFlash(mon),
      castFlash: clamp(mon.skillCastFlash || 0, 0, 1),
      lungeDirX: Math.cos(scAng),
      lungeDirY: Math.sin(scAng) * 0.65,
      isEnemy: true,
      ringColor: isBoss ? '#fbbf24' : '#f43f5e',
      ringGlow: isBoss ? 'rgba(225, 29, 72, 0.34)' : 'rgba(244, 63, 94, 0.24)',
      isBoss,
      isClone: false,
      rageTimer: 0,
      shield: mon.shield || 0,
      overchargeTimer: 0,
      stunTimer: mon.stunTimer || 0,
      healFlash: 0,
      manaRatio: 0,
      roleMeta: null,
      star: 0,
      cost: 5,
      showFootStar: false,
      attackStyle: isBoss ? 'boss' : 'melee',
      accentColor: isBoss ? '#fb923c' : '#fb7185',
      tSec,
      seed: (mon.x || 0) * 1.5 + (mon.y || 0) * 2.1,
      scale: isBoss ? 1.15 : 0.96,
      isBattle: true,
    });
  }

  _drawMonsterHpBar(ctx, mon) {
    const { wx, wy } = gridToWorld(mon.x, mon.y);
    const rawId = mon.monsterId || (mon.isBoss ? 'boss_mech' : 'guardian');
    const isBoss = rawId === 'boss_mech' || Boolean(mon.isBoss) || String(rawId).includes('boss');
    const monH = MONSTER_HEIGHT_MAP[isBoss ? 'boss_mech' : 'guardian'] || 44;
    const ratio = clamp((mon.hp || 0) / Math.max(1, mon.maxHp || 1), 0, 1);
    const w = isBoss ? 50 : 28;
    const barH = isBoss ? 5.6 : 4.2;
    const y = wy - monH - 10;

    ctx.save();
    if (isBoss) {
      // 醒目赤金 BOSS 小铭牌
      ctx.font = `900 8.5px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(76, 12, 24, 0.92)';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(wx - 22, y - 14, 44, 12, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillText('首领', wx, y - 3.2);
    }

    ctx.fillStyle = 'rgba(24, 10, 14, 0.92)';
    ctx.beginPath();
    ctx.roundRect(wx - w * 0.5 - 1.2, y - 1.2, w + 2.4, barH + 2.4, 2.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(60, 20, 26, 0.85)';
    ctx.fillRect(wx - w * 0.5, y, w, barH);
    ctx.fillStyle = isBoss ? '#f97316' : '#ef4444';
    ctx.fillRect(wx - w * 0.5, y, w * ratio, barH);
    if (isBoss) {
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(wx - w * 0.5, y, w, barH);
    }
    ctx.restore();
  }

  _drawHeroStarPip(ctx, x, y, star, cost) {
    const s = clamp(star || 1, 1, 3);
    const label = '★'.repeat(s);
    const col = s >= 3 ? '#fef08a' : s === 2 ? '#e2e8f0' : '#fdba74';
    const rim = (COST_COLORS[cost] || COST_COLORS[1]).main;
    const w = s === 3 ? 28 : s === 2 ? 21 : 14;

    ctx.save();
    ctx.fillStyle = 'rgba(18, 14, 10, 0.90)';
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.05;
    drawChamferRect(ctx, x - w * 0.5, y - 4.8, w, 9.6, 2.2);
    ctx.fill();
    ctx.stroke();

    ctx.font = `800 7.6px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    ctx.fillText(label, x, y + 0.3);
    ctx.restore();
  }

  _drawHeroBars(ctx, x, y, h, scale = 1, showStar = true) {
    const meta = getHeroMeta(h.heroId || h.troopId);
    const w = 34 * scale;
    const hpH = 4.2 * scale;
    const manaH = 2.3 * scale;
    const hpRatio = clamp((h.hp || 0) / Math.max(1, h.maxHp || 1), 0, 1);
    const shieldRatio = clamp((h.shield || 0) / Math.max(1, h.maxHp || 1), 0, 1);
    const manaRatio = clamp((h.mana || 0) / Math.max(1, h.maxMana || 100), 0, 1);
    const isEnemy = h.team === 'enemy';

    if (showStar) {
      this._drawHeroStarPip(ctx, x, y - 8.5 * scale, h.star || 1, meta.cost || 1);
    }

    ctx.save();
    const x0 = x - w * 0.5;
    ctx.fillStyle = 'rgba(24, 16, 10, 0.90)';
    ctx.beginPath();
    ctx.roundRect(x0 - 1.2, y - 1.2, w + 2.4, hpH + manaH + 3.0, 2.5);
    ctx.fill();

    ctx.fillStyle = 'rgba(42, 30, 20, 0.78)';
    ctx.fillRect(x0, y, w, hpH);

    ctx.fillStyle = isEnemy ? '#ef4444' : '#22c55e';
    ctx.fillRect(x0, y, w * hpRatio, hpH);

    if (shieldRatio > 0.01) {
      const shW = Math.min(w, w * Math.min(1, shieldRatio));
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x0, y - 2.0 * scale, shW, 1.8 * scale);
    }

    const manaY = y + hpH + 0.7;
    ctx.fillStyle = 'rgba(18, 32, 50, 0.88)';
    ctx.fillRect(x0, manaY, w, manaH);
    ctx.fillStyle = manaRatio >= 0.9 ? '#fde047' : '#38bdf8';
    ctx.fillRect(x0, manaY, w * manaRatio, manaH);

    // 竞技场战斗中不单独放头顶星牌，直接把小星标贴在血条左侧，极致节省垂直空间绝不碰上排！
    if (!showStar && (h.star || 1) >= 2) {
      const s = clamp(h.star || 1, 1, 3);
      ctx.font = `900 ${Math.max(7, Math.round(7.5 * scale))}px ${FONT_UI}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = s >= 3 ? '#fef08a' : '#e2e8f0';
      ctx.strokeStyle = 'rgba(16, 10, 6, 0.9)';
      ctx.lineWidth = 2.2;
      const starTxt = '★'.repeat(s);
      ctx.strokeText(starTxt, x0 - 2.5, y + hpH * 0.6);
      ctx.fillText(starTxt, x0 - 2.5, y + hpH * 0.6);
    }
    ctx.restore();
  }

  // =========================================================================
  // 战斗覆盖层、街头恶魔彩绘格、8 大英雄大招与弹道特效
  // =========================================================================
  _drawPaintedHexesIso(ctx, hexes, tSec) {
    const pulse = 0.18 + 0.09 * Math.sin(tSec * 4.5);
    ctx.save();
    for (const h of hexes) {
      const cx = h.x ?? (h.col ?? 0) + 0.5;
      const cy = h.y ?? (h.row ?? 0) + 0.5;
      const rad = h.radius || 2.0;
      const rx = rad * ISO_RANGE_RX * 0.72;
      const ry = rad * ISO_RANGE_RY * 0.72;
      const c = gridToWorld(cx, cy);
      const col = h.color || '#ec4899';
      const altCol = col === '#a3e635' ? '#f43f5e' : '#a3e635';

      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        const px = c.wx + Math.cos(a) * rx;
        const py = c.wy + Math.sin(a) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle =
        col === '#a3e635'
          ? `rgba(163, 230, 53, ${pulse.toFixed(3)})`
          : `rgba(236, 72, 153, ${pulse.toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.strokeStyle = altCol;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(c.wx - 12, c.wy - 6);
      ctx.lineTo(c.wx + 12, c.wy + 6);
      ctx.moveTo(c.wx + 12, c.wy - 6);
      ctx.lineTo(c.wx - 12, c.wy + 6);
      ctx.stroke();

      ctx.fillStyle = altCol;
      ctx.beginPath();
      ctx.arc(c.wx - rx * 0.45, c.wy + 4, 3, 0, Math.PI * 2);
      ctx.arc(c.wx + rx * 0.48, c.wy - 5, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawForbiddenZone(ctx, buildings, tSec) {
    const grid = this._forbiddenGrid;
    grid.fill(0);

    for (const b of buildings) {
      if (b.destroyed) continue;
      const size = getBuildingSize(b);
      const x0 = Math.max(0, Math.floor(b.x) - 1);
      const y0 = Math.max(0, Math.floor(b.y) - 1);
      const x1 = Math.min(GRID_SIZE - 1, Math.floor(b.x) + size);
      const y1 = Math.min(GRID_SIZE - 1, Math.floor(b.y) + size);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
          grid[gy * GRID_SIZE + gx] = 1;
        }
      }
    }

    const pulse = 0.5 + 0.5 * Math.sin(tSec * 4.5);
    ctx.save();
    ctx.fillStyle = `rgba(244, 63, 94, ${(0.14 + pulse * 0.06).toFixed(3)})`;
    ctx.beginPath();
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        if (!grid[gy * GRID_SIZE + gx]) continue;
        const p0 = gridToWorld(gx, gy);
        const p1 = gridToWorld(gx + 1, gy);
        const p2 = gridToWorld(gx + 1, gy + 1);
        const p3 = gridToWorld(gx, gy + 1);
        ctx.moveTo(p0.wx, p0.wy);
        ctx.lineTo(p1.wx, p1.wy);
        ctx.lineTo(p2.wx, p2.wy);
        ctx.lineTo(p3.wx, p3.wy);
        ctx.closePath();
      }
    }
    ctx.fill();

    ctx.strokeStyle = `rgba(251, 113, 133, ${(0.72 + pulse * 0.24).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        if (!grid[gy * GRID_SIZE + gx]) continue;
        if (gy === 0 || !grid[(gy - 1) * GRID_SIZE + gx]) {
          const a = gridToWorld(gx, gy);
          const b = gridToWorld(gx + 1, gy);
          ctx.moveTo(a.wx, a.wy);
          ctx.lineTo(b.wx, b.wy);
        }
        if (gy === GRID_SIZE - 1 || !grid[(gy + 1) * GRID_SIZE + gx]) {
          const a = gridToWorld(gx, gy + 1);
          const b = gridToWorld(gx + 1, gy + 1);
          ctx.moveTo(a.wx, a.wy);
          ctx.lineTo(b.wx, b.wy);
        }
        if (gx === 0 || !grid[gy * GRID_SIZE + (gx - 1)]) {
          const a = gridToWorld(gx, gy);
          const b = gridToWorld(gx, gy + 1);
          ctx.moveTo(a.wx, a.wy);
          ctx.lineTo(b.wx, b.wy);
        }
        if (gx === GRID_SIZE - 1 || !grid[gy * GRID_SIZE + (gx + 1)]) {
          const a = gridToWorld(gx + 1, gy);
          const b = gridToWorld(gx + 1, gy + 1);
          ctx.moveTo(a.wx, a.wy);
          ctx.lineTo(b.wx, b.wy);
        }
      }
    }
    ctx.stroke();

    const oT = gridToWorld(-0.78, -0.78);
    const oR = gridToWorld(GRID_SIZE + 0.78, -0.78);
    const oB = gridToWorld(GRID_SIZE + 0.78, GRID_SIZE + 0.78);
    const oL = gridToWorld(-0.78, GRID_SIZE + 0.78);
    ctx.strokeStyle = `rgba(74, 222, 128, ${(0.36 + pulse * 0.28).toFixed(3)})`;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.moveTo(oT.wx, oT.wy);
    ctx.lineTo(oR.wx, oR.wy);
    ctx.lineTo(oB.wx, oB.wy);
    ctx.lineTo(oL.wx, oL.wy);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  _drawBattleHoverIndicator(ctx, hoverTile, selectedCard, snapshot, tSec) {
    if (!selectedCard) return;
    const { wx, wy } = gridToWorld(hoverTile.gx, hoverTile.gy);
    const cardId = typeof selectedCard === 'string' ? selectedCard : selectedCard.id;
    const isSpell =
      (typeof selectedCard === 'object' && selectedCard.kind === 'spell') ||
      Boolean(cardId && SPELLS && SPELLS[cardId]);
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 8);

    ctx.save();
    if (isSpell) {
      const spDef = (SPELLS && cardId && SPELLS[cardId]) || {};
      const rad = spDef.radius || 3.6;
      const isRage = cardId === 'rage';
      ctx.beginPath();
      ctx.ellipse(wx, wy, rad * ISO_RANGE_RX, rad * ISO_RANGE_RY, 0, 0, Math.PI * 2);
      ctx.fillStyle = isRage ? 'rgba(192, 132, 252, 0.2)' : 'rgba(74, 222, 128, 0.2)';
      ctx.fill();
      ctx.strokeStyle = isRage ? '#e879f9' : '#4ade80';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
    } else {
      let valid = hoverTile.valid !== false;
      if (snapshot && typeof snapshot.isForbiddenTile === 'function') {
        valid = !snapshot.isForbiddenTile(hoverTile.gx, hoverTile.gy);
      }
      const isHeroCard = typeof selectedCard === 'object' && selectedCard.kind === 'hero';
      if (isHeroCard) {
        const meta = getHeroMeta(selectedCard.heroId || selectedCard.id);
        const col = valid ? (COST_COLORS[meta.cost] || COST_COLORS[3]).main : '#f43f5e';
        const rx = 18 + pulse * 4;
        const ry = 9 + pulse * 2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6;
          if (i === 0) ctx.moveTo(wx + Math.cos(a) * rx, wy + Math.sin(a) * ry);
          else ctx.lineTo(wx + Math.cos(a) * rx, wy + Math.sin(a) * ry);
        }
        ctx.closePath();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(wx, wy, 14 + pulse * 4, 7 + pulse * 2, 0, 0, Math.PI * 2);
        ctx.strokeStyle = valid ? '#22d3ee' : '#f43f5e';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawRubble(ctx, b, tSec) {
    const size = getBuildingSize(b);
    const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
    const rx = size * HALF_W * 0.58;
    const ry = size * HALF_H * 0.58;

    ctx.save();
    const grad = ctx.createRadialGradient(c.wx, c.wy, 2, c.wx, c.wy, rx);
    grad.addColorStop(0, 'rgba(68, 52, 36, 0.72)');
    grad.addColorStop(0.65, 'rgba(92, 74, 52, 0.42)');
    grad.addColorStop(1, 'rgba(92, 74, 52, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(c.wx, c.wy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    const count = size === 1 ? 3 : size === 3 ? 8 : 5;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + b.x * 0.7 + b.y * 1.1;
      const dist = ((i + 1) / (count + 1)) * 0.72;
      const dx = Math.cos(a) * rx * dist;
      const dy = Math.sin(a) * ry * dist;
      ctx.fillStyle = i % 3 === 0 ? '#a89f91' : i % 3 === 1 ? '#7c5333' : '#d6cbb9';
      ctx.strokeStyle = '#443528';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.roundRect(c.wx + dx - 4, c.wy + dy - 2.5, 8, 5, 1.5);
      ctx.fill();
      ctx.stroke();
    }

    if (size >= 2 && Math.sin(tSec * 7 + b.x * 3) > 0.72) {
      this._drawSparkleStar(ctx, c.wx + 2, c.wy - 4, 4, '#fb923c');
    }
    ctx.restore();
  }

  _drawBattleDamageOverlay(ctx, b, size, hpRatio, tSec) {
    const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
    const h = getBuildingVisualHeight(b.type, b.level);

    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.78)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(c.wx - 8, c.wy - h * 0.25);
    ctx.lineTo(c.wx - 2, c.wy - h * 0.42);
    ctx.lineTo(c.wx + 5, c.wy - h * 0.34);
    ctx.stroke();

    const sm1 = (tSec * 1.2 + b.x * 0.4) % 1;
    ctx.fillStyle = `rgba(30, 41, 59, ${(0.5 * (1 - sm1)).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(c.wx + Math.sin(sm1 * 6) * 4, c.wy - h * 0.55 - sm1 * 22, 4 + sm1 * 7, 0, Math.PI * 2);
    ctx.fill();

    if (hpRatio < 0.38) {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(c.wx + 3, c.wy - h * 0.44, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(c.wx + 3, c.wy - h * 0.46, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawGroundSpell(ctx, sp, tSec) {
    const { wx, wy } = gridToWorld(sp.x, sp.y);
    const radius = sp.radius || 3.6;
    const rx = radius * ISO_RANGE_RX;
    const ry = radius * ISO_RANGE_RY;
    const fade = sp.duration > 0 ? clamp(sp.remaining / Math.min(1.2, sp.duration), 0, 1) : 1;
    const isRage = sp.spellId === 'rage';

    ctx.save();
    ctx.globalAlpha = fade;
    const grad = ctx.createRadialGradient(wx, wy, rx * 0.1, wx, wy, rx);
    if (isRage) {
      grad.addColorStop(0, 'rgba(217, 70, 239, 0.38)');
      grad.addColorStop(0.65, 'rgba(147, 51, 234, 0.22)');
      grad.addColorStop(1, 'rgba(126, 34, 206, 0.02)');
    } else {
      grad.addColorStop(0, 'rgba(74, 222, 128, 0.36)');
      grad.addColorStop(0.65, 'rgba(34, 211, 238, 0.2)');
      grad.addColorStop(1, 'rgba(34, 211, 238, 0.02)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(wx, wy);
    ctx.scale(1, 0.5);
    ctx.rotate(tSec * (isRage ? 1.8 : -1.1));
    ctx.strokeStyle = isRage ? '#f0abfc' : '#4ade80';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.94, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = isRage ? '#f43f5e' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  _drawSpellParticles(ctx, sp, tSec) {
    const { wx, wy } = gridToWorld(sp.x, sp.y);
    const radius = sp.radius || 3.6;
    const rx = radius * ISO_RANGE_RX * 0.75;
    const ry = radius * ISO_RANGE_RY * 0.75;
    const fade = sp.duration > 0 ? clamp(sp.remaining / Math.min(1.0, sp.duration), 0, 1) : 1;
    const isRage = sp.spellId === 'rage';

    ctx.save();
    for (let i = 0; i < 7; i++) {
      const phase = (tSec * (isRage ? 1.3 : 0.95) + i * 0.143) % 1;
      const ang = i * 2.1 + tSec * 0.5;
      const px = wx + Math.cos(ang) * rx * (0.35 + (i % 3) * 0.25);
      const py = wy + Math.sin(ang) * ry * (0.35 + (i % 3) * 0.25) - phase * 36;
      ctx.globalAlpha = Math.sin(phase * Math.PI) * fade;
      if (isRage) {
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py - 10);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(px - 4, py);
        ctx.lineTo(px + 4, py);
        ctx.moveTo(px, py - 4);
        ctx.lineTo(px, py + 4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _projectPos(x, y, isArena) {
    if (isArena) {
      const p = this._arenaCellToScreen(x, y);
      return { wx: p.x, wy: p.y };
    }
    return gridToWorld(x, y);
  }

  _drawProjectile(ctx, p, tSec, isArena) {
    const cur = this._projectPos(p.x, p.y, isArena);
    const prev = this._projectPos(p.startX ?? p.x, p.startY ?? p.y, isArena);
    const dst = this._projectPos(p.targetX ?? p.x, p.targetY ?? p.y, isArena);
    const prog = clamp(p.progress ?? 0.5, 0, 1);
    const arcH = p.arcHeight ?? (p.kind === 'mortar' ? 3.5 : p.kind === 'arrow' ? 0.5 : 0.4);
    const startElev = isArena
      ? 20
      : p._fromTroop
        ? 20
        : p.kind === 'wizard'
          ? 56
          : p.kind === 'arrow'
            ? 52
            : p.kind === 'mortar'
              ? 30
              : 18;
    const baseElev = lerp(startElev, 16, prog);
    const elev = Math.sin(prog * Math.PI) * arcH * (isArena ? 20 : TILE_H);
    const drawX = cur.wx;
    const drawY = cur.wy - baseElev - elev;
    const ang = Math.atan2(dst.wy - prev.wy, dst.wx - prev.wx);

    ctx.save();
    if (p.kind === 'neonShield' || p.kind === 'shield' || p.kind === 'poppyShield') {
      ctx.translate(drawX, drawY);
      ctx.rotate(tSec * 24);
      const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
      sg.addColorStop(0, 'rgba(34, 211, 238, 0.72)');
      sg.addColorStop(1, 'rgba(236, 72, 153, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#ff2e93';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 1.35);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
    } else if (p.kind === 'graffitiRocket' || p.kind === 'rocket' || p.kind === 'jinxRocket') {
      const tailX = drawX - Math.cos(ang) * 32;
      const tailY = drawY - Math.sin(ang) * 32;
      const tg = ctx.createLinearGradient(drawX, drawY, tailX, tailY);
      tg.addColorStop(0, '#fde047');
      tg.addColorStop(0.45, '#ff2e93');
      tg.addColorStop(1, 'rgba(163, 230, 53, 0)');
      ctx.strokeStyle = tg;
      ctx.lineWidth = 8.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(drawX, drawY);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();

      ctx.translate(drawX, drawY);
      ctx.rotate(ang);
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#ff2e93';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(-8, -7);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'laser' || p.kind === 'vayneBolt') {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(drawX + Math.cos(ang) * 14, drawY + Math.sin(ang) * 14);
      ctx.lineTo(drawX - Math.cos(ang) * 26, drawY - Math.sin(ang) * 26);
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(drawX + Math.cos(ang) * 14, drawY + Math.sin(ang) * 14);
      ctx.lineTo(drawX - Math.cos(ang) * 24, drawY - Math.sin(ang) * 24);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(drawX + Math.cos(ang) * 14, drawY + Math.sin(ang) * 14);
      ctx.lineTo(drawX - Math.cos(ang) * 18, drawY - Math.sin(ang) * 18);
      ctx.stroke();
    } else if (p.kind === 'mortar') {
      const sScale = clamp(1 - Math.sin(prog * Math.PI) * 0.45, 0.45, 1);
      ctx.fillStyle = 'rgba(2, 6, 16, 0.55)';
      ctx.beginPath();
      ctx.ellipse(cur.wx, cur.wy, 10 * sScale, 5 * sScale, 0, 0, Math.PI * 2);
      ctx.fill();

      const orbG = ctx.createRadialGradient(drawX, drawY, 1, drawX, drawY, 13);
      orbG.addColorStop(0, '#ffffff');
      orbG.addColorStop(0.4, '#f43f5e');
      orbG.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = orbG;
      ctx.beginPath();
      ctx.arc(drawX, drawY, 13, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'cannon') {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(drawX, drawY);
      ctx.lineTo(drawX - Math.cos(ang) * 18, drawY - Math.sin(ang) * 18);
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(drawX, drawY, 4.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'arrow') {
      ctx.strokeStyle = p._fromTroop ? '#f472b6' : '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(drawX + Math.cos(ang) * 7, drawY + Math.sin(ang) * 7);
      ctx.lineTo(drawX - Math.cos(ang) * 14, drawY - Math.sin(ang) * 14);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(drawX + Math.cos(ang) * 7, drawY + Math.sin(ang) * 7);
      ctx.lineTo(drawX - Math.cos(ang) * 8, drawY - Math.sin(ang) * 8);
      ctx.stroke();
    } else if (p.kind === 'wizard' || p.kind === 'lightning' || p.kind === 'zeriBolt') {
      const col = p.kind === 'zeriBolt' ? '#a3e635' : '#c084fc';
      const orbG = ctx.createRadialGradient(drawX, drawY, 1, drawX, drawY, 11);
      orbG.addColorStop(0, '#ffffff');
      orbG.addColorStop(0.4, col);
      orbG.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = orbG;
      ctx.beginPath();
      ctx.arc(drawX, drawY, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'monsterBolt' || p.kind === 'bossPlasma') {
      const col = p.kind === 'bossPlasma' ? '#f97316' : '#f43f5e';
      const orbG = ctx.createRadialGradient(drawX, drawY, 1, drawX, drawY, 12);
      orbG.addColorStop(0, '#fef08a');
      orbG.addColorStop(0.45, col);
      orbG.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = orbG;
      ctx.beginPath();
      ctx.arc(drawX, drawY, 12, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color || '#22d3ee';
      ctx.beginPath();
      ctx.arc(drawX, drawY, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawBattleEffect(ctx, ef, tSec, isArena) {
    const pos = this._projectPos(ef.x, ef.y, isArena);
    const wx = pos.wx;
    const wy = pos.wy;
    const p = clamp((ef.age || 0) / Math.max(0.05, ef.maxAge || 0.5), 0, 1);
    const invP = 1 - p;
    const unitScale = isArena ? 1.25 : 1.0;

    ctx.save();
    switch (ef.kind) {
      case 'solarBeam':
      case 'orbitalBeam':
      case 'animaStrike': {
        const isAnima = ef.kind === 'animaStrike';
        const beamW = (isAnima ? 18 : 34) * invP * unitScale + 4;
        const mainCol = ef.color || (isAnima ? '#38bdf8' : '#fbbf24');
        const beamH = 380;

        const bGrad = ctx.createLinearGradient(wx - beamW, wy, wx + beamW, wy);
        bGrad.addColorStop(0, 'rgba(0,0,0,0)');
        bGrad.addColorStop(0.28, mainCol);
        bGrad.addColorStop(0.5, '#ffffff');
        bGrad.addColorStop(0.72, mainCol);
        bGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bGrad;
        ctx.globalAlpha = invP;
        ctx.fillRect(wx - beamW, wy - beamH, beamW * 2, beamH);

        const rad = (ef.radius || 2.4) * (isArena ? 42 : ISO_RANGE_RX) * (0.28 + p * 0.78);
        ctx.strokeStyle = mainCol;
        ctx.lineWidth = 5 * invP + 1.5;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rad, rad * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = mainCol;
        ctx.globalAlpha = invP * 0.34;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rad * 0.75, rad * 0.37, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'silverLaser':
      case 'laserBeam':
      case 'vayneLaser': {
        const src =
          ef.startX !== undefined && ef.startY !== undefined
            ? this._projectPos(ef.startX, ef.startY, isArena)
            : { wx, wy };
        const dst =
          ef.targetX !== undefined && ef.targetY !== undefined
            ? this._projectPos(ef.targetX, ef.targetY, isArena)
            : ef.tx !== undefined && ef.ty !== undefined
              ? this._projectPos(ef.tx, ef.ty, isArena)
              : { wx: src.wx + Math.cos(ef.angle || 0) * 140, wy: src.wy + Math.sin(ef.angle || 0) * 70 };
        ctx.globalAlpha = invP;
        ctx.strokeStyle = ef.color || '#38bdf8';
        ctx.lineWidth = 7 * invP + 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(src.wx, src.wy - 20);
        ctx.lineTo(dst.wx, dst.wy - 20);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6 * invP + 0.8;
        ctx.beginPath();
        ctx.moveTo(src.wx, src.wy - 20);
        ctx.lineTo(dst.wx, dst.wy - 20);
        ctx.stroke();
        this._drawSparkleStar(ctx, dst.wx, dst.wy - 20, 9 * invP + 2, '#e0f2fe');
        break;
      }

      case 'chainLightning':
      case 'lightningArc': {
        const pts =
          Array.isArray(ef.points) && ef.points.length >= 2
            ? ef.points.map((pt) => this._projectPos(pt.x, pt.y, isArena))
            : [
                { wx, wy },
                ef.tx !== undefined && ef.ty !== undefined
                  ? this._projectPos(ef.tx, ef.ty, isArena)
                  : { wx: wx + 40, wy: wy - 20 },
              ];
        ctx.globalAlpha = invP;
        const drawBoltSeg = (a, b, col, lw, seed) => {
          const segs = 5;
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(a.wx, a.wy - 18);
          for (let i = 1; i < segs; i++) {
            const f = i / segs;
            const jx = Math.sin(tSec * 58 + i * 3.1 + seed) * 10;
            const jy = Math.cos(tSec * 50 + i * 2.7 + seed) * 7;
            ctx.lineTo(lerp(a.wx, b.wx, f) + jx, lerp(a.wy - 18, b.wy - 18, f) + jy);
          }
          ctx.lineTo(b.wx, b.wy - 18);
          ctx.stroke();
        };
        for (let k = 0; k < pts.length - 1; k++) {
          drawBoltSeg(pts[k], pts[k + 1], ef.color || '#4ade80', 4.6 * invP + 1, k * 2.3);
          drawBoltSeg(pts[k], pts[k + 1], '#ffffff', 1.8 * invP + 0.6, k * 2.3);
          this._drawSparkleStar(ctx, pts[k + 1].wx, pts[k + 1].wy - 18, 8 * invP + 2, '#a3e635');
        }
        break;
      }

      case 'graffitiSplash':
      case 'graffitiBoom':
      case 'jinxBlast': {
        const rad = (ef.radius || 2.3) * (isArena ? 38 : ISO_RANGE_RX) * (0.25 + p * 0.85);
        ctx.strokeStyle = `rgba(244, 63, 94, ${invP.toFixed(2)})`;
        ctx.lineWidth = 6 * invP + 1.5;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rad, rad * 0.52, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(163, 230, 53, ${(invP * 0.9).toFixed(2)})`;
        ctx.lineWidth = 3.5 * invP + 1;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rad * 0.72, rad * 0.36, 0.2, 0, Math.PI * 2);
        ctx.stroke();

        const splats = ['#f43f5e', '#a3e635', '#22d3ee', '#c084fc'];
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8 + 0.3;
          const dx = Math.cos(a) * rad * 0.78;
          const dy = Math.sin(a) * rad * 0.4;
          ctx.fillStyle = splats[i % splats.length];
          ctx.globalAlpha = invP;
          ctx.beginPath();
          ctx.arc(wx + dx, wy + dy - 4, 5.5 * invP + 2, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'neekoBloom':
      case 'graffitiWave': {
        const rad = (ef.radius || 2.6) * (isArena ? 40 : ISO_RANGE_RX) * (0.24 + p * 0.86);
        const primary = ef.color || '#e879f9';
        ctx.strokeStyle = primary;
        ctx.globalAlpha = invP * 0.95;
        ctx.lineWidth = 5 * invP + 1.4;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rad, rad * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = primary;
        ctx.globalAlpha = invP * 0.24;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rad * 0.82, rad * 0.41, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'pixelSlam':
      case 'kobukoSlam': {
        const rad = (ef.radius || 2.5) * (isArena ? 42 : ISO_RANGE_RX) * (0.28 + p * 0.85);
        ctx.strokeStyle = `rgba(244, 63, 94, ${invP.toFixed(2)})`;
        ctx.lineWidth = 6 * invP + 1.5;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rad, rad * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * 2 * i) / 12;
          const dist = rad * (0.35 + p * 0.72);
          const bx = wx + Math.cos(a) * dist;
          const by = wy + Math.sin(a) * dist * 0.5 - Math.sin(p * Math.PI) * 26;
          ctx.fillStyle = i % 2 === 0 ? '#fbbf24' : '#f43f5e';
          ctx.globalAlpha = invP;
          ctx.fillRect(bx - 4, by - 4, 8, 8);
        }
        break;
      }

      case 'dataWave':
      case 'garenWave': {
        const rad = (ef.radius || 3.0) * (isArena ? 44 : ISO_RANGE_RX) * (0.25 + p * 0.85);
        const dir = ef.angle ?? 0;
        const scAng = isArena ? dir : gridAngleToScreen(dir);

        ctx.globalAlpha = invP;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 7 * invP + 2;
        ctx.beginPath();
        ctx.arc(wx, wy - 12, rad * 0.85, scAng - 0.85, scAng + 0.85);
        ctx.stroke();

        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3 * invP + 1;
        ctx.beginPath();
        ctx.arc(wx, wy - 12, rad * 0.62, scAng - 0.75, scAng + 0.75);
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        for (let i = -3; i <= 3; i++) {
          const a = scAng + i * 0.22;
          const gx = wx + Math.cos(a) * rad * 0.76;
          const gy = wy - 14 + Math.sin(a) * rad * 0.42;
          ctx.fillRect(gx - 3, gy - 5, 6, 3);
          ctx.fillRect(gx - 2, gy, 4, 3);
        }
        break;
      }

      case 'heroDeploy': {
        const col = ef.color || '#22d3ee';
        const beamW = 20 * invP + 3;
        const g = ctx.createLinearGradient(wx - beamW, wy, wx + beamW, wy);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.5, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.globalAlpha = invP * 0.85;
        ctx.fillRect(wx - beamW, wy - 160, beamW * 2, 160);

        const rx = 14 + p * 36;
        ctx.strokeStyle = col;
        ctx.lineWidth = 3 * invP + 1;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rx, rx * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'exotechPulse':
      case 'empBlast':
      case 'empPulse':
      case 'shieldBurst': {
        const rad = (ef.radius || 2.0) * (isArena ? 36 : ISO_RANGE_RX) * (0.3 + p * 0.78);
        const col = ef.color || (ef.kind === 'shieldBurst' ? '#ec4899' : '#22d3ee');
        ctx.strokeStyle = col;
        ctx.globalAlpha = invP;
        ctx.lineWidth = (ef.kind === 'empBlast' ? 5 : 3.5) * invP + 1;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rad, rad * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (ef.kind === 'empBlast') {
          ctx.fillStyle = `rgba(34, 211, 238, ${(invP * 0.25).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(wx, wy, rad * 0.85, rad * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'mortarWave': {
        const rad = ef.radius || 2.1;
        const rx = rad * (isArena ? 38 : ISO_RANGE_RX) * (0.32 + p * 0.85);
        const ry = rx * 0.5;
        ctx.strokeStyle = `rgba(244, 63, 94, ${(invP * 0.95).toFixed(3)})`;
        ctx.lineWidth = 6 * invP + 1.8;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(240, 171, 252, ${(invP * 0.9).toFixed(3)})`;
        ctx.lineWidth = 3 * invP + 1;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rx * 0.7, ry * 0.7, 0, 0, Math.PI * 2);
        ctx.stroke();

        const fireG = ctx.createRadialGradient(wx, wy - 10 - p * 18, 2, wx, wy - 10 - p * 18, 22 * invP + 8);
        fireG.addColorStop(0, `rgba(255, 255, 255, ${(invP * 0.95).toFixed(3)})`);
        fireG.addColorStop(0.45, `rgba(244, 63, 94, ${(invP * 0.88).toFixed(3)})`);
        fireG.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = fireG;
        ctx.beginPath();
        ctx.arc(wx, wy - 10 - p * 18, 22 * invP + 8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'monsterKill':
      case 'bossKill': {
        const big = ef.kind === 'bossKill' ? 1.65 : 1.15;
        const rx = (18 + p * 44) * big;
        ctx.strokeStyle = ef.kind === 'bossKill' ? '#fbbf24' : '#f43f5e';
        ctx.globalAlpha = invP;
        ctx.lineWidth = 4 * invP + 1.2;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rx, rx * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8 + p * 0.6;
          const dx = Math.cos(a) * rx * 0.78;
          const dy = Math.sin(a) * rx * 0.38 - 14 - p * 22;
          this._drawSparkleStar(ctx, wx + dx, wy + dy, (5.5 * invP + 1.5) * big, i % 2 === 0 ? '#fef08a' : '#fb7185');
        }
        break;
      }

      case 'explosion':
      case 'destroy': {
        const big = ef.kind === 'destroy' ? 1.45 : 1.0;
        const r = (12 + p * 24) * big;
        const g = ctx.createRadialGradient(wx, wy - 10, 2, wx, wy - 10, r * 0.9);
        g.addColorStop(0, `rgba(255, 255, 240, ${(invP * 0.95).toFixed(3)})`);
        g.addColorStop(0.42, `rgba(249, 115, 22, ${(invP * 0.88).toFixed(3)})`);
        g.addColorStop(0.72, `rgba(244, 63, 94, ${(invP * 0.55).toFixed(3)})`);
        g.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(wx, wy - 10, r * 0.9, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'wizardZap': {
        const rad = (ef.radius || 1.35) * (isArena ? 36 : ISO_RANGE_RX) * (0.4 + p * 0.7);
        const g = ctx.createRadialGradient(wx, wy - 8, 2, wx, wy - 8, rad);
        g.addColorStop(0, `rgba(255, 255, 255, ${(invP * 0.95).toFixed(3)})`);
        g.addColorStop(0.4, `rgba(192, 132, 252, ${(invP * 0.82).toFixed(3)})`);
        g.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(wx, wy - 8, rad, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'wallBreak': {
        ctx.strokeStyle = `rgba(34, 211, 238, ${(invP * 0.85).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(wx, wy, 10 + p * 22, 5 + p * 11, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'deploy': {
        ctx.strokeStyle = ef.color || `rgba(34, 211, 238, ${invP.toFixed(3)})`;
        ctx.globalAlpha = invP;
        ctx.lineWidth = 2.8 * invP + 0.8;
        ctx.beginPath();
        ctx.ellipse(wx, wy, 9 + p * 18, 4.5 + p * 9, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'loot': {
        const col = ef.color || '#fbbf24';
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI * 0.8 + i * 0.4;
          const dx = Math.cos(a) * (4 + p * 20);
          const dy = Math.sin(a) * (6 + p * 22) - 10;
          ctx.globalAlpha = invP;
          this._drawSparkleStar(ctx, wx + dx, wy + dy, 4.5 * invP + 1, col);
        }
        break;
      }

      case 'hit':
      default: {
        ctx.globalAlpha = invP;
        this._drawSparkleStar(ctx, wx, wy - 16, 7 * invP + 2, ef.color || '#67e8f9');
        break;
      }
    }
    ctx.restore();
  }

  // =========================================================================
  // 震屏、局部爆破碎片与街头涂鸦溅射光斑
  // =========================================================================
  _triggerShake(amp, dur) {
    const curRemain =
      this._shakeTime > 0 ? this._shakeAmp * (this._shakeTime / this._shakeDur) : 0;
    if (amp >= curRemain) {
      this._shakeAmp = amp;
      this._shakeDur = Math.max(0.05, dur);
      this._shakeTime = this._shakeDur;
    }
  }

  _computeShakeOffset(tSec) {
    if (this._shakeTime <= 0) return { x: 0, y: 0 };
    const ratio = clamp(this._shakeTime / Math.max(0.01, this._shakeDur), 0, 1);
    const strength = this._shakeAmp * ratio * ratio;
    return {
      x: Math.sin(tSec * 68) * strength,
      y: Math.cos(tSec * 57 + 1.1) * strength * 0.8,
    };
  }

  _syncBattleImpacts(snapshot, buildings, effects, dtSec) {
    if (this._shakeTime > 0) this._shakeTime = Math.max(0, this._shakeTime - dtSec);

    if (this._lastBattleRef !== snapshot.buildings || (snapshot.elapsedSec || 0) < 0.08) {
      this._lastBattleRef = snapshot.buildings;
      this._knownEffectIds.clear();
      this._knownDestroyedTH = Boolean(snapshot.thDestroyed);
      this._localDebris.length = 0;
      this._localFlashes.length = 0;
      this._graffitiStains.length = 0;
      this._unitHitTrack.clear();
      this._shakeTime = 0;
      for (const ef of effects) {
        if (ef && ef.id) this._knownEffectIds.add(ef.id);
      }
      return;
    }

    if (snapshot.thDestroyed && !this._knownDestroyedTH) {
      this._knownDestroyedTH = true;
      this._triggerShake(6.0, 0.34);
      const th = buildings.find((b) => b.type === 'townhall');
      if (th) {
        const size = getBuildingSize(th);
        const { wx, wy } = gridToWorld(th.cx ?? th.x + size * 0.5, th.cy ?? th.y + size * 0.5);
        this._localFlashes.push({
          wx,
          wy: wy - 14,
          age: 0,
          maxAge: 0.78,
          maxRx: 126,
          maxRy: 64,
          kind: 'thBlast',
        });
        this._spawnBattleDebris(wx, wy - 14, 28, 'townhall');
      }
    }

    if (this._knownEffectIds.size > 400) this._knownEffectIds.clear();
    for (const ef of effects) {
      if (!ef || !ef.id || this._knownEffectIds.has(ef.id)) continue;
      this._knownEffectIds.add(ef.id);
      const { wx, wy } = gridToWorld(ef.x, ef.y);

      if (ef.kind === 'mortarWave') {
        this._triggerShake(2.8, 0.2);
        this._spawnBattleDebris(wx, wy - 4, 14, 'mortar');
      } else if (ef.kind === 'pixelSlam' || ef.kind === 'kobukoSlam') {
        this._triggerShake(5.5, 0.28);
        this._spawnBattleDebris(wx, wy - 6, 18, 'kobuko');
      } else if (ef.kind === 'bossKill') {
        this._triggerShake(5.8, 0.32);
        this._spawnBattleDebris(wx, wy - 12, 24, 'townhall');
      } else if (ef.kind === 'monsterKill') {
        this._triggerShake(2.4, 0.14);
        this._spawnBattleDebris(wx, wy - 10, 12, 'mortar');
      } else if (ef.kind === 'solarBeam' || ef.kind === 'orbitalBeam' || ef.kind === 'dataWave' || ef.kind === 'garenWave') {
        this._triggerShake(3.8, 0.22);
      } else if (ef.kind === 'graffitiSplash' || ef.kind === 'graffitiBoom' || ef.kind === 'jinxBlast') {
        this._triggerShake(3.2, 0.2);
        if (this._graffitiStains.length >= 8) this._graffitiStains.shift();
        this._graffitiStains.push({ wx, wy, age: 0, maxAge: 4.5, r: 28 });
      } else if (ef.kind === 'destroy') {
        this._triggerShake(2.2, 0.14);
        this._spawnBattleDebris(wx, wy - 10, 10, 'building');
      }
    }
  }

  _syncArenaImpacts(snapshot, effects, dtSec) {
    if (this._shakeTime > 0) this._shakeTime = Math.max(0, this._shakeTime - dtSec);
    if ((snapshot?.elapsedSec || 0) < 0.08) {
      this._knownEffectIds.clear();
      this._localDebris = [];
      this._unitHitTrack.clear();
    }
    if (this._knownEffectIds.size > 400) this._knownEffectIds.clear();
    for (const ef of effects) {
      if (!ef || !ef.id || this._knownEffectIds.has(ef.id)) continue;
      this._knownEffectIds.add(ef.id);
      const pos = this._arenaCellToScreen(ef.x, ef.y);
      if (ef.kind === 'pixelSlam' || ef.kind === 'kobukoSlam') {
        this._triggerShake(5.5, 0.26);
        this._spawnBattleDebris(pos.x, pos.y - 6, 16, 'kobuko');
      } else if (ef.kind === 'solarBeam' || ef.kind === 'orbitalBeam' || ef.kind === 'dataWave' || ef.kind === 'garenWave') {
        this._triggerShake(3.6, 0.2);
      } else if (ef.kind === 'graffitiSplash' || ef.kind === 'graffitiBoom' || ef.kind === 'jinxBlast') {
        this._triggerShake(3.0, 0.18);
      }
    }
  }

  _drawGraffitiStains(ctx, dtSec) {
    for (let i = this._graffitiStains.length - 1; i >= 0; i--) {
      const s = this._graffitiStains[i];
      s.age += dtSec;
      if (s.age >= s.maxAge) {
        this._graffitiStains.splice(i, 1);
        continue;
      }
      const a = clamp(1 - s.age / s.maxAge, 0, 1) * 0.42;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.ellipse(s.wx - 4, s.wy, s.r, s.r * 0.48, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.ellipse(s.wx + 7, s.wy + 2, s.r * 0.55, s.r * 0.28, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _spawnBattleDebris(wx, wy, count, preset) {
    const palettes = {
      townhall: ['#22d3ee', '#fbbf24', '#f43f5e', '#334155', '#e2e8f0'],
      mortar: ['#f43f5e', '#f0abfc', '#fbbf24', '#334155'],
      kobuko: ['#fbbf24', '#f43f5e', '#22d3ee', '#a3e635'],
      building: ['#38bdf8', '#475569', '#1e293b', '#fbbf24'],
    };
    const cols = palettes[preset] || palettes.building;

    for (let i = 0; i < count; i++) {
      if (this._localDebris.length >= 90) this._localDebris.shift();
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = (preset === 'townhall' ? 75 : 52) + Math.random() * 95;
      const isSpark = i % 3 === 0;
      this._localDebris.push({
        x: wx + (Math.random() - 0.5) * 14,
        y: wy + (Math.random() - 0.5) * 8,
        groundY: wy + 14 + (Math.random() - 0.5) * 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.48 - (preset === 'townhall' ? 115 : 80) - Math.random() * 55,
        gravity: 340,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
        w: isSpark ? 3.5 : 4.5 + Math.random() * 5,
        h: isSpark ? 3.5 : 3 + Math.random() * 3.5,
        color: cols[i % cols.length],
        isSpark,
        age: 0,
        maxAge: 0.65 + Math.random() * 0.35,
      });
    }
  }

  _updateAndDrawLocalBattleFx(ctx, dtSec) {
    for (let i = this._localFlashes.length - 1; i >= 0; i--) {
      const fl = this._localFlashes[i];
      fl.age += dtSec;
      if (fl.age >= fl.maxAge) {
        this._localFlashes.splice(i, 1);
        continue;
      }
      const p = clamp(fl.age / fl.maxAge, 0, 1);
      const invP = 1 - p;

      ctx.save();
      const bloomR = 34 + p * 88;
      const g = ctx.createRadialGradient(fl.wx, fl.wy, 4, fl.wx, fl.wy, bloomR);
      g.addColorStop(0, `rgba(255, 255, 255, ${(invP * 0.95).toFixed(3)})`);
      g.addColorStop(0.35, `rgba(34, 211, 238, ${(invP * 0.82).toFixed(3)})`);
      g.addColorStop(0.7, `rgba(251, 191, 36, ${(invP * 0.55).toFixed(3)})`);
      g.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fl.wx, fl.wy, bloomR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(34, 211, 238, ${(invP * 0.95).toFixed(3)})`;
      ctx.lineWidth = 5 * invP + 1.5;
      ctx.beginPath();
      ctx.ellipse(fl.wx, fl.wy + 14, fl.maxRx * (0.2 + p * 0.85), fl.maxRy * (0.2 + p * 0.85), 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(251, 191, 36, ${(invP * 0.85).toFixed(3)})`;
      ctx.lineWidth = 3.5 * invP + 1;
      ctx.beginPath();
      ctx.ellipse(fl.wx, fl.wy + 14, fl.maxRx * (0.12 + p * 0.62), fl.maxRy * (0.12 + p * 0.62), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = this._localDebris.length - 1; i >= 0; i--) {
      const d = this._localDebris[i];
      d.age += dtSec;
      if (d.age >= d.maxAge) {
        this._localDebris.splice(i, 1);
        continue;
      }
      d.x += d.vx * dtSec;
      d.y += d.vy * dtSec;
      d.vy += d.gravity * dtSec;
      d.rot += d.vRot * dtSec;
      if (d.y > d.groundY && d.vy > 0) {
        d.y = d.groundY;
        d.vy *= -0.35;
        d.vx *= 0.68;
      }
      const p = d.age / d.maxAge;
      const alpha = p < 0.65 ? 1 : clamp((1 - p) / 0.35, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (d.isSpark) {
        this._drawSparkleStar(ctx, d.x, d.y, d.w * (1.2 - p * 0.4), d.color);
      } else {
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.fillStyle = d.color;
        ctx.strokeStyle = OUTLINE_DARK;
        ctx.lineWidth = 0.9;
        ctx.fillRect(-d.w * 0.5, -d.h * 0.5, d.w, d.h);
        ctx.strokeRect(-d.w * 0.5, -d.h * 0.5, d.w, d.h);
      }
      ctx.restore();
    }
  }

  _drawBuildingHpBar(ctx, b) {
    const size = getBuildingSize(b);
    const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
    const h = getBuildingVisualHeight(b.type, b.level);
    const ratio = clamp(b.hp / Math.max(1, b.maxHp), 0, 1);
    const w = size === 1 ? 24 : size === 3 ? 54 : 38;
    const barH = 5.5;
    const y = c.wy - h - 4;

    ctx.save();
    ctx.fillStyle = 'rgba(18, 12, 8, 0.9)';
    ctx.fillRect(c.wx - w * 0.5 - 1, y - 1, w + 2, barH + 2);
    ctx.fillStyle = ratio > 0.5 ? '#22d3ee' : ratio > 0.25 ? '#fbbf24' : '#f43f5e';
    ctx.fillRect(c.wx - w * 0.5, y, w * ratio, barH);
    ctx.restore();
  }

  _drawTroopHpBar(ctx, tr, isDefenseInvader = false) {
    const { wx, wy } = gridToWorld(tr.x, tr.y);
    const ratio = clamp(tr.hp / Math.max(1, tr.maxHp), 0, 1);
    const troopId = tr.troopId || 'barbarian';
    const scale = isDefenseInvader ? 1.08 : 1.0;
    const troopH = (TROOP_HEIGHT_MAP[troopId] || 35) * scale;
    const isGiant = troopId === 'giant';
    const w = isDefenseInvader ? (isGiant ? 28 : 22) : isGiant ? 25 : 18;
    const barH = isDefenseInvader ? 4.2 : 3.5;
    const y = wy - troopH - 7;

    ctx.save();
    ctx.fillStyle = 'rgba(18, 12, 8, 0.9)';
    ctx.fillRect(wx - w * 0.5 - 1, y - 1, w + 2, barH + 2);
    ctx.fillStyle = isDefenseInvader
      ? '#f43f5e'
      : ratio > 0.5
        ? '#4ade80'
        : ratio > 0.25
          ? '#fbbf24'
          : '#f43f5e';
    ctx.fillRect(wx - w * 0.5, y, w * ratio, barH);
    ctx.restore();
  }

  _drawArenaFloatingTexts(ctx, floatingTexts, m) {
    if (!Array.isArray(floatingTexts) || floatingTexts.length === 0) return;

    // 1. 精炼文案 + 排序筛选最新最多 6 条（彻底告别满屏文字墙与顶部堆叠！）
    const candidates = [];
    for (let i = 0; i < floatingTexts.length; i++) {
      const ft = floatingTexts[i];
      if (!ft || !ft.text) continue;
      const maxAge = Math.max(0.1, ft.maxAge || 0.9);
      const p = clamp((ft.age || 0) / maxAge, 0, 1);
      if (p >= 0.98) continue;

      let text = String(ft.text).trim();
      let isCrit = false;
      if (/^暴击\s*/.test(text)) {
        isCrit = true;
        text = text.replace(/^暴击\s*/, '') + '!';
      }
      const isHeal = text.startsWith('+');
      const isSkill = !isCrit && !isHeal && !/^-\d/.test(text);
      const priority = (isSkill ? 2 : isCrit ? 1 : 0) - p * 2.2;
      candidates.push({ ft, text, p, isCrit, isHeal, isSkill, priority, idx: i });
    }
    if (candidates.length === 0) return;

    candidates.sort((a, b) => b.priority - a.priority);
    const chosen = candidates.slice(0, 6);

    // 2. 2D 轻量碰撞错峰排布 + 严格限制在棋盘内顶界下方，绝不冲撞「剩余时间」倒计时框！
    const topSafeY = (m?.topY || 64) + 12;
    const botSafeY = (m?.bottomY || 280) - 8;
    const minSafeX = (m?.cx || 422) - (m?.bottomW || 420) * 0.48;
    const maxSafeX = (m?.cx || 422) + (m?.bottomW || 420) * 0.48;
    const placed = [];

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const item of chosen) {
      const { ft, text, p, isCrit, isHeal, isSkill } = item;
      const pos = this._projectPos(ft.x, ft.y, true);
      const fontSize = isCrit ? 12.5 : isSkill ? 11.5 : 11;
      ctx.font = `900 ${fontSize}px ${FONT_UI}`;
      const textW = ctx.measureText(text).width + 8;
      const textH = fontSize + 4;

      // 横向按索引做轻微散列，纵向温和漂移 22px，限制在棋盘顶界之下
      const jitterX = (((item.idx * 37) % 5) - 2) * 7;
      let drawX = clamp(pos.wx + jitterX, minSafeX + textW * 0.5, maxSafeX - textW * 0.5);
      let drawY = clamp(pos.wy - 28 - p * 22, topSafeY, botSafeY);

      // 若与已放置飘字矩形碰撞，优先左右错位再顺次错行；仍放不下则跳过防止叠字
      const overlapsAny = (x, y) => {
        for (const bx of placed) {
          if (Math.abs(x - bx.x) < (textW + bx.w) * 0.52 && Math.abs(y - bx.y) < (textH + bx.h) * 0.56) {
            return true;
          }
        }
        return false;
      };

      let found = !overlapsAny(drawX, drawY);
      if (!found) {
        const offsets = [
          [26, 0],
          [-26, 0],
          [0, 15],
          [0, -15],
          [30, 15],
          [-30, 15],
          [0, 29],
        ];
        for (const [ox, oy] of offsets) {
          const tx = clamp(drawX + ox, minSafeX + textW * 0.5, maxSafeX - textW * 0.5);
          const ty = clamp(drawY + oy, topSafeY, botSafeY);
          if (!overlapsAny(tx, ty)) {
            drawX = tx;
            drawY = ty;
            found = true;
            break;
          }
        }
      }
      if (!found) continue;
      placed.push({ x: drawX, y: drawY, w: textW, h: textH });

      const alpha = p < 0.65 ? 1 : clamp((1 - p) / 0.35, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = isCrit ? 'rgba(68, 12, 8, 0.96)' : 'rgba(22, 14, 6, 0.94)';
      ctx.strokeText(text, drawX, drawY);

      if (isCrit) {
        ctx.fillStyle = '#fde047';
      } else if (isHeal) {
        ctx.fillStyle = '#86efac';
      } else if (isSkill) {
        ctx.fillStyle = '#bae6fd';
      } else {
        ctx.fillStyle = '#fffbeb';
      }
      ctx.fillText(text, drawX, drawY);
    }

    ctx.restore();
  }

  _drawBattleFloatingText(ctx, ft, isArena) {
    const pos = this._projectPos(ft.x, ft.y, isArena);
    const p = clamp((ft.age || 0) / Math.max(0.1, ft.maxAge || 0.9), 0, 1);
    const alpha = p < 0.65 ? 1 : clamp((1 - p) / 0.35, 0, 1);
    const inv = isArena ? 1.0 : clamp(1 / this.camera.zoom, 0.78, 1.32);
    const stackOff = ft.stackOffsetPx || 0;
    let drawY = pos.wy - 34 - p * 32 - stackOff;
    if (isArena) {
      const topLimit = (this._arenaMetrics?.topY || 220) - 18;
      drawY = Math.max(topLimit, drawY);
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pos.wx, drawY);
    ctx.scale(inv, inv);
    ctx.font = `900 13.5px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = 'rgba(24, 14, 6, 0.96)';
    ctx.strokeText(ft.text || '', 0, 0);
    const rawCol = String(ft.color || '#fef08a').toLowerCase();
    const brightCol =
      rawCol === '#ff2e93' ||
      rawCol === '#ec4899' ||
      rawCol === '#f43f5e' ||
      rawCol === '#c084fc' ||
      rawCol === '#a855f7'
        ? '#fef08a'
        : ft.color || '#fef08a';
    ctx.fillStyle = brightCol;
    ctx.fillText(ft.text || '', 0, 0);
    ctx.restore();
  }
}
