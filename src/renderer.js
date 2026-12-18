import { GRID_SIZE, BUILDINGS, TROOPS, SPELLS, HEROES, ROLES } from './config.js';
import { HERO_PORTRAIT_DATA, TROOP_PORTRAIT_DATA, BUILDING_SPRITE_DATA } from './game-art.js';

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
const BG_SCALE = 1.1;

const FONT_UI = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
const OUTLINE_DARK = '#070b14';

const DEFENSE_TYPES = new Set(['cannon', 'archertower', 'mortar', 'wizardtower']);

// 1~5 费弈子品质霓虹色阶（冷银 / 霓虹绿 / 电光蓝 / 史诗紫 / 传说鎏金）
const COST_COLORS = {
  1: { main: '#cbd5e1', glow: 'rgba(203, 213, 225, 0.45)', rim: '#e2e8f0' },
  2: { main: '#4ade80', glow: 'rgba(74, 222, 128, 0.5)', rim: '#86efac' },
  3: { main: '#38bdf8', glow: 'rgba(56, 189, 248, 0.55)', rim: '#7dd3fc' },
  4: { main: '#c084fc', glow: 'rgba(192, 132, 252, 0.6)', rim: '#e9d5ff' },
  5: { main: '#fbbf24', glow: 'rgba(251, 191, 36, 0.68)', rim: '#fef08a' },
};

// 5 阶激光防壁霓虹演进（冰蓝 → 赛博青 → 霓虹紫 → 炽洋红 → 鎏金矩阵）
const WALL_TIERS = [
  null,
  { beam: '#38bdf8', core: '#e0f2fe', glow: 'rgba(56, 189, 248, 0.36)', postTop: '#334155', h: 19 },
  { beam: '#22d3ee', core: '#cffafe', glow: 'rgba(34, 211, 238, 0.42)', postTop: '#3b4b63', h: 21 },
  { beam: '#a855f7', core: '#f3e8ff', glow: 'rgba(168, 85, 247, 0.46)', postTop: '#4c3c6b', h: 23 },
  { beam: '#f43f5e', core: '#ffe4e6', glow: 'rgba(244, 63, 94, 0.5)', postTop: '#5e3142', h: 25 },
  { beam: '#fbbf24', core: '#fef9c3', glow: 'rgba(251, 191, 36, 0.56)', postTop: '#6b5628', h: 27 },
];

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

function getCyberLevelPalette(level) {
  const idx = clamp(level || 1, 1, 5);
  const list = [
    null,
    {
      armorTop: '#2b3952',
      armorLeft: '#1b263b',
      armorRight: '#111828',
      trim: '#475569',
      neon: '#38bdf8',
      neonSoft: 'rgba(56, 189, 248, 0.35)',
      accent: '#22d3ee',
      highlight: '#94a3b8',
    },
    {
      armorTop: '#32425e',
      armorLeft: '#202d45',
      armorRight: '#131b2e',
      trim: '#64748b',
      neon: '#22d3ee',
      neonSoft: 'rgba(34, 211, 238, 0.42)',
      accent: '#67e8f9',
      highlight: '#cbd5e1',
    },
    {
      armorTop: '#363d61',
      armorLeft: '#232847',
      armorRight: '#151830',
      trim: '#7c86a8',
      neon: '#a855f7',
      neonSoft: 'rgba(168, 85, 247, 0.46)',
      accent: '#22d3ee',
      highlight: '#c084fc',
    },
    {
      armorTop: '#3a344c',
      armorLeft: '#262136',
      armorRight: '#161324',
      trim: '#eab308',
      neon: '#f43f5e',
      neonSoft: 'rgba(244, 63, 94, 0.5)',
      accent: '#fbbf24',
      highlight: '#fde047',
    },
    {
      armorTop: '#2f2c3f',
      armorLeft: '#1e1b2c',
      armorRight: '#110f1c',
      trim: '#fbbf24',
      neon: '#fbbf24',
      neonSoft: 'rgba(251, 191, 36, 0.58)',
      accent: '#22d3ee',
      highlight: '#fef08a',
    },
  ];
  return list[idx];
}

function getBuildingVisualHeight(type, level) {
  const boost = ((level || 1) - 1) * 3;
  switch (type) {
    case 'townhall': return 86 + boost * 1.4;
    case 'archertower': return 72 + boost;
    case 'wizardtower': return 72 + boost;
    case 'lab': return 54 + boost;
    case 'elixirstorage': return 52 + boost;
    case 'collector': return 52 + boost;
    case 'barracks': return 44 + boost;
    case 'goldmine': return 48 + boost;
    case 'goldstorage': return 46 + boost;
    case 'mortar': return 44 + boost;
    case 'cannon': return 40 + boost;
    case 'wall': return 26 + boost * 0.7;
    default: return 44;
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
    poppy: { cost: 1, color: '#ec4899', accent: '#facc15' },
    jinx: { cost: 2, color: '#22d3ee', accent: '#f43f5e' },
    vayne: { cost: 2, color: '#38bdf8', accent: '#e2e8f0' },
    leona: { cost: 3, color: '#fbbf24', accent: '#f8fafc' },
    zeri: { cost: 3, color: '#a3e635', accent: '#22d3ee' },
    neeko: { cost: 4, color: '#c084fc', accent: '#4ade80' },
    kobuko: { cost: 5, color: '#f43f5e', accent: '#fbbf24' },
    garen: { cost: 5, color: '#fbbf24', accent: '#22d3ee' },
  };
  return fallback[heroId] || { cost: 1, color: '#38bdf8', accent: '#f8fafc' };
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

    // 赛博雨夜都市动态元素
    this._skyTraffic = [];
    this._rainDrops = [];
    this._deckPulses = [];
    this._skyBeacons = [];
    this._bgCanvas = null;

    // 主城活跃实体与瞬态特效
    this._villageEffects = [];
    this._drones = this._createInitialDrones();
    this._campUnits = [];
    this._campArmyKey = '';
    this._collectBubbles = [];
    this._epochMs = Date.now();
    this._lastNowMs = this._epochMs;
    this._lastFrameMs = 0;

    // 战斗打击感：震屏、局部爆破碎片与涂鸦溅射光斑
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

    // 6x4 弈战竞技场与全地图高清原画 / 2.5D 建筑精灵预载缓存
    this._arenaMetrics = null;
    this._arenaBgTraffic = [];
    this._heroPortraitImgs = {};
    this._troopPortraitImgs = {};
    this._buildingImgs = {};
    if (typeof Image !== 'undefined') {
      if (HERO_PORTRAIT_DATA) {
        for (const [hid, uri] of Object.entries(HERO_PORTRAIT_DATA)) {
          const img = new Image();
          img.src = uri;
          this._heroPortraitImgs[hid] = img;
        }
      }
      if (TROOP_PORTRAIT_DATA) {
        for (const [tid, uri] of Object.entries(TROOP_PORTRAIT_DATA)) {
          const img = new Image();
          img.src = uri;
          this._troopPortraitImgs[tid] = img;
        }
      }
      if (BUILDING_SPRITE_DATA) {
        for (const [bid, uri] of Object.entries(BUILDING_SPRITE_DATA)) {
          const img = new Image();
          img.src = uri;
          this._buildingImgs[bid] = img;
        }
      }
    }

    this._initCyberAtmosphere();
    this._buildBackgroundCache();
    this.resize();
    this.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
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

  _initCyberAtmosphere() {
    const rng = makeRng(20261414);

    // 环绕浮空据点的高空浮空车流光轨（红/洋红 与 赛博青 双向穿梭）
    const lanes = [
      { yBase: -245, slope: 0.14, dir: 1, count: 6 },
      { yBase: -175, slope: 0.14, dir: -1, count: 5 },
      { yBase: 585, slope: -0.18, dir: 1, count: 7 },
      { yBase: 675, slope: -0.18, dir: -1, count: 6 },
      { yBase: 790, slope: 0.12, dir: 1, count: 5 },
    ];
    for (const lane of lanes) {
      for (let i = 0; i < lane.count; i++) {
        this._skyTraffic.push({
          x0: BG_MIN_X + rng() * BG_W,
          yBase: lane.yBase + (rng() - 0.5) * 18,
          slope: lane.slope,
          dir: lane.dir,
          speed: 90 + rng() * 140,
          len: 28 + rng() * 48,
          color: lane.dir > 0 ? '#22d3ee' : '#f43f5e',
          width: 1.5 + rng() * 1.4,
          phase: rng() * 20,
        });
      }
    }

    // 极柔和细腻的斜向霓虹微雨粒子（屏幕空间，保持 60FPS 零杂乱）
    for (let i = 0; i < 42; i++) {
      this._rainDrops.push({
        u: rng(),
        v: rng(),
        len: 10 + rng() * 18,
        speed: 0.42 + rng() * 0.36,
        alpha: 0.06 + rng() * 0.11,
        tint: rng() > 0.72 ? '#f472b6' : '#a5f3fc',
      });
    }

    // 暗钛合金甲板电路上流动的数据光脉
    for (let i = 0; i < 12; i++) {
      this._deckPulses.push({
        axis: i % 2 === 0 ? 'x' : 'y',
        lineIdx: 2 + Math.floor(rng() * (GRID_SIZE - 4)),
        speed: 1.8 + rng() * 2.4,
        phase: rng() * GRID_SIZE,
        color: i % 3 === 0 ? '#f43f5e' : i % 3 === 1 ? '#fbbf24' : '#22d3ee',
      });
    }

    // 6x4 竞技场背景高速车流
    for (let i = 0; i < 16; i++) {
      this._arenaBgTraffic.push({
        u: rng(),
        v: 0.06 + rng() * 0.88,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 0.08 + rng() * 0.14,
        len: 36 + rng() * 64,
        color: i % 2 === 0 ? '#22d3ee' : '#f43f5e',
      });
    }
  }

  _buildBackgroundCache() {
    if (typeof document === 'undefined') return;
    const c = document.createElement('canvas');
    c.width = Math.round(BG_W * BG_SCALE);
    c.height = Math.round(BG_H * BG_SCALE);
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const rng = makeRng(20770414);
    this._skyBeacons = [];

    ctx.save();
    ctx.scale(BG_SCALE, BG_SCALE);
    ctx.translate(-BG_MIN_X, -BG_MIN_Y);

    // 1. 阳光绿野部落森林基底（明亮通透的《部落冲突》经典绿野暖阳氛围）
    const baseGrad = ctx.createLinearGradient(BG_MIN_X, BG_MIN_Y, BG_MIN_X + BG_W, BG_MIN_Y + BG_H);
    baseGrad.addColorStop(0, '#3e8429');
    baseGrad.addColorStop(0.35, '#4b9833');
    baseGrad.addColorStop(0.7, '#3f862a');
    baseGrad.addColorStop(1, '#2f6a20');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(BG_MIN_X, BG_MIN_Y, BG_W, BG_H);

    // 温暖日光自左上柔洒全境
    const sunGrad = ctx.createRadialGradient(-260, -120, 40, -140, 80, 980);
    sunGrad.addColorStop(0, 'rgba(254, 249, 195, 0.28)');
    sunGrad.addColorStop(0.45, 'rgba(190, 242, 100, 0.12)');
    sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(BG_MIN_X, BG_MIN_Y, BG_W, BG_H);

    // 2. 右下角清澈蔚蓝溪流与卵石浅滩水草（经典部落冲突水岸风光）
    ctx.save();
    const shorePts = [
      gridToWorld(19.6, 1.5),
      gridToWorld(23.5, 5.5),
      gridToWorld(24.0, 21.5),
      gridToWorld(9.5, 24.5),
      gridToWorld(4.5, 20.6),
      gridToWorld(19.6, 17.8),
    ];
    ctx.beginPath();
    ctx.moveTo(shorePts[0].wx, shorePts[0].wy);
    for (let i = 1; i < shorePts.length; i++) ctx.lineTo(shorePts[i].wx, shorePts[i].wy);
    ctx.closePath();
    ctx.fillStyle = '#d7c38a';
    ctx.fill();

    const waterPts = [
      gridToWorld(20.4, 2.4),
      gridToWorld(24.2, 6.4),
      gridToWorld(24.6, 22.0),
      gridToWorld(10.4, 25.0),
      gridToWorld(5.8, 21.3),
      gridToWorld(20.3, 18.4),
    ];
    const wg = ctx.createLinearGradient(220, 300, 640, 760);
    wg.addColorStop(0, '#56ccf2');
    wg.addColorStop(0.45, '#2d9cdb');
    wg.addColorStop(1, '#1565a0');
    ctx.beginPath();
    ctx.moveTo(waterPts[0].wx, waterPts[0].wy);
    for (let i = 1; i < waterPts.length; i++) ctx.lineTo(waterPts[i].wx, waterPts[i].wy);
    ctx.closePath();
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 静态柔和浅蓝波纹与岸边卵石/水草
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.36)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const rx = 20.7 + (i % 3) * 0.9;
      const ry = 4.2 + i * 1.25;
      const wp = gridToWorld(rx, ry);
      ctx.beginPath();
      ctx.moveTo(wp.wx - 16, wp.wy - 4);
      ctx.quadraticCurveTo(wp.wx, wp.wy + 3, wp.wx + 16, wp.wy - 2);
      ctx.stroke();
    }
    for (let i = 0; i < 18; i++) {
      const onRight = i < 10;
      const px = onRight ? 19.7 + rng() * 0.6 : 6.2 + rng() * 13.2;
      const py = onRight ? 2.8 + i * 1.45 : 20.1 + rng() * 0.7;
      const sp = gridToWorld(px, py);
      ctx.fillStyle = i % 3 === 0 ? '#a8a29e' : '#78716c';
      ctx.beginPath();
      ctx.ellipse(sp.wx, sp.wy, 4.5 + rng() * 3.5, 2.6 + rng() * 1.8, rng() * 0.6, 0, Math.PI * 2);
      ctx.fill();
      if (i % 2 === 0) {
        ctx.strokeStyle = '#3f8f29';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sp.wx + 4, sp.wy + 1);
        ctx.lineTo(sp.wx + 2, sp.wy - 7);
        ctx.moveTo(sp.wx + 6, sp.wy + 1);
        ctx.lineTo(sp.wx + 9, sp.wy - 6);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 3. 18×18 可建造大草坪（柔和泥土浅框 + 经典翠绿/嫩绿棋盘草地 + 小花草丛）
    const padOuter = 1.05;
    const oT = gridToWorld(-padOuter, -padOuter);
    const oR = gridToWorld(GRID_SIZE + padOuter, -padOuter);
    const oB = gridToWorld(GRID_SIZE + padOuter, GRID_SIZE + padOuter);
    const oL = gridToWorld(-padOuter, GRID_SIZE + padOuter);

    // 外圈暖土草坪边界
    ctx.beginPath();
    ctx.moveTo(oT.wx, oT.wy);
    ctx.lineTo(oR.wx, oR.wy);
    ctx.lineTo(oB.wx, oB.wy);
    ctx.lineTo(oL.wx, oL.wy);
    ctx.closePath();
    ctx.fillStyle = '#5bb03a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 249, 157, 0.42)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 逐格绘制温暖柔和的交替草坪格
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        const p0 = gridToWorld(gx, gy);
        const p1 = gridToWorld(gx + 1, gy);
        const p2 = gridToWorld(gx + 1, gy + 1);
        const p3 = gridToWorld(gx, gy + 1);
        const alt = (gx + gy) % 2 === 0;
        ctx.beginPath();
        ctx.moveTo(p0.wx, p0.wy);
        ctx.lineTo(p1.wx, p1.wy);
        ctx.lineTo(p2.wx, p2.wy);
        ctx.lineTo(p3.wx, p3.wy);
        ctx.closePath();
        ctx.fillStyle = alt ? '#6ec445' : '#63b73d';
        ctx.fill();
      }
    }

    // 精细草坪小花、三叶草与鹅卵石小路点缀
    for (let i = 0; i < 95; i++) {
      const gx = rng() * GRID_SIZE;
      const gy = rng() * GRID_SIZE;
      const p = gridToWorld(gx, gy);
      if (rng() > 0.35) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(42, 99, 25, 0.16)';
        ctx.beginPath();
        ctx.ellipse(p.wx, p.wy, 3.2 + rng() * 2.5, 1.4 + rng() * 1.2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = rng() > 0.5 ? '#fef08a' : '#fff7ed';
        ctx.beginPath();
        ctx.arc(p.wx, p.wy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. 领地四周茂密松树、橡树、苔藓巨石与木栅栏（浓郁《部落冲突》森谷生机感！）
    const drawPineTree = (wx, wy, s) => {
      ctx.fillStyle = 'rgba(20, 52, 14, 0.34)';
      ctx.beginPath();
      ctx.ellipse(wx + 3 * s, wy + 5 * s, 18 * s, 9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(wx - 3.2 * s, wy - 7 * s, 6.4 * s, 12 * s);
      const layers = [
        { y: -8, w: 19, h: 19, col: '#225d1c', hi: '#2f7a26' },
        { y: -19, w: 15, h: 17, col: '#2a7222', hi: '#419932' },
        { y: -29, w: 10.5, h: 14, col: '#388e2b', hi: '#5ec045' },
      ];
      for (const ly of layers) {
        ctx.beginPath();
        ctx.moveTo(wx, wy + (ly.y - ly.h) * s);
        ctx.lineTo(wx + ly.w * s, wy + ly.y * s);
        ctx.lineTo(wx - ly.w * s, wy + ly.y * s);
        ctx.closePath();
        ctx.fillStyle = ly.col;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(wx, wy + (ly.y - ly.h) * s);
        ctx.lineTo(wx + 2 * s, wy + ly.y * s);
        ctx.lineTo(wx - ly.w * s, wy + ly.y * s);
        ctx.closePath();
        ctx.fillStyle = ly.hi;
        ctx.fill();
      }
    };

    const drawOakTree = (wx, wy, s) => {
      ctx.fillStyle = 'rgba(20, 52, 14, 0.34)';
      ctx.beginPath();
      ctx.ellipse(wx + 2 * s, wy + 5 * s, 20 * s, 10 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7c4d2b';
      ctx.fillRect(wx - 4 * s, wy - 10 * s, 8 * s, 15 * s);
      ctx.fillStyle = '#2d7a22';
      ctx.beginPath();
      ctx.arc(wx - 9 * s, wy - 16 * s, 11 * s, 0, Math.PI * 2);
      ctx.arc(wx + 9 * s, wy - 15 * s, 10.5 * s, 0, Math.PI * 2);
      ctx.arc(wx, wy - 23 * s, 13 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#57b83c';
      ctx.beginPath();
      ctx.arc(wx - 5 * s, wy - 22 * s, 9 * s, 0, Math.PI * 2);
      ctx.arc(wx + 4 * s, wy - 25 * s, 7 * s, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawBoulder = (wx, wy, s) => {
      ctx.fillStyle = 'rgba(20, 52, 14, 0.32)';
      ctx.beginPath();
      ctx.ellipse(wx + 2 * s, wy + 4 * s, 14 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#78716c';
      ctx.beginPath();
      ctx.ellipse(wx, wy - 3 * s, 12 * s, 8 * s, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a8a29e';
      ctx.beginPath();
      ctx.ellipse(wx - 3 * s, wy - 5.5 * s, 7 * s, 4.2 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();
    };

    const props = [];
    for (let i = 0; i < 155; i++) {
      const gx = -7 + rng() * (GRID_SIZE + 14);
      const gy = -7 + rng() * (GRID_SIZE + 14);
      // 避开 18x18 可建草坪 + 外圈下兵安全带 + 水域
      if (gx > -2.1 && gx < GRID_SIZE + 2.1 && gy > -2.1 && gy < GRID_SIZE + 2.1) continue;
      if (gx > 17.5 && gy > 4.0) continue;
      if (gy > 18.8 && gx > 5.0) continue;
      const p = gridToWorld(gx, gy);
      if (p.wx < BG_MIN_X + 60 || p.wx > BG_MIN_X + BG_W - 60 || p.wy < BG_MIN_Y + 60 || p.wy > BG_MIN_Y + BG_H - 60) continue;
      const roll = rng();
      props.push({
        wx: p.wx,
        wy: p.wy,
        kind: roll < 0.56 ? 'pine' : roll < 0.85 ? 'oak' : 'rock',
        scale: 0.82 + rng() * 0.56,
      });
    }
    props.sort((a, b) => a.wy - b.wy);
    for (const pr of props) {
      if (pr.kind === 'pine') drawPineTree(pr.wx, pr.wy, pr.scale);
      else if (pr.kind === 'oak') drawOakTree(pr.wx, pr.wy, pr.scale);
      else drawBoulder(pr.wx, pr.wy, pr.scale);
    }

    ctx.restore();
    this._bgCanvas = c;
  }

  _drawStaticSkyline(ctx, rng) {
    // 远景高层摩天楼（顶部天际线 y = -460..-60，以及底部深渊高塔 y = 520..1080）
    const neonPool = ['#22d3ee', '#f43f5e', '#fbbf24', '#a855f7', '#a3e635'];

    // 北部远景摩天楼群（两层景深）
    for (let layer = 0; layer < 2; layer++) {
      let x = BG_MIN_X + 20;
      const baseFill = layer === 0 ? '#091022' : '#0d1730';
      const strokeCol = layer === 0 ? 'rgba(56, 189, 248, 0.1)' : 'rgba(56, 189, 248, 0.22)';
      const topRange = layer === 0 ? -430 : -340;
      const bottomY = layer === 0 ? 150 : 210;

      while (x < BG_MIN_X + BG_W - 40) {
        const w = (layer === 0 ? 52 : 44) + rng() * 68;
        const h = (layer === 0 ? 220 : 165) + rng() * 210;
        const topY = Math.max(topRange, bottomY - h);

        // 切角赛博建筑轮廓
        ctx.fillStyle = baseFill;
        ctx.beginPath();
        ctx.moveTo(x, bottomY);
        ctx.lineTo(x, topY + 12);
        ctx.lineTo(x + 12, topY);
        ctx.lineTo(x + w - 8, topY);
        ctx.lineTo(x + w, topY + 8);
        ctx.lineTo(x + w, bottomY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // 精致微小楼层霓虹窗格（克制克制，绝不杂乱）
        const winNeon = neonPool[Math.floor(rng() * neonPool.length)];
        ctx.fillStyle = layer === 0 ? 'rgba(148, 163, 184, 0.12)' : 'rgba(186, 230, 253, 0.18)';
        for (let wy = topY + 22; wy < bottomY - 50; wy += 16) {
          if (rng() > 0.38) {
            ctx.fillRect(x + 8, wy, w - 16, 2.2);
          }
        }

        // 中景楼体竖向全息霓虹广告光条与楼顶信号灯
        if (layer === 1 && rng() > 0.45) {
          const barX = x + 6 + rng() * Math.max(6, w - 22);
          const barH = 38 + rng() * 64;
          const barY = topY + 22 + rng() * 34;
          const bGrad = ctx.createLinearGradient(barX, barY, barX, barY + barH);
          bGrad.addColorStop(0, winNeon);
          bGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = bGrad;
          ctx.globalAlpha = 0.52;
          ctx.fillRect(barX, barY, 7, barH);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.65;
          ctx.fillRect(barX + 1.5, barY + 3, 2, barH * 0.45);
          ctx.globalAlpha = 1;
        }

        // 塔尖天线与闪光航标点
        if (rng() > 0.52) {
          const spireX = x + w * 0.5;
          const spireH = 22 + rng() * 36;
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(spireX, topY);
          ctx.lineTo(spireX, topY - spireH);
          ctx.stroke();
          this._skyBeacons.push({
            wx: spireX,
            wy: topY - spireH,
            color: rng() > 0.5 ? '#f43f5e' : '#22d3ee',
            phase: rng() * Math.PI * 2,
          });
        }

        x += w + 8 + rng() * 24;
      }
    }

    // 南部下层都市高塔俯视顶面（营造浮空平台悬浮在百米高空的震撼纵深！）
    let sx = BG_MIN_X + 30;
    while (sx < BG_MIN_X + BG_W - 40) {
      const w = 58 + rng() * 78;
      const topY = 560 + rng() * 260;
      const bottomY = BG_MIN_Y + BG_H;
      ctx.fillStyle = '#080f21';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.lineWidth = 1.1;
      ctx.fillRect(sx, topY, w, bottomY - topY);
      ctx.strokeRect(sx, topY, w, bottomY - topY);

      // 楼顶发光霓虹边线（俯视质感）
      const roofCol = neonPool[Math.floor(rng() * neonPool.length)];
      ctx.fillStyle = roofCol;
      ctx.globalAlpha = 0.36;
      ctx.fillRect(sx + 6, topY + 6, w - 12, 3);
      ctx.globalAlpha = 1;

      if (rng() > 0.55) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
        for (let wy = topY + 24; wy < bottomY - 20; wy += 18) {
          ctx.fillRect(sx + 10, wy, w - 20, 2);
        }
      }
      sx += w + 14 + rng() * 30;
    }
  }

  _drawStaticViaducts(ctx) {
    ctx.save();
    // 顶部与底部远景空中高架环道暗带
    const paths = [
      { y1: -255, y2: -110 },
      { y1: 635, y2: 515 },
      { y1: 725, y2: 610 },
    ];
    for (const p of paths) {
      ctx.strokeStyle = 'rgba(15, 25, 48, 0.85)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(BG_MIN_X, p.y1);
      ctx.lineTo(BG_MIN_X + BG_W, p.y2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(BG_MIN_X, p.y1 - 6);
      ctx.lineTo(BG_MIN_X + BG_W, p.y2 - 6);
      ctx.moveTo(BG_MIN_X, p.y1 + 6);
      ctx.lineTo(BG_MIN_X + BG_W, p.y2 + 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawFloatingTitaniumDeck(ctx, rng) {
    const padOuter = 0.92;
    const oT = gridToWorld(-padOuter, -padOuter);
    const oR = gridToWorld(GRID_SIZE + padOuter, -padOuter);
    const oB = gridToWorld(GRID_SIZE + padOuter, GRID_SIZE + padOuter);
    const oL = gridToWorld(-padOuter, GRID_SIZE + padOuter);
    const slabDepth = 38;

    ctx.save();

    // 浮空平台底部青蓝反重力推进光雾
    const underGlow = ctx.createRadialGradient(oB.wx, oB.wy + slabDepth + 24, 24, oB.wx, oB.wy + slabDepth + 12, 340);
    underGlow.addColorStop(0, 'rgba(34, 211, 238, 0.34)');
    underGlow.addColorStop(0.55, 'rgba(56, 189, 248, 0.12)');
    underGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = underGlow;
    ctx.beginPath();
    ctx.ellipse(oB.wx, oB.wy + slabDepth + 14, 340, 125, 0, 0, Math.PI * 2);
    ctx.fill();

    // 浮空平台前左厚重装甲切面
    ctx.beginPath();
    ctx.moveTo(oL.wx, oL.wy);
    ctx.lineTo(oB.wx, oB.wy);
    ctx.lineTo(oB.wx, oB.wy + slabDepth);
    ctx.lineTo(oL.wx, oL.wy + slabDepth * 0.72);
    ctx.closePath();
    const leftHullG = ctx.createLinearGradient(oL.wx, oL.wy, oB.wx, oB.wy + slabDepth);
    leftHullG.addColorStop(0, '#18233a');
    leftHullG.addColorStop(1, '#0c1324');
    ctx.fillStyle = leftHullG;
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 浮空平台前右厚重装甲切面
    ctx.beginPath();
    ctx.moveTo(oB.wx, oB.wy);
    ctx.lineTo(oR.wx, oR.wy);
    ctx.lineTo(oR.wx, oR.wy + slabDepth * 0.72);
    ctx.lineTo(oB.wx, oB.wy + slabDepth);
    ctx.closePath();
    const rightHullG = ctx.createLinearGradient(oB.wx, oB.wy, oR.wx, oR.wy + slabDepth);
    rightHullG.addColorStop(0, '#10182b');
    rightHullG.addColorStop(1, '#070c18');
    ctx.fillStyle = rightHullG;
    ctx.fill();
    ctx.stroke();

    // 装甲侧壁嵌入式发光青蓝反重力推进口
    for (let k = 1; k <= 5; k++) {
      const f = k / 6;
      const lx = lerp(oL.wx, oB.wx, f);
      const ly = lerp(oL.wy, oB.wy, f) + slabDepth * 0.44;
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(lx - 10, ly - 2.5, 20, 4);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.fillRect(lx - 14, ly - 5, 28, 10);

      const rx = lerp(oB.wx, oR.wx, f);
      const ry = lerp(oB.wy, oR.wy, f) + slabDepth * 0.44;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(rx - 10, ry - 2.5, 20, 4);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.fillRect(rx - 14, ry - 5, 28, 10);
    }

    // 外圈工业金属缓冲走廊（允许战场外沿下兵区域，一眼清晰！）
    ctx.beginPath();
    ctx.moveTo(oT.wx, oT.wy);
    ctx.lineTo(oR.wx, oR.wy);
    ctx.lineTo(oB.wx, oB.wy);
    ctx.lineTo(oL.wx, oL.wy);
    ctx.closePath();
    ctx.fillStyle = '#172238';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 外圈安全区荧光斜纹标线（低调质感）
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < GRID_SIZE; i += 1.5) {
      const markers = [
        [gridToWorld(i, -0.78), gridToWorld(i + 0.7, -0.78)],
        [gridToWorld(i, GRID_SIZE + 0.78), gridToWorld(i + 0.7, GRID_SIZE + 0.78)],
        [gridToWorld(-0.78, i), gridToWorld(-0.78, i + 0.7)],
        [gridToWorld(GRID_SIZE + 0.78, i), gridToWorld(GRID_SIZE + 0.78, i + 0.7)],
      ];
      for (const [a, b] of markers) {
        ctx.beginPath();
        ctx.moveTo(a.wx, a.wy);
        ctx.lineTo(b.wx, b.wy);
        ctx.stroke();
      }
    }

    // 18x18 暗钛合金棋盘主甲板
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        const isLight = (gx + gy) % 2 === 0;
        const c0 = gridToWorld(gx, gy);
        const c1 = gridToWorld(gx + 1, gy);
        const c2 = gridToWorld(gx + 1, gy + 1);
        const c3 = gridToWorld(gx, gy + 1);

        ctx.beginPath();
        ctx.moveTo(c0.wx, c0.wy);
        ctx.lineTo(c1.wx, c1.wy);
        ctx.lineTo(c2.wx, c2.wy);
        ctx.lineTo(c3.wx, c3.wy);
        ctx.closePath();
        ctx.fillStyle = isLight ? '#141e33' : '#10182b';
        ctx.fill();
      }
    }

    // 主甲板内部精密电路蚀刻纹 + 中心微弱青蓝冷光聚焦
    const dT = gridToWorld(0, 0);
    const dR = gridToWorld(GRID_SIZE, 0);
    const dB = gridToWorld(GRID_SIZE, GRID_SIZE);
    const dL = gridToWorld(0, GRID_SIZE);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(dT.wx, dT.wy);
    ctx.lineTo(dR.wx, dR.wy);
    ctx.lineTo(dB.wx, dB.wy);
    ctx.lineTo(dL.wx, dL.wy);
    ctx.closePath();
    ctx.clip();

    const centerGlow = ctx.createRadialGradient(0, 243, 25, 0, 243, 470);
    centerGlow.addColorStop(0, 'rgba(34, 211, 238, 0.09)');
    centerGlow.addColorStop(0.55, 'rgba(59, 130, 246, 0.03)');
    centerGlow.addColorStop(1, 'rgba(3, 7, 18, 0.28)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(-520, -20, 1040, 540);

    // 精致暗青电路网格蚀刻线
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.075)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < GRID_SIZE; i++) {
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

    // 局部亮青主干电路与节点焊盘
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
    ctx.lineWidth = 1.6;
    for (const idx of [3, 9, 15]) {
      const a = gridToWorld(idx, 0);
      const b = gridToWorld(idx, GRID_SIZE);
      const c = gridToWorld(0, idx);
      const d = gridToWorld(GRID_SIZE, idx);
      ctx.beginPath();
      ctx.moveTo(a.wx, a.wy);
      ctx.lineTo(b.wx, b.wy);
      ctx.moveTo(c.wx, c.wy);
      ctx.lineTo(d.wx, d.wy);
      ctx.stroke();
    }

    for (let i = 0; i < 36; i++) {
      const gx = 1 + Math.floor(rng() * (GRID_SIZE - 2));
      const gy = 1 + Math.floor(rng() * (GRID_SIZE - 2));
      const pt = gridToWorld(gx, gy);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(244, 63, 94, 0.28)' : 'rgba(34, 211, 238, 0.3)';
      ctx.beginPath();
      ctx.arc(pt.wx, pt.wy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 18x18 内框青色激光边界线
    ctx.beginPath();
    ctx.moveTo(dT.wx, dT.wy);
    ctx.lineTo(dR.wx, dR.wy);
    ctx.lineTo(dB.wx, dB.wy);
    ctx.lineTo(dL.wx, dL.wy);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 4 座发光全息角标信标柱
    const pylons = [
      gridToWorld(-0.55, -0.55),
      gridToWorld(GRID_SIZE + 0.55, -0.55),
      gridToWorld(GRID_SIZE + 0.55, GRID_SIZE + 0.55),
      gridToWorld(-0.55, GRID_SIZE + 0.55),
    ];
    for (const p of pylons) {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.fillRect(p.wx - 4, p.wy - 16, 8, 17);
      ctx.strokeRect(p.wx - 4, p.wy - 16, 8, 17);
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(p.wx, p.wy - 16, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.wx, p.wy - 16, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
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
        // 横屏旗舰特写：主城饱满展示立体城堡与周围建筑，战斗恰到好处看清整座敌营与下兵草坪
        const idealByW = isBattle ? w / 1060 : w / 790;
        const idealByH = isBattle ? h / 540 : h / 425;
        targetZoom = clamp(Math.min(idealByW, idealByH), isBattle ? 0.52 : 0.72, 1.25);
      } else {
        // 竖屏兼容兜底：镜头拉近饱满展示城堡与周围建筑，避免大片空洞留白
        const idealByW = isBattle ? w / 1020 : w / 550;
        const idealByH = isBattle ? h / 580 : h / 430;
        targetZoom = clamp(Math.min(idealByW, idealByH), isBattle ? 0.36 : 0.68, 1.2);
      }
    } else {
      targetZoom = clamp(targetZoom, this.camera.minZoom, this.camera.maxZoom);
    }

    this.camera.zoom = targetZoom;
    const { wx, wy } = gridToWorld(gx, gy);
    this.camera.offsetX = w * 0.5 - wx * targetZoom;
    this.camera.offsetY = h * (isBattle ? 0.45 : 0.48) - wy * targetZoom;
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
  // 6x4 赛博弈战竞技场几何变换
  // =========================================================================
  _computeArenaMetrics() {
    const w = this.viewWidth || 844;
    const h = this.viewHeight || 390;
    const isLandscape = w > h;
    if (isLandscape) {
      // 横屏金铲铲经典宽阔棋盘：上移留足底部战报/操控栏空间，底边金框完整外露绝不被盖！
      const topMargin = clamp(h * 0.145, 52, 76);
      const bottomMargin = clamp(h * 0.275, 102, 126);
      const availH = Math.max(138, h - topMargin - bottomMargin);
      const boardH = clamp(availH * 0.90, 138, 300);
      const bottomW = clamp(Math.min(w * 0.58, boardH * 2.15), 310, 580);
      const topY = topMargin + Math.max(0, (availH - boardH) * 0.42);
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

  hitTestArenaAllyToken(sx, sy, squadHeroes) {
    if (!Array.isArray(squadHeroes) || squadHeroes.length === 0) return null;
    // 优先按我方英雄实际悬浮圆形头像圆心命中（避免点到第2排头像上半截落入敌方第1排）
    let best = null;
    let bestDist = Infinity;
    for (const h of squadHeroes) {
      if (!h || !Number.isFinite(Number(h.col)) || !Number.isFinite(Number(h.row))) continue;
      const pos = this._arenaCellToScreen(h.col + 0.5, h.row + 0.5);
      const s = pos.scale;
      const cy = pos.y - 19 * s;
      const dHead = Math.hypot(sx - pos.x, sy - cy);
      const dBase = Math.hypot(sx - pos.x, (sy - (pos.y + 3 * s)) * 1.45);
      const hitR = 23 * s;
      const d = Math.min(dHead, dBase);
      if (d <= hitR && d < bestDist) {
        bestDist = d;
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
    return { x: sx, y: sy, scale: lerp(0.84, 1.08, clamp(v, 0, 1)) };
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
      const hUp = getBuildingVisualHeight(b.type, b.level) * 0.88;
      const hDown = size * HALF_H * 0.72;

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
      const colors = ['#22d3ee', '#f43f5e', '#fbbf24', '#a3e635', '#c084fc'];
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
        text: text !== undefined && text !== null ? text : (type === 'upgrade' ? '升级完成！' : '建造完成！'),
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
  // 主城赛博都市渲染 (renderVillage)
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
    ctx.fillStyle = '#3c8028';
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    ctx.translate(this.camera.offsetX, this.camera.offsetY);
    ctx.scale(this.camera.zoom, this.camera.zoom);

    // 1. 离屏雨夜摩天楼全景与浮空钛合金甲板 + 动态高空车流与电路光脉
    this._drawCyberStage(ctx, tSec);

    // 2. 建造/移动模式发光全息网格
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

    // 3. 更新巡逻工程无人机 & 兵营驻扎小兵/已编队英雄弈子
    this._updateDrones(buildings, nowMs, dtSec);
    this._updateCampUnits(state, buildings, dtSec);

    const wallSet = this._buildWallSet(buildings, uiCtx.movingBuildingId);
    const fillRatios = this._computeVillageFillRatios(state, buildings);

    // 4. 选中建筑全息高亮底座
    if (selectedB && selectedB.id !== uiCtx.movingBuildingId) {
      this._drawSelectionHighlight(ctx, selectedB, tSec);
    }

    // 5. 等距深度排序：建筑 + 兵营小兵与英雄弈子 + 工程无人机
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

    // 7. 前景覆盖层：施工进度条 + 精简霓虹收集光标 + 建筑等级徽标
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

    // 9. 屏幕空间柔和霓虹细雨
    this._drawScreenRain(ctx, tSec, 0.85);
  }

  // =========================================================================
  // 实时攻防 / 黑客入侵 / 守城演练渲染 (renderBattle)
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
    ctx.fillStyle = '#3c8028';
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    ctx.translate(this.camera.offsetX + shake.x, this.camera.offsetY + shake.y);
    ctx.scale(this.camera.zoom, this.camera.zoom);

    // 1. 雨夜赛博浮空平台舞台
    this._drawCyberStage(ctx, tSec);

    // 2. 街头恶魔彩绘签名格（荧光涂鸦菱形格）
    if (Array.isArray(snapshot.paintedHexes) && snapshot.paintedHexes.length > 0) {
      this._drawPaintedHexesIso(ctx, snapshot.paintedHexes, tSec);
    }

    // 3. 禁放区霓虹红边轮廓（守城模式改为绘制敌军进军红虚线预警轨）
    if (uiCtx.showForbidden) {
      this._drawForbiddenZone(ctx, buildings, tSec);
    } else if (snapshot.mode === 'defense') {
      const liveB = buildings.filter((b) => !b.destroyed && !b.isWall);
      const invaders = Array.isArray(snapshot.troops) ? snapshot.troops : [];
      if (liveB.length > 0 && invaders.length > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.42)';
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
            if (d < bestD) { bestD = d; best = b; }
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

    // 4. 地面法术阵（超频协议 / 纳米修复场）与短暂涂鸦溅射光斑
    const spells = Array.isArray(snapshot.spells) ? snapshot.spells : [];
    for (const sp of spells) {
      this._drawGroundSpell(ctx, sp, tSec);
    }
    this._drawGraffitiStains(ctx, dtSec);

    // 5. 被摧毁建筑焦黑电弧废墟
    for (const b of buildings) {
      if (b.destroyed) {
        this._drawRubble(ctx, b, tSec);
      }
    }

    // 6. 深度排序渲染存活建筑 + 战术小兵 + 英雄弈子
    const wallSet = this._buildWallSet(buildings, null);
    const renderables = [];
    for (const b of buildings) {
      if (b.destroyed) continue;
      const size = getBuildingSize(b);
      renderables.push({ kind: 'building', depth: b.x + b.y + size, data: b });
    }

    const troops = Array.isArray(snapshot.troops) ? snapshot.troops : [];
    for (const tr of troops) {
      if (tr.state === 'dead' || tr.hp <= 0) continue;
      renderables.push({ kind: 'troop', depth: tr.x + tr.y + 0.16, data: tr });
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
      } else if (item.data.isHero || item.data.heroId) {
        this._drawHeroUnit(ctx, item.data, tSec, true);
      } else {
        this._drawTroop(ctx, item.data, tSec, true, snapshot.mode === 'defense');
      }
    }

    // 7. 上升法术能量粒子
    for (const sp of spells) {
      this._drawSpellParticles(ctx, sp, tSec);
    }

    // 8. 弹道（电磁炮、狙击激光箭、等离子迫击炮弹、电弧球、波比回旋盾、金克丝火箭）
    const projectiles = Array.isArray(snapshot.projectiles) ? snapshot.projectiles : [];
    for (const p of projectiles) {
      this._drawProjectile(ctx, p, tSec, false);
    }

    // 9. 战斗与 8 大英雄专属大招特效 + 渲染器飞溅碎片
    for (const ef of effects) {
      this._drawBattleEffect(ctx, ef, tSec, false);
    }
    this._updateAndDrawLocalBattleFx(ctx, dtSec);

    // 10. 建筑血条 + 小兵血条 + 英雄弈子星标/血蓝护盾三联条
    for (const b of buildings) {
      if (!b.destroyed && b.maxHp > 0 && b.hp < b.maxHp) {
        this._drawBuildingHpBar(ctx, b);
      }
    }
    for (const tr of troops) {
      if (tr.state === 'dead' || tr.hp <= 0) continue;
      if (tr.isHero || tr.heroId) {
        const { wx, wy } = gridToWorld(tr.x, tr.y);
        const bossScale = tr.isCyberBossFinal ? 1.24 : 1.0;
        this._drawHeroBars(ctx, wx, wy - 36 * bossScale, tr, 1);
      } else if (tr.maxHp > 0 && (snapshot.mode === 'defense' || tr.hp < tr.maxHp)) {
        this._drawTroopHpBar(ctx, tr, snapshot.mode === 'defense');
      }
    }

    // 11. 战斗与掠夺飘字
    const floatingTexts = Array.isArray(snapshot.floatingTexts) ? snapshot.floatingTexts : [];
    for (const ft of floatingTexts) {
      this._drawBattleFloatingText(ctx, ft, false);
    }

    ctx.restore();
    this._drawScreenRain(ctx, tSec, 0.68);
  }

  // =========================================================================
  // 创新模式二：6x4 赛博弈战竞技场渲染 (renderArena)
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

    // 1. 阳光绿野石砌部落角斗场背景 + 四周森谷树林、巨石与燃火石柱战旗（彻底告别简陋素地！）
    const bgG = ctx.createLinearGradient(0, 0, 0, this.viewHeight);
    bgG.addColorStop(0, '#2b6621');
    bgG.addColorStop(0.35, '#4b9834');
    bgG.addColorStop(0.72, '#3d8229');
    bgG.addColorStop(1, '#25561b');
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    const sunArena = ctx.createRadialGradient(m.cx, m.topY - 26, 20, m.cx, m.topY + m.boardH * 0.4, Math.max(this.viewWidth, this.viewHeight) * 0.65);
    sunArena.addColorStop(0, 'rgba(254, 249, 195, 0.28)');
    sunArena.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sunArena;
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    // 震屏偏移
    ctx.translate(shake.x, shake.y);

    // 2. 6x4 阳光石砌角斗场立体基座
    const pTL = this._arenaCellToScreen(0, 0);
    const pTR = this._arenaCellToScreen(6, 0);
    const pBR = this._arenaCellToScreen(6, 4);
    const pBL = this._arenaCellToScreen(0, 4);

    // 周边松树林、橡树丛与巨石点缀（环绕角斗场外侧绿野，商业级大作纵深感）
    const drawArenaTree = (tx, ty, s, oak) => {
      ctx.save();
      ctx.fillStyle = 'rgba(18, 46, 12, 0.34)';
      ctx.beginPath();
      ctx.ellipse(tx + 2 * s, ty + 4 * s, 16 * s, 7.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(tx - 3 * s, ty - 8 * s, 6 * s, 12 * s);
      if (oak) {
        ctx.fillStyle = '#2c7621';
        ctx.beginPath();
        ctx.arc(tx - 7 * s, ty - 14 * s, 10 * s, 0, Math.PI * 2);
        ctx.arc(tx + 7 * s, ty - 13 * s, 9.5 * s, 0, Math.PI * 2);
        ctx.arc(tx, ty - 20 * s, 11.5 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5bb83e';
        ctx.beginPath();
        ctx.arc(tx - 4 * s, ty - 20 * s, 7.5 * s, 0, Math.PI * 2);
        ctx.fill();
      } else {
        for (const ly of [
          { y: -7, w: 16, h: 16, col: '#225d1c', hi: '#328228' },
          { y: -17, w: 12, h: 14, col: '#2c7623', hi: '#46a335' },
          { y: -25, w: 8.5, h: 11, col: '#3b922d', hi: '#64c64a' },
        ]) {
          ctx.beginPath();
          ctx.moveTo(tx, ty + (ly.y - ly.h) * s);
          ctx.lineTo(tx + ly.w * s, ty + ly.y * s);
          ctx.lineTo(tx - ly.w * s, ty + ly.y * s);
          ctx.closePath();
          ctx.fillStyle = ly.col;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(tx, ty + (ly.y - ly.h) * s);
          ctx.lineTo(tx + 1.5 * s, ty + ly.y * s);
          ctx.lineTo(tx - ly.w * s, ty + ly.y * s);
          ctx.closePath();
          ctx.fillStyle = ly.hi;
          ctx.fill();
        }
      }
      ctx.restore();
    };
    const decoTrees = [
      [pTL.x - 62, pTL.y + 8, 0.92, false],
      [pTL.x - 102, pTL.y + 44, 1.05, true],
      [pBL.x - 56, pBL.y - 12, 0.98, false],
      [pBL.x - 108, pBL.y + 6, 0.85, true],
      [pTR.x + 62, pTR.y + 10, 0.94, true],
      [pTR.x + 104, pTR.y + 48, 1.05, false],
      [pBR.x + 58, pBR.y - 14, 0.96, true],
      [pBR.x + 106, pBR.y + 8, 0.86, false],
    ];
    for (const [tx, ty, ts, isOak] of decoTrees) {
      if (tx > -20 && tx < this.viewWidth + 20) drawArenaTree(tx, ty, ts, isOak);
    }

    // 草坪柔和落地大阴影
    ctx.fillStyle = 'rgba(18, 46, 12, 0.38)';
    ctx.beginPath();
    ctx.moveTo(pTL.x - 16, pTL.y - 4);
    ctx.lineTo(pTR.x + 16, pTR.y - 4);
    ctx.lineTo(pBR.x + 22, pBR.y + 24);
    ctx.lineTo(pBL.x - 22, pBL.y + 24);
    ctx.closePath();
    ctx.fill();

    // 石砌立体厚边前缘（带石砖分缝质感）
    ctx.beginPath();
    ctx.moveTo(pBL.x - 12, pBL.y + 8);
    ctx.lineTo(pBR.x + 12, pBR.y + 8);
    ctx.lineTo(pBR.x + 8, pBR.y + 20);
    ctx.lineTo(pBL.x - 8, pBL.y + 20);
    ctx.closePath();
    ctx.fillStyle = '#5c4a37';
    ctx.fill();
    ctx.strokeStyle = '#d4b483';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 角斗场暖砂岩外框甲板
    ctx.beginPath();
    ctx.moveTo(pTL.x - 12, pTL.y - 8);
    ctx.lineTo(pTR.x + 12, pTR.y - 8);
    ctx.lineTo(pBR.x + 12, pBR.y + 8);
    ctx.lineTo(pBL.x - 12, pBL.y + 8);
    ctx.closePath();
    ctx.fillStyle = '#8d785d';
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 四隅部落石柱与跳动火盆（红=敌阵 / 蓝=我阵，极具仪式感！）
    const drawBrazierPillar = (bx, by, bannerCol) => {
      ctx.save();
      ctx.fillStyle = '#786855';
      ctx.strokeStyle = '#3b2e23';
      ctx.lineWidth = 1.2;
      ctx.fillRect(bx - 6, by - 14, 12, 16);
      ctx.strokeRect(bx - 6, by - 14, 12, 16);
      ctx.fillStyle = '#a8967e';
      ctx.fillRect(bx - 7.5, by - 16, 15, 3.5);
      // 摇曳暖火光
      const flk = Math.sin(tSec * 9 + bx) * 1.5;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(bx, by - 19, 4.8 + flk * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(bx, by - 20, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // 小战旗飘带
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
    drawBrazierPillar(pTL.x - 15, pTL.y - 2, '#dc2626');
    drawBrazierPillar(pTR.x + 15, pTR.y - 2, '#dc2626');
    drawBrazierPillar(pBL.x - 15, pBL.y + 4, '#0284c7');
    drawBrazierPillar(pBR.x + 15, pBR.y + 4, '#0284c7');

    // 构建街头恶魔彩绘签名格查找表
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

    // 3. 逐格绘制 24 个清晰石砖战棋格（敌方暖绯石砖 / 我方青金石砖）
    for (let row = 0; row < 4; row++) {
      const isAllyRow = row >= 2;
      for (let col = 0; col < 6; col++) {
        const a = this._arenaCellToScreen(col + 0.05, row + 0.06);
        const b = this._arenaCellToScreen(col + 0.95, row + 0.06);
        const c = this._arenaCellToScreen(col + 0.95, row + 0.94);
        const d = this._arenaCellToScreen(col + 0.05, row + 0.94);

        const isPainted = paintedMap.has(`${col},${row}`);
        const isHover = hoverCell && hoverCell.col === col && hoverCell.row === row;
        const isSel = selectedCell && selectedCell.col === col && selectedCell.row === row;

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();

        if (isHover) {
          ctx.fillStyle = isAllyRow ? 'rgba(56, 189, 248, 0.45)' : 'rgba(244, 63, 94, 0.40)';
        } else if (isSel) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.46)';
        } else if (isPainted) {
          const pulse = 0.28 + 0.12 * Math.sin(tSec * 3.8 + col + row);
          ctx.fillStyle = `rgba(245, 158, 11, ${pulse.toFixed(3)})`;
        } else {
          const alt = (col + row) % 2 === 0;
          ctx.fillStyle = isAllyRow
            ? alt
              ? '#dbe5d2'
              : '#ccd9c3'
            : alt
              ? '#e4d2c6'
              : '#d7c1b4';
        }
        ctx.fill();

        // 顶部柔和石砖高光棱线
        ctx.strokeStyle = 'rgba(255, 251, 235, 0.42)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(a.x + 2, a.y + 1);
        ctx.lineTo(b.x - 2, b.y + 1);
        ctx.stroke();

        ctx.lineWidth = isHover || isSel ? 2.4 : isPainted ? 1.9 : 1.1;
        ctx.strokeStyle = isHover
          ? isAllyRow
            ? '#0284c7'
            : '#e11d48'
          : isSel
            ? '#d97706'
            : isPainted
              ? '#f59e0b'
              : isAllyRow
                ? 'rgba(72, 108, 80, 0.46)'
                : 'rgba(146, 76, 62, 0.42)';
        ctx.stroke();

        // 暖金符文强攻增益格（取代刺眼荧光绿框）
        if (isPainted) {
          const ph = paintedMap.get(`${col},${row}`);
          const mid = this._arenaCellToScreen(col + 0.5, row + 0.5);
          ctx.save();
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(mid.x, mid.y, 16, 8.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(120, 53, 15, 0.78)';
          ctx.beginPath();
          ctx.arc(mid.x, mid.y - 1, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.font = `900 9px ${FONT_UI}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', mid.x, mid.y - 0.5);
          if (isPrep && ph?.buffLabel) {
            ctx.font = `800 8.5px ${FONT_UI}`;
            ctx.fillStyle = 'rgba(66, 32, 6, 0.9)';
            ctx.beginPath();
            ctx.roundRect(mid.x - 24, mid.y + 7, 48, 12, 4);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.fillText(ph.buffLabel, mid.x, mid.y + 13);
          }
          ctx.restore();
        }
      }
    }

    // 布阵期清晰标注「前排·肉盾/突袭」与「后排·射手/法师」站位提示
    if (isPrep && this.viewWidth > 520) {
      const r2L = this._arenaCellToScreen(0, 2.5);
      const r3L = this._arenaCellToScreen(0, 3.5);
      ctx.save();
      ctx.font = `800 10px ${FONT_UI}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const item of [
        { y: r2L.y, x: r2L.x - 32, text: '前排 · 肉盾/突袭', col: '#7dd3fc' },
        { y: r3L.y, x: r3L.x - 32, text: '后排 · 射手/法师', col: '#fda4af' },
      ]) {
        const tw = ctx.measureText(item.text).width + 14;
        ctx.fillStyle = 'rgba(26, 18, 12, 0.78)';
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

    // 4. 敌我分界鎏金战线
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
    ctx.strokeStyle = 'rgba(254, 249, 195, 0.75)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(midL.x + 14, midL.y);
    ctx.lineTo(midR.x - 14, midR.y);
    ctx.stroke();

    // 5. 收集场上所有弈子（支持战斗态 snapshot.troops 与备战态 uiCtx.prepUnits）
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
          facing: u.team === 'enemy' ? Math.PI * 0.5 : -Math.PI * 0.5,
          walkPhase: 0,
          attackAnim: 0,
        });
      }
    }

    // 按纵坐标 row 从远到近排序渲染
    units.sort((a, b) => (a.y ?? 0) - (b.y ?? 0));

    for (const u of units) {
      const pos = this._arenaCellToScreen(u.x, u.y);
      const isSelectedUnit = uiCtx.selectedUid && u.uid === uiCtx.selectedUid;
      if (isSelectedUnit) {
        ctx.save();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + 2, 24 * pos.scale, 11 * pos.scale, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      this._drawArenaHeroToken(ctx, u, pos.x, pos.y, pos.scale, tSec, !isPrep);
    }

    // 6. 竞技场弹道与大招特效
    const projectiles = Array.isArray(snap.projectiles) ? snap.projectiles : [];
    for (const p of projectiles) {
      this._drawProjectile(ctx, p, tSec, true);
    }
    for (const ef of effects) {
      this._drawBattleEffect(ctx, ef, tSec, true);
    }
    this._updateAndDrawLocalBattleFx(ctx, dtSec);

    // 7. 竞技场英雄血/护盾/蓝三联条（紧贴头像顶框上方，距上一排棋子底座留足 10px+ 空气带永不相撞！）
    if (!isPrep) {
      for (const u of units) {
        const pos = this._arenaCellToScreen(u.x, u.y);
        const bossMult = u.isCyberBossFinal ? 1.12 : 1.0;
        const barY = pos.y - 36.5 * pos.scale * bossMult;
        this._drawHeroBars(ctx, pos.x, barY, u, pos.scale * 0.88, false);
      }
    }

    // 8. 漂浮伤害/技能飘字
    const floatingTexts = Array.isArray(snap.floatingTexts) ? snap.floatingTexts : [];
    for (const ft of floatingTexts) {
      this._drawBattleFloatingText(ctx, ft, true);
    }

    ctx.restore();
    this._drawScreenRain(ctx, tSec, 0.55);
  }

  // =========================================================================
  // 赛博雨夜舞台与动态大气特效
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
    if (this._bgCanvas) {
      ctx.drawImage(this._bgCanvas, BG_MIN_X, BG_MIN_Y, BG_W, BG_H);
    }
    // 溪流微光涟漪动态点缀（轻盈灵动，绝不杂乱）
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.48)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const gx = 19.6 + (i % 2) * 1.4;
      const gy = 5.5 + i * 2.3 + Math.sin(tSec * 1.5 + i) * 0.28;
      const p = gridToWorld(gx, gy);
      const len = 14 + Math.sin(tSec * 2.2 + i * 1.7) * 5;
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(tSec * 2.4 + i);
      ctx.beginPath();
      ctx.moveTo(p.wx - len * 0.5, p.wy);
      ctx.lineTo(p.wx + len * 0.5, p.wy + 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawScreenRain(ctx, tSec, intensity = 0.8) {
    // 改为优美柔和的暖阳金色微尘与白花瓣缓缓飘舞（彻底告别冰冷黑雨！）
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = this.viewWidth;
    const h = this.viewHeight;
    const count = Math.min(20, this._rainDrops.length);
    for (let i = 0; i < count; i++) {
      const r = this._rainDrops[i];
      const u = (((r.u + tSec * 0.018 * (0.6 + (i % 3) * 0.3) + Math.sin(tSec * 0.8 + i) * 0.015) % 1) + 1) % 1;
      const v = (((r.v + tSec * 0.025 * (0.7 + (i % 2) * 0.4)) % 1) + 1) % 1;
      const sx = u * w;
      const sy = v * h;
      const twinkle = 0.22 + 0.26 * Math.sin(tSec * 2.2 + i * 1.3);
      ctx.fillStyle = i % 3 === 0 ? '#fef9c3' : '#ffffff';
      ctx.globalAlpha = twinkle * Math.min(1, intensity);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 2.6, 1.5, tSec + i, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawBuildGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1.2;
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
    ctx.fillStyle = valid ? 'rgba(74, 222, 128, 0.34)' : 'rgba(244, 63, 94, 0.4)';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = valid ? '#4ade80' : '#fb7185';
    ctx.stroke();

    ctx.globalAlpha = valid ? 0.84 : 0.6;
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
  // 2.5D 赛博建筑几何基元与 12 大赛博建筑模型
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

  _drawCyberPad(ctx, x, y, size, rimColor = 'rgba(34, 211, 238, 0.5)') {
    const pad = 0.08;
    const p0 = gridToWorld(x + pad, y + pad);
    const p1 = gridToWorld(x + size - pad, y + pad);
    const p2 = gridToWorld(x + size - pad, y + size - pad);
    const p3 = gridToWorld(x + pad, y + size - pad);
    const mid = gridToWorld(x + size * 0.5, y + size * 0.5);

    ctx.save();
    // 雨夜湿滑地面环境光池 + 微微向下拉长的霓虹倒影
    const glowR = size * HALF_W * 1.15;
    const pool = ctx.createRadialGradient(mid.wx, mid.wy + 4, 4, mid.wx, mid.wy + 6, glowR);
    pool.addColorStop(0, rimColor);
    pool.addColorStop(0.55, 'rgba(34, 211, 238, 0.06)');
    pool.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(mid.wx, mid.wy + 7, glowR, glowR * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 柔和深影 (AO)
    ctx.beginPath();
    ctx.moveTo(p0.wx + 4, p0.wy + 5);
    ctx.lineTo(p1.wx + 7, p1.wy + 6);
    ctx.lineTo(p2.wx + 5, p2.wy + 8);
    ctx.lineTo(p3.wx + 2, p3.wy + 5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(2, 6, 16, 0.68)';
    ctx.fill();

    // 暗曜石金属基座板 + 受光棱线渐变
    ctx.beginPath();
    ctx.moveTo(p0.wx, p0.wy);
    ctx.lineTo(p1.wx, p1.wy);
    ctx.lineTo(p2.wx, p2.wy);
    ctx.lineTo(p3.wx, p3.wy);
    ctx.closePath();
    const padGrad = ctx.createLinearGradient(p0.wx, p0.wy, p2.wx, p2.wy);
    padGrad.addColorStop(0, '#1f2d47');
    padGrad.addColorStop(1, '#10182b');
    ctx.fillStyle = padGrad;
    ctx.fill();
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.restore();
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

  _drawBuilding(ctx, b, opt) {
    const size = getBuildingSize(b);
    const level = clamp(b.level || 1, 1, 5);
    const pal = getCyberLevelPalette(level);

    ctx.save();
    if (opt.isBattle && b.hitFlash > 0) {
      const shake = Math.sin(opt.tSec * 72) * 1.8 * Math.min(1, b.hitFlash * 4);
      ctx.translate(shake, 0);
    }

    const sprite = this._buildingImgs?.[b.type];
    if (b.type !== 'wall' && sprite && sprite.complete && sprite.naturalWidth > 0) {
      const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
      // 柔和草地椭圆投影 + 轻暖鹅卵石地基感
      ctx.fillStyle = 'rgba(22, 54, 14, 0.34)';
      ctx.beginPath();
      ctx.ellipse(c.wx, c.wy + (size === 3 ? 8 : 5), size * HALF_W * 0.86, size * HALF_H * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();

      // 升级/高本光环质感（4~5级建筑底座泛柔和鎏金边）
      if (level >= 4) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(c.wx, c.wy + (size === 3 ? 6 : 4), size * HALF_W * 0.82, size * HALF_H * 0.78, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 精准贴合等距地基的 2.5D 精灵尺寸映射
      const natW = sprite.naturalWidth;
      const natH = sprite.naturalHeight;
      const isTall = b.type === 'archertower' || b.type === 'wizardtower';
      const targetW =
        b.type === 'townhall'
          ? 168
          : isTall
            ? 84
            : b.type === 'collector' || b.type === 'elixirstorage'
              ? 96
              : 108;
      const drawW = targetW * (1 + (level - 1) * 0.025);
      const drawH = (drawW * natH) / natW;
      const footY = c.wy + (size === 3 ? 40 : 26);

      // 战斗开火微后坐力呼吸
      const recoil = opt.isBattle && DEFENSE_TYPES.has(b.type) && (b.cooldown || 0) > 0.75 ? -1.8 : 0;
      ctx.drawImage(sprite, c.wx - drawW * 0.5, footY - drawH + recoil, drawW, drawH);

      // 动态生命力点缀：大本营暖光微闪 / 收集器冒泡微光 / 兵营炉火微光
      if (!opt.constructInfo) {
        if (b.type === 'collector' || b.type === 'elixirstorage') {
          const bp = 0.25 + 0.2 * Math.sin(opt.tSec * 4 + b.x);
          ctx.fillStyle = `rgba(240, 171, 252, ${bp.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(c.wx, footY - drawH * 0.56, 7 + Math.sin(opt.tSec * 5) * 1.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (b.type === 'wizardtower') {
          const wp = 0.35 + 0.3 * Math.sin(opt.tSec * 5.2 + b.y);
          ctx.fillStyle = `rgba(216, 180, 254, ${wp.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(c.wx, footY - drawH + 14, 11, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else switch (b.type) {
      case 'townhall':
        this._drawTownHall(ctx, b, level, pal, opt.tSec);
        break;
      case 'goldmine':
        this._drawGoldMine(ctx, b, level, pal, opt.tSec);
        break;
      case 'collector':
        this._drawCollector(ctx, b, level, pal, opt.tSec);
        break;
      case 'goldstorage':
        this._drawGoldStorage(ctx, b, level, pal, opt.tSec, opt.fillRatios.gold);
        break;
      case 'elixirstorage':
        this._drawElixirStorage(ctx, b, level, pal, opt.tSec, opt.fillRatios.elixir);
        break;
      case 'barracks':
        this._drawBarracks(ctx, b, level, pal, opt.tSec);
        break;
      case 'lab':
        this._drawLab(ctx, b, level, pal, opt.tSec);
        break;
      case 'wall':
        this._drawWall(ctx, b, level, pal, opt.wallSet, opt.tSec);
        break;
      case 'cannon':
        this._drawCannon(ctx, b, level, pal, opt.tSec, opt.isBattle);
        break;
      case 'archertower':
        this._drawArcherTower(ctx, b, level, pal, opt.tSec, opt.isBattle);
        break;
      case 'mortar':
        this._drawMortar(ctx, b, level, pal, opt.tSec, opt.isBattle);
        break;
      case 'wizardtower':
        this._drawWizardTower(ctx, b, level, pal, opt.tSec, opt.isBattle);
        break;
      default:
        this._drawCyberPad(ctx, b.x, b.y, size, pal.neonSoft);
        this._drawIsoPrism(ctx, b.x + 0.2, b.y + 0.2, size - 0.4, size - 0.4, 0, 26, pal.armorTop, pal.armorLeft, pal.armorRight);
        break;
    }

    if (opt.isBattle && b.hitFlash > 0) {
      const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
      const h = getBuildingVisualHeight(b.type, level);
      ctx.fillStyle = `rgba(224, 242, 254, ${clamp(b.hitFlash * 2.2, 0, 0.55).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(c.wx, c.wy - h * 0.42, size * HALF_W * 0.5, h * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (opt.isBattle && opt.hpRatio < 0.72) {
      this._drawBattleDamageOverlay(ctx, b, size, opt.hpRatio, opt.tSec);
    }

    // 眩晕 EMP 电弧环（被蕾欧娜/妮蔻/黑客协议 EMP 瘫痪时）
    if (opt.isBattle && (b.stunTimer || 0) > 0) {
      const c = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
      const h = getBuildingVisualHeight(b.type, level);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(c.wx, c.wy - h * 0.85, 16, 7, Math.sin(opt.tSec * 8) * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (opt.constructInfo) {
      this._drawHoloBlueprint(ctx, b, size, opt.tSec);
    }

    ctx.restore();
  }

  // 1. 霓虹中枢塔 (Town Hall - 3x3)
  _drawTownHall(ctx, b, level, pal, tSec) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1.5, y + 1.5);
    this._drawCyberPad(ctx, x, y, 3, level >= 4 ? '#fbbf24' : '#22d3ee');

    // 底座发光激光环
    const ringPulse = 0.55 + 0.35 * Math.sin(tSec * 3.2);
    ctx.save();
    ctx.strokeStyle = level >= 4 ? `rgba(251, 191, 36, ${ringPulse.toFixed(2)})` : `rgba(34, 211, 238, ${ringPulse.toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(c.wx, c.wy + 2, 68, 34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 多层黑曜阶梯塔体
    this._drawIsoPrism(ctx, x + 0.2, y + 0.2, 2.6, 2.6, 0, 10, '#26344d', '#182236', '#0e1524', '#38bdf8', 1.1);
    const tier1H = 22 + level * 2.2;
    this._drawIsoPrism(ctx, x + 0.45, y + 0.45, 2.1, 2.1, 10, tier1H, pal.armorTop, pal.armorLeft, pal.armorRight, OUTLINE_DARK, 1.2);
    const tier2H = 16 + level * 1.6;
    this._drawIsoPrism(ctx, x + 0.78, y + 0.78, 1.44, 1.44, 10 + tier1H, tier2H, '#334155', '#1e293b', '#0f172a', pal.neon, 1.1);

    // 塔身发光垂直霓虹光带与流金/青色全息数据闸门
    const gatePos = gridToWorld(x + 1.5, y + 2.55);
    ctx.save();
    ctx.translate(gatePos.wx, gatePos.wy - 10);
    ctx.fillStyle = '#070c18';
    ctx.strokeStyle = pal.neon;
    ctx.lineWidth = 1.8;
    drawChamferRect(ctx, -11, -18, 22, 20, 5);
    ctx.fill();
    ctx.stroke();
    const gGlow = ctx.createLinearGradient(0, -16, 0, 2);
    gGlow.addColorStop(0, pal.neon);
    gGlow.addColorStop(1, 'rgba(34, 211, 238, 0.15)');
    ctx.fillStyle = gGlow;
    drawChamferRect(ctx, -7, -14, 14, 14, 3);
    ctx.fill();
    ctx.restore();

    // 右侧装甲窗缝霓虹条
    const sidePos = gridToWorld(x + 2.56, y + 1.5);
    ctx.fillStyle = level >= 4 ? '#fbbf24' : '#22d3ee';
    for (let k = 0; k < 3; k++) {
      ctx.fillRect(sidePos.wx - 8 + k * 6, sidePos.wy - 22 - k * 1.5, 3, 12);
    }

    // 顶部四支磁约束尖柱 + 悬浮旋转青金全息棱镜
    const topZ = 10 + tier1H + tier2H;
    const prongs = [
      gridToWorld(x + 0.85, y + 0.85),
      gridToWorld(x + 2.15, y + 0.85),
      gridToWorld(x + 2.15, y + 2.15),
      gridToWorld(x + 0.85, y + 2.15),
    ];
    ctx.strokeStyle = level >= 4 ? '#fbbf24' : '#64748b';
    ctx.lineWidth = 3;
    for (const p of prongs) {
      ctx.beginPath();
      ctx.moveTo(p.wx, p.wy - topZ);
      ctx.lineTo(lerp(p.wx, c.wx, 0.35), p.wy - topZ - 14);
      ctx.stroke();
    }

    const prismY = c.wy - topZ - 24 + Math.sin(tSec * 2.8) * 3.8;
    const spin = Math.cos(tSec * 1.9);
    const prismGlow = ctx.createRadialGradient(c.wx, prismY, 2, c.wx, prismY, 28);
    prismGlow.addColorStop(0, 'rgba(103, 232, 249, 0.9)');
    prismGlow.addColorStop(0.45, level >= 4 ? 'rgba(251, 191, 36, 0.45)' : 'rgba(34, 211, 238, 0.35)');
    prismGlow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = prismGlow;
    ctx.beginPath();
    ctx.arc(c.wx, prismY, 28, 0, Math.PI * 2);
    ctx.fill();

    // 旋转轨道光环
    ctx.save();
    ctx.translate(c.wx, prismY);
    ctx.strokeStyle = level >= 3 ? '#fbbf24' : '#67e8f9';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 7.5, Math.sin(tSec * 1.2) * 0.25, 0, Math.PI * 2);
    ctx.stroke();

    // 全息钻石八面体棱镜
    const midX = spin * 5.5;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(-11, 0);
    ctx.lineTo(0, 15);
    ctx.lineTo(midX, 0);
    ctx.closePath();
    ctx.fillStyle = '#22d3ee';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(11, 0);
    ctx.lineTo(0, 15);
    ctx.lineTo(midX, 0);
    ctx.closePath();
    ctx.fillStyle = level >= 4 ? '#fbbf24' : '#38bdf8';
    ctx.fill();

    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(11, 0);
    ctx.lineTo(0, 15);
    ctx.lineTo(-11, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // 2. 信用点矿机 (Gold Mine - 2x2)
  _drawGoldMine(ctx, b, level, pal, tSec) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1, y + 1);
    this._drawCyberPad(ctx, x, y, 2, 'rgba(251, 191, 36, 0.55)');

    // 暗钢算力基座
    this._drawIsoPrism(ctx, x + 0.22, y + 0.22, 1.56, 1.56, 0, 10, '#273146', '#192234', '#0f1624', '#fbbf24', 1);

    // 工业龙门架与律动下降的黄金算力钻头
    const drillBob = Math.abs(Math.sin(tSec * 5.2 + b.x)) * 7;
    ctx.save();
    // 两侧倾斜黑曜支架
    ctx.strokeStyle = level >= 4 ? '#fbbf24' : '#64748b';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c.wx - 17, c.wy - 4);
    ctx.lineTo(c.wx - 7, c.wy - 36);
    ctx.lineTo(c.wx + 7, c.wy - 36);
    ctx.lineTo(c.wx + 17, c.wy - 4);
    ctx.stroke();

    // 顶梁发光金条
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(c.wx - 9, c.wy - 39, 18, 5);

    // 发光黄金激光钻头
    const tipY = c.wy - 10 + drillBob;
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(c.wx - 6, c.wy - 34);
    ctx.lineTo(c.wx + 6, c.wy - 34);
    ctx.lineTo(c.wx + 2, tipY);
    ctx.lineTo(c.wx, tipY + 6);
    ctx.lineTo(c.wx - 2, tipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 钻孔处金色火花光晕
    const sparkG = ctx.createRadialGradient(c.wx, c.wy - 2, 1, c.wx, c.wy - 2, 15);
    sparkG.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
    sparkG.addColorStop(0.5, 'rgba(251, 191, 36, 0.45)');
    sparkG.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = sparkG;
    ctx.beginPath();
    ctx.ellipse(c.wx, c.wy - 2, 15, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 侧方堆叠发光金晶信用块
    const stackP = gridToWorld(x + 0.55, y + 1.55);
    for (let i = 0; i < Math.min(4, level + 1); i++) {
      ctx.fillStyle = i % 2 === 0 ? '#fbbf24' : '#f59e0b';
      ctx.strokeStyle = OUTLINE_DARK;
      ctx.lineWidth = 0.9;
      ctx.fillRect(stackP.wx - 7 + (i % 2) * 5, stackP.wy - 5 - i * 3.5, 9, 4.5);
      ctx.strokeRect(stackP.wx - 7 + (i % 2) * 5, stackP.wy - 5 - i * 3.5, 9, 4.5);
    }
    ctx.restore();
  }

  // 3. 霓虹能源井 (Elixir Collector - 2x2)
  _drawCollector(ctx, b, level, pal, tSec) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1, y + 1);
    this._drawCyberPad(ctx, x, y, 2, 'rgba(232, 121, 249, 0.55)');

    this._drawIsoPrism(ctx, x + 0.25, y + 0.25, 1.5, 1.5, 0, 9, '#2b2442', '#1d1830', '#120e21', '#e879f9', 1);

    const baseY = c.wy - 7;
    const tankH = 28 + level * 2;
    const rx = 14;
    const ry = 7.2;
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 3.6 + b.x);
    const liqH = tankH * (0.64 + pulse * 0.16);

    ctx.save();
    // 两侧洋红高能导管
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(c.wx - 20, baseY + 3);
    ctx.lineTo(c.wx - 13, baseY - 12);
    ctx.moveTo(c.wx + 20, baseY + 3);
    ctx.lineTo(c.wx + 13, baseY - 12);
    ctx.stroke();

    // 透明强化玻璃能量舱
    ctx.fillStyle = 'rgba(192, 132, 252, 0.16)';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(c.wx - rx, baseY - tankH);
    ctx.lineTo(c.wx - rx, baseY);
    ctx.ellipse(c.wx, baseY, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(c.wx + rx, baseY - tankH);
    ctx.ellipse(c.wx, baseY - tankH, rx, ry, 0, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();

    // 发光紫红等离子柱
    const pGrad = ctx.createLinearGradient(c.wx - rx, baseY, c.wx + rx, baseY - liqH);
    pGrad.addColorStop(0, '#a21caf');
    pGrad.addColorStop(0.5, '#f43f5e');
    pGrad.addColorStop(1, '#f0abfc');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.moveTo(c.wx - rx + 1.5, baseY - liqH);
    ctx.lineTo(c.wx - rx + 1.5, baseY - 1);
    ctx.ellipse(c.wx, baseY - 1, rx - 1.5, ry - 1, 0, Math.PI, 0, true);
    ctx.lineTo(c.wx + rx - 1.5, baseY - liqH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fae8ff';
    ctx.beginPath();
    ctx.ellipse(c.wx, baseY - liqH, rx - 1.5, ry - 1.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 上下律动等离子活塞顶盖
    const lift = Math.sin(tSec * 4.4 + b.y) * 4.5;
    const capY = baseY - tankH - 9 - lift;
    ctx.fillStyle = '#334155';
    ctx.fillRect(c.wx - 2.5, capY + 2, 5, 11 + lift);
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(c.wx, capY + 2, 11.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f0abfc';
    ctx.beginPath();
    ctx.arc(c.wx, capY - 2, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. 加密金库 (Gold Storage - 2x2)
  _drawGoldStorage(ctx, b, level, pal, tSec, fillRatio) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1, y + 1);
    const ratio = clamp(fillRatio ?? 0.5, 0.08, 1);
    this._drawCyberPad(ctx, x, y, 2, 'rgba(251, 191, 36, 0.52)');

    // 暗钛合金防弹玻璃仓底座
    this._drawIsoPrism(ctx, x + 0.22, y + 0.22, 1.56, 1.56, 0, 8, '#293245', '#1a2233', '#101624', '#fbbf24', 1.1);

    const baseY = c.wy - 5;
    const h = 24 + level * 2;
    const rx = 18;
    const ry = 9.5;
    const colH = Math.max(4, h * ratio);

    ctx.save();
    // 透明外舱壁
    ctx.fillStyle = 'rgba(251, 191, 36, 0.12)';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(c.wx - rx, baseY - h);
    ctx.lineTo(c.wx - rx, baseY);
    ctx.ellipse(c.wx, baseY, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(c.wx + rx, baseY - h);
    ctx.ellipse(c.wx, baseY - h, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 随储量动态升降的琥珀金光柱
    const gGrad = ctx.createLinearGradient(c.wx - rx, baseY, c.wx + rx, baseY - colH);
    gGrad.addColorStop(0, '#d97706');
    gGrad.addColorStop(0.5, '#fbbf24');
    gGrad.addColorStop(1, '#fef08a');
    ctx.fillStyle = gGrad;
    ctx.beginPath();
    ctx.moveTo(c.wx - rx + 3, baseY - colH);
    ctx.lineTo(c.wx - rx + 3, baseY - 1);
    ctx.ellipse(c.wx, baseY - 1, rx - 3, ry - 1.5, 0, Math.PI, 0, true);
    ctx.lineTo(c.wx + rx - 3, baseY - colH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.ellipse(c.wx, baseY - colH, rx - 3, ry - 1.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4 根暗钢装甲肋柱 + 顶环
    ctx.strokeStyle = level >= 4 ? '#fbbf24' : '#334155';
    ctx.lineWidth = 2.6;
    for (const ox of [-rx + 1, -6, 6, rx - 1]) {
      ctx.beginPath();
      ctx.moveTo(c.wx + ox, baseY - h + 2);
      ctx.lineTo(c.wx + ox, baseY + 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(c.wx, baseY - h, rx + 1, ry + 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();

    const sp = Math.max(0, Math.sin(tSec * 4.2 + b.x));
    if (sp > 0.35) {
      this._drawSparkleStar(ctx, c.wx - 4, baseY - colH - 2, 5 * sp, '#ffffff');
    }
    ctx.restore();
  }

  // 5. 量子能罐 (Elixir Storage - 2x2)
  _drawElixirStorage(ctx, b, level, pal, tSec, fillRatio) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1, y + 1);
    const ratio = clamp(fillRatio ?? 0.5, 0.08, 1);
    this._drawCyberPad(ctx, x, y, 2, 'rgba(192, 132, 252, 0.55)');

    this._drawIsoPrism(ctx, x + 0.34, y + 0.34, 1.32, 1.32, 0, 7, '#272640', '#1a1930', '#111021', '#a855f7', 1);

    const sphereR = 17.5 + level * 0.6;
    const sphereCy = c.wy - 22;

    ctx.save();
    // 能量光晕
    const aura = ctx.createRadialGradient(c.wx, sphereCy, 4, c.wx, sphereCy, sphereR + 10);
    aura.addColorStop(0, 'rgba(217, 70, 239, 0.45)');
    aura.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(c.wx, sphereCy, sphereR + 10, 0, Math.PI * 2);
    ctx.fill();

    // 磁约束紫晶球 + 动态起伏液位
    ctx.beginPath();
    ctx.arc(c.wx, sphereCy, sphereR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 20, 56, 0.65)';
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(c.wx, sphereCy, sphereR - 1.5, 0, Math.PI * 2);
    ctx.clip();

    const liqTopY = lerp(sphereCy + sphereR - 3, sphereCy - sphereR + 4, ratio);
    const slosh = Math.sin(tSec * 3.1 + b.x) * 2.4;
    const liqG = ctx.createRadialGradient(c.wx - 4, liqTopY + 8, 2, c.wx, sphereCy + 4, sphereR);
    liqG.addColorStop(0, '#f5d0fe');
    liqG.addColorStop(0.45, '#d946ef');
    liqG.addColorStop(1, '#6b21a8');
    ctx.fillStyle = liqG;
    ctx.beginPath();
    ctx.moveTo(c.wx - sphereR - 2, liqTopY + slosh);
    ctx.quadraticCurveTo(c.wx, liqTopY - slosh, c.wx + sphereR + 2, liqTopY + slosh);
    ctx.lineTo(c.wx + sphereR + 2, sphereCy + sphereR + 4);
    ctx.lineTo(c.wx - sphereR - 2, sphereCy + sphereR + 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(c.wx, sphereCy, sphereR, 0, Math.PI * 2);
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 双环旋转银青磁约束环
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(c.wx, sphereCy, sphereR + 5, 7, 0.35 + Math.sin(tSec * 1.4) * 0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(c.wx, sphereCy, sphereR + 4, 6.5, -0.45 + Math.cos(tSec * 1.6) * 0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 6. 赛博兵营 (Barracks - 2x2)
  _drawBarracks(ctx, b, level, pal, tSec) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1, y + 1);
    this._drawCyberPad(ctx, x, y, 2, '#22d3ee');

    // 后侧斜切装甲机库棚
    const h = 18 + level * 1.5;
    this._drawIsoPrism(ctx, x + 0.16, y + 0.16, 1.4, 0.85, 0, h, pal.armorTop, pal.armorLeft, pal.armorRight, '#38bdf8', 1.1);

    // 机库顶部洋红/青霓虹标识灯条
    const roofC = gridToWorld(x + 0.86, y + 0.58);
    ctx.save();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(roofC.wx - 11, roofC.wy - h - 2);
    ctx.lineTo(roofC.wx + 11, roofC.wy - h - 2);
    ctx.stroke();

    // 前半区高科技发光全息停机集结平台
    const padC = gridToWorld(x + 1.18, y + 1.38);
    const pulse = 0.45 + 0.35 * Math.sin(tSec * 3.8 + b.x);
    const padG = ctx.createRadialGradient(padC.wx, padC.wy, 2, padC.wx, padC.wy, 24);
    padG.addColorStop(0, `rgba(34, 211, 238, ${(0.35 + pulse * 0.2).toFixed(2)})`);
    padG.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = padG;
    ctx.beginPath();
    ctx.ellipse(padC.wx, padC.wy, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(padC.wx, padC.wy, 17, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 全息向上投影光线锥
    const beamG = ctx.createLinearGradient(padC.wx, padC.wy, padC.wx, padC.wy - 22);
    beamG.addColorStop(0, 'rgba(34, 211, 238, 0.25)');
    beamG.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = beamG;
    ctx.beginPath();
    ctx.moveTo(padC.wx - 12, padC.wy);
    ctx.lineTo(padC.wx - 17, padC.wy - 22);
    ctx.lineTo(padC.wx + 17, padC.wy - 22);
    ctx.lineTo(padC.wx + 12, padC.wy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 7. 义体实验室 (Lab - 2x2)
  _drawLab(ctx, b, level, pal, tSec) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1, y + 1);
    this._drawCyberPad(ctx, x, y, 2, '#38bdf8');

    const bodyH = 20 + level * 1.8;
    this._drawIsoPrism(ctx, x + 0.24, y + 0.24, 1.52, 1.52, 0, bodyH, '#24304b', '#172038', '#0d1426', '#22d3ee', 1.1);

    const roofY = c.wy - bodyH;
    const bob = Math.sin(tSec * 3.1 + b.x) * 3;
    const chipY = roofY - 15 + bob;

    ctx.save();
    // 两侧动态扫描机械臂
    const armWave = Math.sin(tSec * 2.5) * 3;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c.wx - 17, roofY + 2);
    ctx.lineTo(c.wx - 20, roofY - 13);
    ctx.lineTo(c.wx - 10, chipY + armWave * 0.4);
    ctx.moveTo(c.wx + 17, roofY + 2);
    ctx.lineTo(c.wx + 20, roofY - 13);
    ctx.lineTo(c.wx + 10, chipY - armWave * 0.4);
    ctx.stroke();

    // 机械臂青色激光焊点
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(c.wx - 10, chipY + armWave * 0.4);
    ctx.lineTo(c.wx, chipY);
    ctx.moveTo(c.wx + 10, chipY - armWave * 0.4);
    ctx.lineTo(c.wx, chipY);
    ctx.stroke();

    // 悬浮青色全息芯片蓝图
    const glow = ctx.createRadialGradient(c.wx, chipY, 1, c.wx, chipY, 17);
    glow.addColorStop(0, 'rgba(34, 211, 238, 0.85)');
    glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.wx, chipY, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(c.wx, chipY);
    ctx.rotate(tSec * 1.4);
    ctx.fillStyle = 'rgba(103, 232, 249, 0.45)';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.strokeRect(-6, -6, 12, 12);
    ctx.restore();
    ctx.restore();
  }

  // 8. 高精 3D 锯齿垛口石砌城墙（1~5级：木栅→灰白石砌垛口→铆钉黑铁→熔岩金纹→鎏金圣墙）
  _drawWall(ctx, b, level, pal, wallSet, tSec) {
    const gx = Math.round(b.x);
    const gy = Math.round(b.y);
    const hasUp = wallSet.has(`${gx},${gy - 1}`);
    const hasLeft = wallSet.has(`${gx - 1},${gy}`);
    const hasRight = wallSet.has(`${gx + 1},${gy}`);
    const hasDown = wallSet.has(`${gx},${gy + 1}`);
    const stoneTiers = [
      null,
      { top: '#e7decb', left: '#b8aa92', right: '#8d7f68', mortar: '#665a49', cap: '#f5efe2', h: 17 },
      { top: '#e2e8f0', left: '#a8b5c4', right: '#768699', mortar: '#475569', cap: '#f8fafc', h: 19 },
      { top: '#cbd5e1', left: '#64748b', right: '#475569', mortar: '#1e293b', cap: '#fde68a', h: 21 },
      { top: '#78716c', left: '#44403c', right: '#292524', mortar: '#f97316', cap: '#fb923c', h: 23 },
      { top: '#fef08a', left: '#d97706', right: '#92400e', mortar: '#78350f', cap: '#fffbeb', h: 25 },
    ];
    const st = stoneTiers[clamp(level || 1, 1, 5)] || stoneTiers[1];
    const c = gridToWorld(b.x + 0.5, b.y + 0.5);

    // 底部草坪落地软阴影
    ctx.fillStyle = 'rgba(20, 48, 14, 0.30)';
    ctx.beginPath();
    ctx.ellipse(c.wx + 1, c.wy + 4, 15, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawStoneSpan = (nx, ny) => {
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
      ctx.strokeStyle = st.cap;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(c.wx, c.wy - st.h + 4);
      ctx.lineTo(midX, midY - st.h + 4);
      ctx.stroke();
      ctx.restore();
    };

    if (hasLeft) drawStoneSpan(b.x - 1, b.y);
    if (hasUp) drawStoneSpan(b.x, b.y - 1);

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

    // 石砖中缝装饰横线（让墙体呈现砌石层次，绝非纸箱光面）
    ctx.strokeStyle = st.mortar;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    const pL = gridToWorld(b.x + 0.14, b.y + 0.86);
    const pB = gridToWorld(b.x + 0.86, b.y + 0.86);
    const pR = gridToWorld(b.x + 0.86, b.y + 0.14);
    ctx.beginPath();
    ctx.moveTo(pL.wx, pL.wy - st.h * 0.48);
    ctx.lineTo(pB.wx, pB.wy - st.h * 0.48);
    ctx.lineTo(pR.wx, pR.wy - st.h * 0.48);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 顶部经典立体锯齿城垛（3 枚凸起石垛，彻底取代黑洞椭圆！）
    const merlons = [
      [b.x + 0.16, b.y + 0.16],
      [b.x + 0.56, b.y + 0.16],
      [b.x + 0.16, b.y + 0.56],
      [b.x + 0.56, b.y + 0.56],
    ];
    for (const [mx, my] of merlons) {
      this._drawIsoPrism(ctx, mx, my, 0.28, 0.28, st.h, 4.2, st.cap, st.left, st.right, st.mortar, 0.85);
    }

    if (hasRight) drawStoneSpan(b.x + 1, b.y);
    if (hasDown) drawStoneSpan(b.x, b.y + 1);
  }

  // 9. 轨道电磁炮 (Cannon - 2x2)
  _drawCannon(ctx, b, level, pal, tSec, isBattle) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1, y + 1);
    this._drawCyberPad(ctx, x, y, 2, 'rgba(34, 211, 238, 0.55)');

    ctx.save();
    // 圆形重型磁轨炮塔底座
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = pal.neon;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(c.wx, c.wy + 1, 21, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const rawAngle =
      isBattle && typeof b.angle === 'number'
        ? b.angle
        : Math.PI * 0.25 + Math.sin(tSec * 0.8 + b.x) * 0.55;
    const scAng = gridAngleToScreen(rawAngle);
    const recoil = isBattle ? clamp(b.recoil || 0, 0, 1) * 7 : 0;

    ctx.save();
    ctx.translate(c.wx - Math.cos(scAng) * recoil, c.wy - 10 - Math.sin(scAng) * recoil);
    ctx.rotate(scAng);

    // 后膛装甲舱
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.lineWidth = 1.3;
    ctx.fillRect(-13, -8.5, 15, 17);
    ctx.strokeRect(-13, -8.5, 15, 17);

    // 双轨平行电磁炮管
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, -7.5, 24, 4.5);
    ctx.strokeRect(0, -7.5, 24, 4.5);
    ctx.fillRect(0, 3, 24, 4.5);
    ctx.strokeRect(0, 3, 24, 4.5);

    // 轨间发光青蓝磁轨能量核
    const charge = 0.65 + 0.35 * Math.sin(tSec * 10 + b.x);
    ctx.fillStyle = level >= 4 ? '#fbbf24' : '#22d3ee';
    ctx.globalAlpha = charge;
    ctx.fillRect(1, -2.2, 22, 4.4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(4, -0.9, 17, 1.8);
    ctx.globalAlpha = 1;

    // 高能电弧炮口闪光
    if (isBattle && (b.recoil || 0) > 0.58) {
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(27, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(27, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  // 10. 全息狙击塔 (Archer Tower - 2x2)
  _drawArcherTower(ctx, b, level, pal, tSec, isBattle) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1, y + 1);
    this._drawCyberPad(ctx, x, y, 2, 'rgba(56, 189, 248, 0.55)');

    const towerH = 42 + level * 2.5;
    // 修长棱镜高塔
    this._drawIsoPrism(ctx, x + 0.54, y + 0.54, 0.92, 0.92, 0, towerH, pal.armorTop, pal.armorLeft, pal.armorRight, '#38bdf8', 1.1);

    // 塔身发光垂直光纤条
    const front = gridToWorld(x + 1, y + 1.48);
    ctx.fillStyle = level >= 4 ? '#fbbf24' : '#22d3ee';
    ctx.fillRect(front.wx - 1.5, front.wy - towerH + 6, 3, towerH - 12);

    // 顶部悬浮光学狙击棱镜舱
    const topY = c.wy - towerH - 10;
    const rawAngle =
      isBattle && typeof b.angle === 'number'
        ? b.angle
        : Math.PI * 0.25 + Math.sin(tSec * 1.1 + b.y) * 0.8;
    const scAng = gridAngleToScreen(rawAngle);

    ctx.save();
    // 隐约红/青战术狙击激光瞄准束
    const beamLen = isBattle ? 84 : 46;
    const lGrad = ctx.createLinearGradient(
      c.wx,
      topY,
      c.wx + Math.cos(scAng) * beamLen,
      topY + Math.sin(scAng) * beamLen
    );
    lGrad.addColorStop(0, isBattle ? 'rgba(244, 63, 94, 0.65)' : 'rgba(34, 211, 238, 0.42)');
    lGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.strokeStyle = lGrad;
    ctx.lineWidth = isBattle ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.moveTo(c.wx, topY);
    ctx.lineTo(c.wx + Math.cos(scAng) * beamLen, topY + Math.sin(scAng) * beamLen);
    ctx.stroke();

    // 顶部全息棱镜眼
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(c.wx, topY, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isBattle ? '#f43f5e' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(c.wx + Math.cos(scAng) * 4, topY + Math.sin(scAng) * 2, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(c.wx + Math.cos(scAng) * 4, topY + Math.sin(scAng) * 2, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 11. 等离子迫击炮 (Mortar - 2x2)
  _drawMortar(ctx, b, level, pal, tSec, isBattle) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1, y + 1);
    this._drawCyberPad(ctx, x, y, 2, 'rgba(244, 63, 94, 0.55)');

    const recoil = isBattle ? clamp(b.recoil || 0, 0, 1) : 0;
    const rawAngle = isBattle && typeof b.angle === 'number' ? b.angle : Math.PI * 0.25;
    const scAng = gridAngleToScreen(rawAngle);
    const tiltDir = Math.cos(scAng) >= 0 ? 1 : -1;

    ctx.save();
    // 厚重暗金装甲八角底座
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = level >= 3 ? '#fbbf24' : '#f43f5e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(c.wx, c.wy, 23, 12.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 倾斜高能紫红等离子炮筒
    ctx.save();
    ctx.translate(c.wx, c.wy - 4 + recoil * 6);
    ctx.rotate(tiltDir * 0.26);

    const tubeH = 26 - recoil * 4;
    const tGrad = ctx.createLinearGradient(-13, 0, 13, 0);
    tGrad.addColorStop(0, '#334155');
    tGrad.addColorStop(0.5, '#1e1b2e');
    tGrad.addColorStop(1, '#090d16');
    ctx.fillStyle = tGrad;
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(-14.5, -tubeH);
    ctx.lineTo(14.5, -tubeH);
    ctx.lineTo(12, 0);
    ctx.ellipse(0, 0, 12, 6, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 炮身鎏金箍环
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-13, -tubeH * 0.46, 26, 4);

    // 紫红炽热等离子炮膛
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.ellipse(0, -tubeH, 14.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0abfc';
    ctx.beginPath();
    ctx.ellipse(0, -tubeH, 9.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (recoil > 0.52) {
      ctx.fillStyle = '#f5d0fe';
      ctx.beginPath();
      ctx.arc(0, -tubeH - 7, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  // 12. 电弧棱镜塔 (Wizard Tower - 2x2)
  _drawWizardTower(ctx, b, level, pal, tSec, isBattle) {
    const x = b.x;
    const y = b.y;
    const c = gridToWorld(x + 1, y + 1);
    this._drawCyberPad(ctx, x, y, 2, 'rgba(168, 85, 247, 0.6)');

    const spireH = 42 + level * 2.5;
    const castBoost = isBattle ? clamp(b.recoil || 0, 0, 1) : 0;

    ctx.save();
    // 高压赛博特斯拉塔柱 + 分层青紫感应线圈
    this._drawIsoPrism(ctx, x + 0.56, y + 0.56, 0.88, 0.88, 0, spireH, '#2e294e', '#1c1836', '#100d21', '#a855f7', 1.1);

    for (let i = 0; i < 3; i++) {
      const ry = c.wy - 12 - i * 11;
      const rad = 17 - i * 2.4;
      ctx.strokeStyle = i % 2 === 0 ? '#22d3ee' : '#c084fc';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(c.wx, ry, rad, rad * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 塔顶悬浮高压放电球 + 实时电弧细丝
    const orbY = c.wy - spireH - 13 + Math.sin(tSec * 4.2 + b.x) * 2.5;
    const orbR = 9 + castBoost * 4;
    const g = ctx.createRadialGradient(c.wx, orbY, 1, c.wx, orbY, orbR + 12);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#c084fc');
    g.addColorStop(0.7, 'rgba(34, 211, 238, 0.55)');
    g.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.wx, orbY, orbR + 12, 0, Math.PI * 2);
    ctx.fill();

    // 噼啪高压放电丝
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 3; k++) {
      const a = tSec * 5 + k * 2.1;
      ctx.beginPath();
      ctx.moveTo(c.wx, orbY);
      ctx.lineTo(c.wx + Math.cos(a) * 9, orbY + Math.sin(a) * 6);
      ctx.lineTo(c.wx + Math.cos(a + 0.4) * 15, orbY + Math.sin(a + 0.4) * 10);
      ctx.stroke();
    }
    ctx.restore();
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
  // 施工全息蓝图框、霓虹收集胶囊、等级徽标与工程无人机
  // =========================================================================
  _drawHoloBlueprint(ctx, b, size, tSec) {
    // 经典《部落冲突》木质施工脚手架 + 挥锤施工建筑工人动画！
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

    // 挥锤建筑工人小人
    const bx = pB.wx + 10;
    const by = pB.wy + 2;
    const swing = Math.sin(tSec * 12) * 0.85;
    ctx.fillStyle = '#3b82f6';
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

    const w = 82;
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

    // 经典部落冲突饱满圆泡
    ctx.fillStyle = 'rgba(255, 251, 235, 0.95)';
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isGold) {
      // 精致立体浮雕部落金币（双层金环 + 斜向高光 + 中心皇冠星标，彻底告别荷包蛋！）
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
    const inv = clamp(1 / this.camera.zoom, 0.74, 1.18);
    const label = b.type === 'townhall' ? `${level}级大本营` : `${level}级`;
    const pillW = b.type === 'townhall' ? 60 : 30;
    const pillH = 16;

    let bx;
    let by;
    if (hasBubble || b.type !== 'townhall') {
      const front = gridToWorld(b.x + size * 0.5, b.y + size);
      bx = front.wx;
      by = front.wy + 9;
    } else {
      const topC = gridToWorld(b.x + size * 0.5, b.y + size * 0.5);
      const h = getBuildingVisualHeight(b.type, level);
      bx = topC.wx;
      by = topC.wy - h - 14;
    }

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(inv, inv);

    ctx.fillStyle = 'rgba(34, 22, 12, 0.90)';
    ctx.strokeStyle = b.type === 'townhall' ? '#fbbf24' : '#fde68a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-pillW * 0.5, -pillH * 0.5, pillW, pillH, 5);
    ctx.fill();
    ctx.stroke();

    ctx.font = `800 10px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef9c3';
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
        const dx = dr.tx - dr.x;
        const dy = dr.ty - dr.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.2) {
          const step = Math.min(dist, 1.55 * dtSec);
          dr.x += (dx / dist) * step;
          dr.y += (dy / dist) * step;
          dr.facing = Math.atan2(dy, dx);
        } else {
          dr.waitSec -= dtSec;
          if (dr.waitSec <= 0) {
            dr.tx = clamp(3.5 + Math.random() * 11, 2, GRID_SIZE - 2);
            dr.ty = clamp(3.5 + Math.random() * 11, 2, GRID_SIZE - 2);
            dr.waitSec = 1.4 + Math.random() * 2.5;
          }
        }
      }
    }
  }

  _drawRepairDrone(ctx, dr, tSec) {
    // 仅在真正有施工任务时现身敲锤，空闲时在大本营休整，不在草坪散落简陋小人
    if (!dr.working) return;
    const { wx, wy } = gridToWorld(dr.x, dr.y);

    ctx.save();
    ctx.fillStyle = 'rgba(20, 46, 14, 0.35)';
    ctx.beginPath();
    ctx.ellipse(wx, wy + 2, 7.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 精致暖棕围裙 Q 版部落工匠（戴金盔挥木柄铁锤）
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

  _updateCampUnits(state, buildings, dtSec) {
    const barracksList = buildings.filter((b) => b.type === 'barracks');
    const army = state.army || {};
    const troopKeys = ['barbarian', 'archer', 'giant', 'goblin', 'wallbreaker'];

    // 提取已编队英雄弈子
    const squadUids = Array.isArray(state.heroSquad) ? state.heroSquad : [];
    const bench = Array.isArray(state.heroBench) ? state.heroBench : [];
    const squadHeroes = [];
    for (const uid of squadUids) {
      const h = bench.find((item) => item && item.uid === uid);
      if (h) squadHeroes.push(h);
    }

    const heroSig = squadHeroes.map((h) => `${h.uid}:${h.heroId}:${h.star}`).join(',');
    const barSig = barracksList.map((b) => `${b.x},${b.y}`).join(';');
    const key = `${barracksList.length}@${barSig}|${troopKeys.map((k) => army[k] || 0).join(',')}|${heroSig}`;

    if (key !== this._campArmyKey) {
      this._campArmyKey = key;
      this._campUnits = [];
      const anchorList = barracksList.length > 0 ? barracksList : buildings.filter((b) => b.type === 'townhall');
      if (anchorList.length > 0) {
        // 将已编队英雄整齐列阵在建筑前方最开阔的绿野演武坪（横竖屏均 100% 无建筑遮挡、彼此拉开大间距绝不重叠）
        const heroSlots = [
          [10.4, 13.7],
          [8.6, 15.1],
          [12.1, 12.6],
          [6.5, 15.1],
          [13.4, 11.7],
          [5.1, 14.2],
        ];
        squadHeroes.forEach((h, idx) => {
          const slot = heroSlots[idx % heroSlots.length];
          const bx = clamp(slot[0], 1.2, GRID_SIZE - 1.2);
          const by = clamp(slot[1], 1.2, GRID_SIZE - 1.2);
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
            facing: Math.PI * 0.25,
            walkPhase: idx * 1.3,
            waitSec: 999,
            attackAnim: 0,
            rageTimer: 0,
            healFlash: 0,
          });
        });

        // 部落小兵在兵营外侧左前方空地巡逻，与英雄演武坪明确分区绝不碰撞
        const pool = [];
        for (const tid of troopKeys) {
          const count = Math.min(army[tid] || 0, tid === 'giant' ? 1 : 2);
          for (let i = 0; i < count; i++) pool.push(tid);
        }
        const capped = pool.slice(0, 5);
        const troopSlots = [
          [5.2, 12.6],
          [4.3, 13.5],
          [5.8, 13.9],
          [3.6, 12.4],
          [6.4, 13.0],
        ];
        for (let i = 0; i < capped.length; i++) {
          const ts = troopSlots[i % troopSlots.length];
          const bx = clamp(ts[0], 0.8, GRID_SIZE - 0.8);
          const by = clamp(ts[1], 0.8, GRID_SIZE - 0.8);
          this._campUnits.push({
            isHero: false,
            troopId: capped[i],
            homeX: bx,
            homeY: by,
            x: bx,
            y: by,
            tx: bx,
            ty: by,
            facing: 0.4,
            walkPhase: i * 1.1,
            waitSec: 1.4 + (i % 3) * 0.8,
            attackAnim: 0,
            rageTimer: 0,
            healFlash: 0,
          });
        }
      }
    }

    for (const u of this._campUnits) {
      // 英雄稳重列阵待命（原地轻微呼吸不乱钻城墙或互相重叠）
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
          u.tx = clamp(u.homeX + Math.cos(ang) * r, 0.7, GRID_SIZE - 0.7);
          u.ty = clamp(u.homeY + Math.sin(ang) * r, 0.7, GRID_SIZE - 0.7);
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
        ctx.strokeStyle = 'rgba(4, 7, 17, 0.94)';
        ctx.strokeText(ef.text, 0, 0);
        ctx.fillStyle = ef.color;
        ctx.fillText(ef.text, 0, 0);
        ctx.restore();
      }
    }
  }

  // =========================================================================
  // 8 大金铲铲赛博英雄弈子 2.5D 战场模型 + 5 赛博战术小兵
  // =========================================================================
  // 立体战棋金属盾牌立牌棋子（高精 S14 原画 + 立体圆台底座 + 职业武器徽记 + 打击动效，告别平面大头贴！）
  _drawArenaHeroToken(ctx, h, sx, sy, scale, tSec, isBattle) {
    const heroId = h.heroId || h.troopId || 'poppy';
    const meta = getHeroMeta(heroId);
    const roleMeta = ROLES[meta.roleClass || 'assassin'] || ROLES.assassin;
    const costStyle = COST_COLORS[meta.cost] || COST_COLORS[1];
    const isEnemy = h.team === 'enemy';
    const teamColor = isEnemy ? '#e11d48' : '#0284c7';
    const teamHi = isEnemy ? '#fda4af' : '#7dd3fc';
    const bossScale = h.isCyberBossFinal ? 1.14 : 1.0;
    const s = scale * bossScale * 0.92;
    const atk = clamp(h.attackAnim || 0, 0, 1);
    const castFlash = clamp(h.skillCastFlash || 0, 0, 1);
    const manaRatio = clamp((h.mana || 0) / Math.max(1, h.maxMana || 100), 0, 1);
    const lungeY = atk > 0 ? Math.sin(atk * Math.PI) * (isEnemy ? 7 : -7) * s : 0;
    const tilt = atk > 0 ? Math.sin(atk * Math.PI) * (isEnemy ? -0.14 : 0.14) : Math.sin(tSec * 2.8 + (h.x || 0)) * 0.03;
    const bobY = Math.sin(tSec * 3.4 + (h.x || 0) * 1.7) * 1.3 * s;

    ctx.save();

    // 1. 施放大招瞬间：冲天金色光柱 + 脚底震波
    if (castFlash > 0.04) {
      const pW = 22 * s * (0.6 + castFlash * 0.6);
      const beamG = ctx.createLinearGradient(sx - pW, sy, sx + pW, sy);
      beamG.addColorStop(0, 'rgba(0,0,0,0)');
      beamG.addColorStop(0.3, meta.color || '#f59e0b');
      beamG.addColorStop(0.5, '#fffbeb');
      beamG.addColorStop(0.7, meta.color || '#f59e0b');
      beamG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = castFlash * 0.78;
      ctx.fillStyle = beamG;
      ctx.fillRect(sx - pW, sy - 140 * s, pW * 2, 145 * s);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, (22 + (1 - castFlash) * 24) * s, (10 + (1 - castFlash) * 10) * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 2. 3D 立体战棋石金圆台底座（底座阴影 + 侧壁厚度 + 阵营顶面）
    const pedRx = 19 * s;
    const pedRy = 8.4 * s;
    ctx.fillStyle = 'rgba(15, 36, 10, 0.42)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 5.5 * s, pedRx * 1.08, pedRy * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();

    // 圆台侧厚边
    ctx.fillStyle = isEnemy ? '#881337' : '#1e3a5f';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 3.8 * s, pedRx, pedRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // 圆台亮顶面
    ctx.fillStyle = isEnemy ? '#be123c' : '#0369a1';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1.2 * s, pedRx * 0.94, pedRy * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = teamHi;
    ctx.lineWidth = 1.6 * s;
    ctx.stroke();

    // 3. 立体直立英雄盾形雕花战棋牌（紧凑优雅，确保血条与上一排底座留足空气带）
    const standW = 27.5 * s;
    const standH = 29.5 * s;
    const cx = sx;
    const cy = sy - 14.5 * s + bobY + lungeY;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    // 满蓝爆发金光描边
    if (isBattle && manaRatio >= 0.85) {
      const mp = 0.55 + 0.45 * Math.sin(tSec * 12);
      ctx.strokeStyle = `rgba(253, 224, 71, ${mp.toFixed(2)})`;
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.roundRect(-standW * 0.5 - 2 * s, -standH * 0.5 - 2 * s, standW + 4 * s, standH + 4 * s, [12 * s, 12 * s, 8 * s, 8 * s]);
      ctx.stroke();
    }

    // 盾形立体牌背厚度阴影
    ctx.fillStyle = '#2a1c11';
    ctx.beginPath();
    ctx.roundRect(-standW * 0.5 - 1.2 * s, -standH * 0.5 + 1.5 * s, standW + 2.4 * s, standH + 1.8 * s, [11 * s, 11 * s, 7 * s, 7 * s]);
    ctx.fill();

    // 盾牌裁剪绘入 S14 原画立绘
    const img = this._heroPortraitImgs?.[heroId];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-standW * 0.5, -standH * 0.5, standW, standH, [10 * s, 10 * s, 6 * s, 6 * s]);
    ctx.closePath();
    ctx.fillStyle = '#23180f';
    ctx.fill();
    ctx.clip();
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -standW * 0.5, -standH * 0.5, standW, standH);
    } else {
      ctx.fillStyle = meta.color || teamColor;
      ctx.fillRect(-standW * 0.5, -standH * 0.5, standW, standH);
    }
    if (castFlash > 0.1 || atk > 0.55) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(castFlash * 0.35, atk > 0.55 ? 0.22 : 0).toFixed(2)})`;
      ctx.fillRect(-standW * 0.5, -standH * 0.5, standW, standH);
    }
    ctx.restore();

    // 烫金外框 + 阵营色内描边
    ctx.strokeStyle = costStyle.main;
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.roundRect(-standW * 0.5, -standH * 0.5, standW, standH, [10 * s, 10 * s, 6 * s, 6 * s]);
    ctx.stroke();
    ctx.strokeStyle = teamColor;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.roundRect(-standW * 0.5 - 1.4 * s, -standH * 0.5 - 1.4 * s, standW + 2.8 * s, standH + 2.8 * s, [11 * s, 11 * s, 7 * s, 7 * s]);
    ctx.stroke();

    // 攻击挥砍/射击弧光（让实时交战极具动感与打击反馈！）
    if (isBattle && atk > 0.12) {
      const arcCol = meta.roleClass === 'marksman' ? '#fda4af' : meta.roleClass === 'mage' ? '#d8b4fe' : '#fef08a';
      ctx.strokeStyle = arcCol;
      ctx.lineWidth = 3 * s;
      ctx.globalAlpha = Math.sin(atk * Math.PI);
      const dir = isEnemy ? Math.PI * 0.5 : -Math.PI * 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, standW * 0.72, dir - 0.85, dir + 0.85);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // 护盾光罩
    if (isBattle && (h.shield || 0) > 0) {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.88)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, standW * 0.66, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. 星级置于底座正前下方，职业定位徽章置于底座左侧（彻底释放头顶，永不与血条叠压！）
    this._drawHeroStarPip(ctx, cx, sy + 2.2 * s, h.star || 1, meta.cost || 1);
    const bx = cx - standW * 0.54;
    const by = sy - 2 * s;
    ctx.fillStyle = '#24180f';
    ctx.strokeStyle = roleMeta.color;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.arc(bx, by, 6.8 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = roleMeta.color;
    ctx.font = `900 ${Math.round(8.2 * s)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(roleMeta.short, bx, by + 0.5 * s);

    ctx.restore();
  }

  _drawHeroUnit(ctx, h, tSec, isBattle) {
    const { wx, wy } = gridToWorld(h.x, h.y);
    const bossScale = h.isCyberBossFinal ? 1.24 : 1.0;
    // 主城巡逻与攻城战场统一使用高清 S14 赛博英雄圆形原画战棋棋子（带职业角标，彻底告别火柴方块！）
    this._drawArenaHeroToken(ctx, h, wx, wy, 0.96 * bossScale, tSec, isBattle);
  }

  _drawHeroUnitAtScreen(ctx, h, sx, sy, scale, tSec, isBattle, isArena = false) {
    const heroId = h.heroId || h.troopId || 'poppy';
    const meta = getHeroMeta(heroId);
    const costStyle = COST_COLORS[meta.cost] || COST_COLORS[1];
    const isEnemy = h.team === 'enemy';
    const isClone = Boolean(h.isClone || h.isHologram);
    const scAng = typeof h.facing === 'number' ? gridAngleToScreen(h.facing) : 0;
    const flip = isArena ? (isEnemy ? -1 : 1) : Math.cos(scAng) < 0 ? -1 : 1;
    const bounce = h.state === 'attack' ? 0 : Math.abs(Math.sin(h.walkPhase || 0)) * 3.2;
    const atk = clamp(h.attackAnim || 0, 0, 1);
    const castFlash = clamp(h.skillCastFlash || 0, 0, 1);

    ctx.save();

    // 1. 英雄脚下阵营光环 + 品质六边形光阵（竞技场清晰区分我青敌红 + 上下朝向箭头）
    const haloRx = 16 * scale;
    const haloRy = 8.2 * scale;
    const hexPts = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6 + (h.isCyberBossFinal ? tSec * 1.4 : 0);
      hexPts.push({ x: sx + Math.cos(a) * haloRx, y: sy + 1 + Math.sin(a) * haloRy });
    }
    ctx.beginPath();
    ctx.moveTo(hexPts[0].x, hexPts[0].y);
    for (let i = 1; i < 6; i++) ctx.lineTo(hexPts[i].x, hexPts[i].y);
    ctx.closePath();
    ctx.fillStyle = isEnemy ? 'rgba(244, 63, 94, 0.30)' : isArena ? 'rgba(34, 211, 238, 0.24)' : costStyle.glow;
    ctx.fill();
    ctx.strokeStyle = isEnemy ? '#fb7185' : isArena ? '#22d3ee' : costStyle.main;
    ctx.lineWidth = isArena ? 2.3 : 1.9;
    ctx.stroke();

    if (isArena) {
      const dirY = isEnemy ? 1 : -1;
      const tipY = sy + 1 + dirY * (haloRy + 5 * scale);
      ctx.fillStyle = isEnemy ? '#fb7185' : '#67e8f9';
      ctx.beginPath();
      ctx.moveTo(sx, tipY);
      ctx.lineTo(sx - 4.5 * scale, tipY - dirY * 4.5 * scale);
      ctx.lineTo(sx + 4.5 * scale, tipY - dirY * 4.5 * scale);
      ctx.closePath();
      ctx.fill();
    }

    if (h.isCyberBossFinal) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.ellipse(sx, sy + 1, haloRx * 1.28, haloRy * 1.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 施放大招瞬间脚下炽亮脉冲波
    if (castFlash > 0.05) {
      ctx.strokeStyle = meta.color || '#22d3ee';
      ctx.globalAlpha = castFlash;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 1, haloRx * (1.2 + (1 - castFlash) * 1.2), haloRy * (1.2 + (1 - castFlash) * 1.2), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 狂暴超频紫光
    if (isBattle && (h.rageTimer || 0) > 0) {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 1, haloRx * 1.15, haloRy * 1.15, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. 全息分身半透明扫描线质感
    if (isClone) {
      ctx.globalAlpha = 0.68;
    }

    ctx.translate(sx, sy - bounce);
    ctx.scale(flip * scale, scale);

    // 3. 绘制 8 大高辨识度赛博英雄造型
    switch (heroId) {
      case 'poppy':
        this._drawHeroPoppy(ctx, atk, tSec);
        break;
      case 'jinx':
        this._drawHeroJinx(ctx, atk, tSec);
        break;
      case 'vayne':
        this._drawHeroVayne(ctx, atk, tSec);
        break;
      case 'leona':
        this._drawHeroLeona(ctx, atk, tSec);
        break;
      case 'zeri':
        this._drawHeroZeri(ctx, atk, tSec);
        break;
      case 'neeko':
        this._drawHeroNeeko(ctx, atk, tSec);
        break;
      case 'kobuko':
        this._drawHeroKobuko(ctx, atk, tSec);
        break;
      case 'garen':
        this._drawHeroGaren(ctx, atk, tSec);
        break;
      default:
        this._drawHeroGaren(ctx, atk, tSec);
        break;
    }

    // 全息分身青色扫描横纹
    if (isClone) {
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
      ctx.lineWidth = 1;
      for (let yy = -22; yy <= 0; yy += 4) {
        ctx.beginPath();
        ctx.moveTo(-10, yy + ((tSec * 14) % 4));
        ctx.lineTo(10, yy + ((tSec * 14) % 4));
        ctx.stroke();
      }
    }

    ctx.restore();

    // 护盾全息微光罩
    if (isBattle && (h.shield || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy - 13 * scale, 14 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 超频攻速状态（泽丽 / 盖伦全队增幅）酸绿青电弧微光
    if (isBattle && (h.overchargeTimer || 0) > 0) {
      const a = 0.45 + 0.45 * Math.sin(tSec * 18);
      ctx.save();
      ctx.globalAlpha = a;
      this._drawSparkleStar(ctx, sx - 9 * scale, sy - 20 * scale, 4.5 * scale, '#a3e635');
      this._drawSparkleStar(ctx, sx + 10 * scale, sy - 9 * scale, 4 * scale, '#22d3ee');
      ctx.restore();
    }

    // 眩晕旋转电环
    if (isBattle && (h.stunTimer || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(sx, sy - 27 * scale, 9 * scale, 3.8 * scale, Math.sin(tSec * 10) * 0.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 波比：洋红双马尾 + 赛博护目镜 + 发光像素大圆盾
  _drawHeroPoppy(ctx, atk, tSec) {
    // 暗银机甲战裙与胸甲
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(6, 0);
    ctx.lineTo(4.5, -12);
    ctx.lineTo(-4.5, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 洋红双马尾
    ctx.fillStyle = '#ec4899';
    ctx.beginPath();
    ctx.ellipse(-7, -15, 3.5, 6.5, 0.4, 0, Math.PI * 2);
    ctx.ellipse(6.5, -15, 3.2, 6, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 头部与发光青色护目镜
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -16, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(-3.5, -18.5, 7, 2.4);

    // 巨型像素霓虹圆盾（攻击时向前猛顶）
    const thrust = atk > 0 ? Math.sin(atk * Math.PI) * 5 : 0;
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(7.5 + thrust, -9, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(5.5 + thrust, -11, 4, 4);
  }

  // 金克丝：超长青紫渐变双辫 + 朋克护目镜 + 街头涂鸦大炮
  _drawHeroJinx(ctx, atk, tSec) {
    // 飘动青紫长双辫
    const sway = Math.sin(tSec * 7) * 2;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3, -16);
    ctx.quadraticCurveTo(-10, -10 + sway, -9, -1);
    ctx.stroke();
    ctx.strokeStyle = '#c084fc';
    ctx.beginPath();
    ctx.moveTo(-2, -16);
    ctx.quadraticCurveTo(-7, -8 - sway, -5, 0);
    ctx.stroke();

    // 暗紫赛博紧身装
    ctx.fillStyle = '#1e1b4b';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-4.2, -13, 8.4, 12.5, 2);
    ctx.fill();
    ctx.stroke();

    // 头部 + 洋红护目镜
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(0, -16.5, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(-4, -19.5, 8, 2.6);

    // 超大涂鸦鲨鱼重炮
    const recoil = atk > 0 ? Math.sin(atk * Math.PI) * 3.5 : 0;
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-1 - recoil, -13, 15, 6);
    ctx.strokeRect(-1 - recoil, -13, 15, 6);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(10 - recoil, -14, 4, 8);
  }

  // 薇恩：暗银幻灵战甲 + 锋锐墨镜 + 双圣银青蓝激光弩
  _drawHeroVayne(ctx, atk, tSec) {
    // 暗黑高领战术披风
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(5, 0);
    ctx.lineTo(4, -14);
    ctx.lineTo(-6, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 银白机甲胸徽
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-3, -12, 6, 5);

    // 头部 + 锐利红青窄电子墨镜
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.beginPath();
    ctx.arc(0, -17, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(-3.8, -18, 8.2, 2.2);

    // 发光圣银激光弩
    const aim = atk > 0 ? Math.sin(atk * Math.PI) * 3 : 0;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(3, -10);
    ctx.lineTo(13 + aim, -10);
    ctx.moveTo(9 + aim, -14.5);
    ctx.lineTo(9 + aim, -5.5);
    ctx.stroke();
  }

  // 蕾欧娜：白瓷鎏金机甲 + 日轮光冠 + 炽金盾刃
  _drawHeroLeona(ctx, atk, tSec) {
    // 背后发光日炎光环
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -14, 9.5, 0, Math.PI * 2);
    ctx.stroke();

    // 白金机甲躯干
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-5.5, -14, 11, 13.5, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-2, -13, 4, 10);

    // 鎏金头冠 + 炽金发光眼
    ctx.fillStyle = '#fed7aa';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.beginPath();
    ctx.arc(0, -17.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-5, -19);
    ctx.lineTo(0, -24);
    ctx.lineTo(5, -19);
    ctx.closePath();
    ctx.fill();

    // 前置棱镜巨盾与日炎光剑
    const swing = atk > 0 ? Math.sin(atk * Math.PI) * 5 : 0;
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(5 + swing, -16);
    ctx.lineTo(11 + swing, -12);
    ctx.lineTo(9 + swing, -2);
    ctx.lineTo(4 + swing, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 泽丽：荧光酸绿闪电刺发 + 源计划机甲 + 高压电弧步枪
  _drawHeroZeri(ctx, atk, tSec) {
    // 源计划深青夹克
    ctx.fillStyle = '#0f766e';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-4.5, -12.5, 9, 12, 2);
    ctx.fill();
    ctx.stroke();

    // 头部 + 醒目荧光酸绿刺发
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(0, -16, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.moveTo(-5.5, -16.5);
    ctx.lineTo(-4, -23.5);
    ctx.lineTo(-0.5, -20);
    ctx.lineTo(2.5, -24);
    ctx.lineTo(5.5, -17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 青绿脉冲电弧步枪
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 1.4;
    ctx.fillRect(1, -10.5, 13, 4);
    ctx.strokeRect(1, -10.5, 13, 4);
    if (atk > 0.1 || Math.sin(tSec * 16) > 0.4) {
      this._drawSparkleStar(ctx, 15, -8.5, 4.5, '#a3e635');
    }
  }

  // 妮蔻：荧光紫青彩尾 + 变色龙冠 + 悬浮荧光涂鸦球
  _drawHeroNeeko(ctx, atk, tSec) {
    // 发光荧光弯尾
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.quadraticCurveTo(-13, -6, -11, -15 + Math.sin(tSec * 6) * 2);
    ctx.stroke();

    // 彩焰涂鸦战裙
    ctx.fillStyle = '#7e22ce';
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(6, 0);
    ctx.lineTo(4, -12.5);
    ctx.lineTo(-4, -12.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 霓虹渐变发冠
    ctx.fillStyle = '#f5d0fe';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.beginPath();
    ctx.arc(0, -16, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(0, -18.5, 5.2, Math.PI, Math.PI * 2);
    ctx.fill();

    // 悬浮荧光涂鸦能量球
    const orbX = 9 + Math.cos(tSec * 5) * 1.5;
    const orbY = -12 + Math.sin(tSec * 5) * 2.5 - atk * 3;
    ctx.fillStyle = '#a3e635';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 可酷伯：巨型赛博老大机甲 + 像素大铁拳 + 霸气墨镜与全息王冠
  _drawHeroKobuko(ctx, atk, tSec) {
    // 庞大厚重街机 BOSS 机甲身躯
    ctx.fillStyle = '#1e1b2e';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-8.5, -17, 17, 16.5, 3);
    ctx.fill();
    ctx.stroke();

    // 胸口发光黄金街机核
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-3.5, -13, 7, 5);

    // 头部 + 霸气三角形洋红赛博墨镜 + 漂浮像素皇冠
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.beginPath();
    ctx.arc(0, -21, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(-5.5, -22);
    ctx.lineTo(0, -20);
    ctx.lineTo(5.5, -22);
    ctx.lineTo(3.5, -18.5);
    ctx.lineTo(-3.5, -18.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-4, -29 + Math.sin(tSec * 5) * 1.2, 8, 3);

    // 巨型霓虹像素重拳
    const smash = atk > 0 ? Math.sin(atk * Math.PI) * 7 : 0;
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-13.5, -12 - smash * 0.3, 6.2, 6.2);
    ctx.strokeRect(-13.5, -12 - smash * 0.3, 6.2, 6.2);
    ctx.fillRect(8 + smash * 0.4, -12 - smash * 0.6, 6.8, 6.8);
    ctx.strokeRect(8 + smash * 0.4, -12 - smash * 0.6, 6.8, 6.8);
  }

  // 盖伦：网络之神黑曜流金战甲 + 背后二进制圣环 + 炽金数据巨剑
  _drawHeroGaren(ctx, atk, tSec) {
    // 背后旋转青金二进制圣环
    ctx.save();
    ctx.translate(0, -15);
    ctx.rotate(tSec * 1.5);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 宽厚黑曜流金战甲 + 高耸鎏金肩甲
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-7, -15.5, 14, 15, 2.5);
    ctx.fill();
    ctx.stroke();

    // 鎏金肩甲
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-9.5, -16.5, 5, 4.5);
    ctx.fillRect(4.5, -16.5, 5, 4.5);

    // 头部 + 青金数据眼罩
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.beginPath();
    ctx.arc(0, -19.5, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(-3.8, -20.8, 7.6, 2.4);

    // 巨型发光金色数据大剑
    ctx.save();
    ctx.translate(6.5, -10);
    const swing = atk > 0 ? lerp(-1.45, 1.25, atk) : -0.55;
    ctx.rotate(swing);
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -2.5);
    ctx.lineTo(15, -3.5);
    ctx.lineTo(18.5, 0);
    ctx.lineTo(15, 3.5);
    ctx.lineTo(0, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 5 大经典《部落冲突》兵种：立体盾牌战棋微雕立牌 + 底座投影 + 挥击动效
  _drawTroop(ctx, tr, tSec, isBattle, isDefenseInvader = false) {
    const { wx, wy } = gridToWorld(tr.x, tr.y);
    const cfg = TROOPS[tr.troopId] || TROOPS.barbarian;
    const roleMeta = ROLES[cfg?.roleClass || 'assassin'] || ROLES.assassin;
    const isGiant = tr.troopId === 'giant';
    const baseScale = isGiant ? 1.24 : tr.troopId === 'goblin' ? 0.92 : 1.0;
    const scale = isDefenseInvader ? baseScale * 1.12 : baseScale;
    const bounce = tr.state === 'attack' ? 0 : Math.abs(Math.sin(tr.walkPhase || 0)) * 3.0;
    const atk = clamp(tr.attackAnim || 0, 0, 1);
    const scAng = gridAngleToScreen(tr.facing || 0);
    const lungeX = atk > 0 ? Math.cos(scAng) * Math.sin(atk * Math.PI) * 5.2 * scale : 0;
    const lungeY = atk > 0 ? Math.sin(scAng) * Math.sin(atk * Math.PI) * 3.0 * scale : 0;
    const tilt = atk > 0 ? Math.sin(atk * Math.PI) * (Math.cos(scAng) >= 0 ? 0.16 : -0.16) : 0;

    ctx.save();
    const ringCol = isDefenseInvader ? '#e11d48' : roleMeta.color;

    // 1. 立体小战棋底座 + 草地投影
    ctx.fillStyle = 'rgba(18, 44, 12, 0.36)';
    ctx.beginPath();
    ctx.ellipse(wx, wy + 3, 11.2 * scale, 5.4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isDefenseInvader ? '#9f1239' : '#4a3522';
    ctx.beginPath();
    ctx.ellipse(wx, wy + 1.5, 9.8 * scale, 4.6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (isBattle && (tr.rageTimer || 0) > 0) {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(wx, wy + 1.5, 13 * scale, 6.2 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. 直立盾形兵种高清立绘立牌
    const w = 19.5 * scale;
    const h = 22.5 * scale;
    const cx = wx + lungeX;
    const cy = wy - 11.5 * scale - bounce + lungeY;
    const img = this._troopPortraitImgs?.[tr.troopId];

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    ctx.fillStyle = '#2a1c11';
    ctx.beginPath();
    ctx.roundRect(-w * 0.5 - 1, -h * 0.5 + 1.4, w + 2, h + 1.2, [7 * scale, 7 * scale, 4 * scale, 4 * scale]);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-w * 0.5, -h * 0.5, w, h, [6.5 * scale, 6.5 * scale, 4 * scale, 4 * scale]);
    ctx.closePath();
    ctx.fillStyle = '#231911';
    ctx.fill();
    ctx.clip();
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
    } else {
      ctx.fillStyle = ringCol;
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    }
    ctx.restore();

    ctx.strokeStyle = isDefenseInvader ? '#fb7185' : '#fef3c7';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-w * 0.5, -h * 0.5, w, h, [6.5 * scale, 6.5 * scale, 4 * scale, 4 * scale]);
    ctx.stroke();
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    // 底座左下职业微型标（绝不与血条打架）
    const bx = cx - w * 0.5;
    const by = wy - 2 * scale;
    ctx.fillStyle = '#1c140d';
    ctx.strokeStyle = roleMeta.color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(bx, by, 4.6 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = roleMeta.color;
    ctx.font = `900 ${Math.max(6, Math.round(6.2 * scale))}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(roleMeta.short, bx, by + 0.4);

    // 攻击瞬间明亮挥砍/箭矢光弧
    if (atk > 0.14) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = Math.sin(atk * Math.PI);
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.72, scAng - 0.75, scAng + 0.75);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawTroopLegacyUnused(ctx, tr, tSec, isBattle, isDefenseInvader = false) {
    const { wx, wy } = gridToWorld(tr.x, tr.y);
    const scAng = gridAngleToScreen(tr.facing || 0);
    const flip = Math.cos(scAng) < 0 ? -1 : 1;
    const isGiant = tr.troopId === 'giant';
    const baseScale = isGiant ? 1.42 : tr.troopId === 'goblin' ? 0.96 : 1.08;
    const scale = isDefenseInvader ? baseScale * 1.28 : baseScale;
    const bounce = tr.state === 'attack' ? 0 : Math.abs(Math.sin(tr.walkPhase || 0)) * 2.8;
    const atk = clamp(tr.attackAnim || 0, 0, 1);

    ctx.save();
    if (isDefenseInvader) {
      const pulse = 0.55 + 0.35 * Math.sin(tSec * 7 + tr.x);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.24)';
      ctx.strokeStyle = `rgba(251, 113, 133, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(wx, wy + 1.5, 11 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (isBattle && (tr.rageTimer || 0) > 0) {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(wx, wy + 1, 9.5 * scale, 5 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(2, 6, 16, 0.52)';
    ctx.beginPath();
    ctx.ellipse(wx, wy + 1.5, 6.8 * scale, 3.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(wx, wy - bounce);
    ctx.scale(flip * scale, scale);

    if (tr.troopId === 'barbarian') {
      // 赛博突击兵：深灰战甲 + 橙金光镜 + 青色等离子光刃
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.fillRect(-4.2, -11.5, 8.4, 11);
      ctx.strokeRect(-4.2, -11.5, 8.4, 11);
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(0, -14.8, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-3.2, -16, 6.8, 2.2);
      // 光刃
      ctx.save();
      ctx.translate(4, -8);
      ctx.rotate(atk > 0 ? lerp(-1.2, 1.1, atk) : -0.4);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.restore();
    } else if (tr.troopId === 'archer') {
      // 霓虹狙手：深蓝风衣 + 洋红发光护目镜 + 激光能量弓
      ctx.fillStyle = '#172554';
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-4.8, 0);
      ctx.lineTo(4.6, 0);
      ctx.lineTo(3.2, -11);
      ctx.lineTo(-3.6, -11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(0, -14.5, 4.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(-3, -15.5, 6.2, 2);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(4, -9, 6, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
    } else if (tr.troopId === 'giant') {
      // 重装机甲：厚重黑曜装甲 + 发光青蓝胸核 + 液压重拳
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(-6.8, -14, 13.6, 13.5, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(0, -8.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(0, -17.5, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-3.6, -18.5, 7.2, 2.2);
      const smash = atk > 0 ? Math.sin(atk * Math.PI) * 5.5 : 0;
      ctx.fillStyle = '#64748b';
      ctx.fillRect(6 + smash * 0.4, -10 - smash * 0.5, 5, 5);
    } else if (tr.troopId === 'goblin') {
      // 数据窃贼：敏捷酸绿霓虹兜帽 + 发光金数据魔方背包
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-8.5, -11.5, 5, 6.5);
      ctx.fillStyle = '#14532d';
      ctx.strokeStyle = '#a3e635';
      ctx.lineWidth = 1;
      ctx.fillRect(-3.6, -9.8, 7.6, 9);
      ctx.strokeRect(-3.6, -9.8, 7.6, 9);
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.arc(1, -13, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-1, -14, 5, 1.8);
    } else {
      // 脉冲爆破手：黑银战服 + 怀抱高能闪烁 EMP 核心弹
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1;
      ctx.fillRect(-3.6, -10.5, 7.2, 9.5);
      ctx.strokeRect(-3.6, -10.5, 7.2, 9.5);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, -14, 3.8, 0, Math.PI * 2);
      ctx.fill();
      // 脉冲核心炸弹
      const bx = 5.5;
      const by = -13.5 + Math.sin(tSec * 16) * 0.8;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(bx, by, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    if (isBattle && (tr.healFlash || 0) > 0) {
      const a = clamp(tr.healFlash * 1.5, 0, 0.9);
      ctx.save();
      ctx.strokeStyle = `rgba(74, 222, 128, ${a.toFixed(2)})`;
      ctx.lineWidth = 2;
      const py = wy - 18 * scale - (1 - a) * 8;
      ctx.beginPath();
      ctx.moveTo(wx - 3.5, py);
      ctx.lineTo(wx + 3.5, py);
      ctx.moveTo(wx, py - 3.5);
      ctx.lineTo(wx, py + 3.5);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawHeroStarPip(ctx, x, y, star, cost) {
    const s = clamp(star || 1, 1, 3);
    const label = '★'.repeat(s);
    const col = s >= 3 ? '#fef08a' : s === 2 ? '#e2e8f0' : '#fdba74';
    const rim = (COST_COLORS[cost] || COST_COLORS[1]).main;
    const w = s === 3 ? 34 : s === 2 ? 26 : 18;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 12, 24, 0.9)';
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.2;
    drawChamferRect(ctx, x - w * 0.5, y - 6.5, w, 13, 3);
    ctx.fill();
    ctx.stroke();

    ctx.font = `800 9.5px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  }

  _drawHeroBars(ctx, x, y, h, scale = 1, showStar = true) {
    const meta = getHeroMeta(h.heroId || h.troopId);
    const w = 34 * scale;
    const hpH = 4.2 * scale;
    const manaH = 2.4 * scale;
    const hpRatio = clamp((h.hp || 0) / Math.max(1, h.maxHp || 1), 0, 1);
    const shieldRatio = clamp((h.shield || 0) / Math.max(1, h.maxHp || 1), 0, 1);
    const manaRatio = clamp((h.mana || 0) / Math.max(1, h.maxMana || 100), 0, 1);
    const isEnemy = h.team === 'enemy';

    if (showStar) {
      this._drawHeroStarPip(ctx, x, y - 9 * scale, h.star || 1, meta.cost || 1);
    }

    ctx.save();
    const x0 = x - w * 0.5;
    ctx.fillStyle = 'rgba(28, 18, 10, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x0 - 1.2, y - 1.2, w + 2.4, hpH + manaH + 3.2, 2.5);
    ctx.fill();

    ctx.fillStyle = 'rgba(42, 30, 20, 0.75)';
    ctx.fillRect(x0, y, w, hpH);

    ctx.fillStyle = isEnemy ? '#ef4444' : '#22c55e';
    ctx.fillRect(x0, y, w * hpRatio, hpH);

    if (shieldRatio > 0.01) {
      const shW = Math.min(w, w * Math.min(1, shieldRatio));
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x0, y - 2.2 * scale, shW, 2 * scale);
    }

    const manaY = y + hpH + 0.8;
    ctx.fillStyle = 'rgba(20, 34, 52, 0.88)';
    ctx.fillRect(x0, manaY, w, manaH);
    ctx.fillStyle = manaRatio >= 0.9 ? '#fde047' : '#38bdf8';
    ctx.fillRect(x0, manaY, w * manaRatio, manaH);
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

      // 六边形街头恶魔荧光签名区
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        const px = c.wx + Math.cos(a) * rx;
        const py = c.wy + Math.sin(a) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = col === '#a3e635' ? `rgba(163, 230, 53, ${pulse.toFixed(3)})` : `rgba(236, 72, 153, ${pulse.toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // 荧光交叉街头涂鸦徽记与喷漆斑点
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

    // 外圈可部署安全带青绿色呼吸虚线提示（与红区防火墙形成鲜明冷暖对比）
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

    // 部落碎石砖与断木梁废墟 + 暖橘余烬微烟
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
      ? 14
      : p._fromTroop
        ? 14
        : p.kind === 'wizard'
          ? 56
          : p.kind === 'arrow'
            ? 52
            : p.kind === 'mortar'
              ? 30
              : 18;
    const baseElev = lerp(startElev, 12, prog);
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
      // 等离子迫击炮高抛能量球 + 地面阴影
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
      // 轨道电磁炮青蓝高速弹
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
      // 全息激光狙击束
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
      // 紫青/酸绿电弧球
      const col = p.kind === 'zeriBolt' ? '#a3e635' : '#c084fc';
      const orbG = ctx.createRadialGradient(drawX, drawY, 1, drawX, drawY, 11);
      orbG.addColorStop(0, '#ffffff');
      orbG.addColorStop(0.4, col);
      orbG.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = orbG;
      ctx.beginPath();
      ctx.arc(drawX, drawY, 11, 0, Math.PI * 2);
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
      // 1. 蕾欧娜【日炎轨道炮】/ 幻灵战队【轨道空袭光束】/ 周期轨道轰炸
      case 'solarBeam':
      case 'orbitalBeam':
      case 'animaStrike': {
        const isAnima = ef.kind === 'animaStrike';
        const beamW = (isAnima ? 18 : 34) * invP * unitScale + 4;
        const mainCol = ef.color || (isAnima ? '#38bdf8' : '#fbbf24');
        const beamH = 380;

        // 天降炽烈光柱
        const bGrad = ctx.createLinearGradient(wx - beamW, wy, wx + beamW, wy);
        bGrad.addColorStop(0, 'rgba(0,0,0,0)');
        bGrad.addColorStop(0.28, mainCol);
        bGrad.addColorStop(0.5, '#ffffff');
        bGrad.addColorStop(0.72, mainCol);
        bGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bGrad;
        ctx.globalAlpha = invP;
        ctx.fillRect(wx - beamW, wy - beamH, beamW * 2, beamH);

        // 地面熔金/青紫冲击环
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

      // 2. 薇恩【圣银激光弩】三道穿透圣银激光束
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
        ctx.moveTo(src.wx, src.wy - 14);
        ctx.lineTo(dst.wx, dst.wy - 14);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6 * invP + 0.8;
        ctx.beginPath();
        ctx.moveTo(src.wx, src.wy - 14);
        ctx.lineTo(dst.wx, dst.wy - 14);
        ctx.stroke();
        this._drawSparkleStar(ctx, dst.wx, dst.wy - 14, 9 * invP + 2, '#e0f2fe');
        break;
      }

      // 3. 泽丽【超载连锁电弧】多目标锯齿高压闪电链
      case 'chainLightning':
      case 'lightningArc': {
        const pts = Array.isArray(ef.points) && ef.points.length >= 2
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
          ctx.moveTo(a.wx, a.wy - 13);
          for (let i = 1; i < segs; i++) {
            const f = i / segs;
            const jx = Math.sin(tSec * 58 + i * 3.1 + seed) * 10;
            const jy = Math.cos(tSec * 50 + i * 2.7 + seed) * 7;
            ctx.lineTo(lerp(a.wx, b.wx, f) + jx, lerp(a.wy - 13, b.wy - 13, f) + jy);
          }
          ctx.lineTo(b.wx, b.wy - 13);
          ctx.stroke();
        };
        for (let k = 0; k < pts.length - 1; k++) {
          drawBoltSeg(pts[k], pts[k + 1], ef.color || '#4ade80', 4.6 * invP + 1, k * 2.3);
          drawBoltSeg(pts[k], pts[k + 1], '#ffffff', 1.8 * invP + 0.6, k * 2.3);
          this._drawSparkleStar(ctx, pts[k + 1].wx, pts[k + 1].wy - 13, 8 * invP + 2, '#a3e635');
        }
        break;
      }

      // 4. 金克丝【霓虹爆弹】街头荧光涂鸦爆炸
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

      // 5. 妮蔻【全息涂鸦怒放】三段扩散花瓣涂鸦晕眩波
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

      // 6. 可酷伯【终极BOSS重拳】巨型像素冲击波
      case 'pixelSlam':
      case 'kobukoSlam': {
        const rad = (ef.radius || 2.5) * (isArena ? 42 : ISO_RANGE_RX) * (0.28 + p * 0.85);
        ctx.strokeStyle = `rgba(244, 63, 94, ${invP.toFixed(2)})`;
        ctx.lineWidth = 6 * invP + 1.5;
        ctx.beginPath();
        ctx.ellipse(wx, wy, rad, rad * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        // 街机像素方块向四周猛烈炸开！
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

      // 7. 盖伦【封禁数据浪潮】大扇区金色数据矩阵剑气风暴
      case 'dataWave':
      case 'garenWave': {
        const rad = (ef.radius || 3.0) * (isArena ? 44 : ISO_RANGE_RX) * (0.25 + p * 0.85);
        const dir = ef.angle ?? 0;
        const scAng = isArena ? dir : gridAngleToScreen(dir);

        ctx.globalAlpha = invP;
        // 炽金扇形剑气矩阵波
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 7 * invP + 2;
        ctx.beginPath();
        ctx.arc(wx, wy - 8, rad * 0.85, scAng - 0.85, scAng + 0.85);
        ctx.stroke();

        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3 * invP + 1;
        ctx.beginPath();
        ctx.arc(wx, wy - 8, rad * 0.62, scAng - 0.75, scAng + 0.75);
        ctx.stroke();

        // 飘散金色二进制矩阵符块
        ctx.fillStyle = '#fef08a';
        for (let i = -3; i <= 3; i++) {
          const a = scAng + i * 0.22;
          const gx = wx + Math.cos(a) * rad * 0.76;
          const gy = wy - 10 + Math.sin(a) * rad * 0.42;
          ctx.fillRect(gx - 3, gy - 5, 6, 3);
          ctx.fillRect(gx - 2, gy, 4, 3);
        }
        break;
      }

      // 8. 源计划脉冲 / 护盾爆发 / EMP 瘫痪波 / 英雄空降登场光柱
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
        this._drawSparkleStar(ctx, wx, wy - 12, 7 * invP + 2, ef.color || '#67e8f9');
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
    ctx.fillStyle = 'rgba(4, 7, 17, 0.9)';
    ctx.fillRect(c.wx - w * 0.5 - 1, y - 1, w + 2, barH + 2);
    ctx.fillStyle = ratio > 0.5 ? '#22d3ee' : ratio > 0.25 ? '#fbbf24' : '#f43f5e';
    ctx.fillRect(c.wx - w * 0.5, y, w * ratio, barH);
    ctx.restore();
  }

  _drawTroopHpBar(ctx, tr, isDefenseInvader = false) {
    const { wx, wy } = gridToWorld(tr.x, tr.y);
    const ratio = clamp(tr.hp / Math.max(1, tr.maxHp), 0, 1);
    const isGiant = tr.troopId === 'giant';
    const w = isDefenseInvader ? (isGiant ? 28 : 22) : isGiant ? 24 : 17;
    const barH = isDefenseInvader ? 4.2 : 3.5;
    const y = wy - (isGiant ? 38 : isDefenseInvader ? 30 : 25);

    ctx.save();
    ctx.fillStyle = 'rgba(4, 7, 17, 0.9)';
    ctx.fillRect(wx - w * 0.5 - 1, y - 1, w + 2, barH + 2);
    ctx.fillStyle = isDefenseInvader ? '#f43f5e' : ratio > 0.5 ? '#4ade80' : ratio > 0.25 ? '#fbbf24' : '#f43f5e';
    ctx.fillRect(wx - w * 0.5, y, w * ratio, barH);
    ctx.restore();
  }

  _drawBattleFloatingText(ctx, ft, isArena) {
    const pos = this._projectPos(ft.x, ft.y, isArena);
    const p = clamp((ft.age || 0) / Math.max(0.1, ft.maxAge || 0.9), 0, 1);
    const alpha = p < 0.65 ? 1 : clamp((1 - p) / 0.35, 0, 1);
    const inv = isArena ? 1.0 : clamp(1 / this.camera.zoom, 0.78, 1.32);
    const stackOff = ft.stackOffsetPx || 0;
    let drawY = pos.wy - 26 - p * 30 - stackOff;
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
    // 将偏暗的洋红/红紫技能飘字自动提亮为超高对比亮金/亮暖白，绿草地上一眼看清
    const rawCol = String(ft.color || '#fef08a').toLowerCase();
    const brightCol =
      rawCol === '#ff2e93' || rawCol === '#ec4899' || rawCol === '#f43f5e' || rawCol === '#c084fc' || rawCol === '#a855f7'
        ? '#fef08a'
        : ft.color || '#fef08a';
    ctx.fillStyle = brightCol;
    ctx.fillText(ft.text || '', 0, 0);
    ctx.restore();
  }
}
