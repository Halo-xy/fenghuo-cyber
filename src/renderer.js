/**
 * 《烽火部落 · 赛博之城》5.0 全高清 2.5D 立体渲染引擎
 * 严格遵循视觉铁律：
 * - 底图使用整张高清《部落冲突》阳光绿野菱形空地 + 四周密林 + 底部海岸原画
 * - 18×18 逻辑格与原画菱形草坪四顶点双线性严格对齐，零草坪河流、零代码棋盘地
 * - 全部 5 级大本营、11 种赛博建筑、8 位赛博英雄、3 种轻科技士兵、2 种守城怪/BOSS 均使用独立高清透明 3D 手办 PNG
 * - 统一左上暖阳光照 + 柔和地面投影，严禁圆形棋子底座
 */

import { GRID_SIZE, BUILDINGS, HEROES, TROOPS, MONSTERS } from './config.js';
import {
  MAP_ASSETS,
  TOWNHALL_TIER_URLS,
  BUILDING_URLS,
  HERO_URLS,
  TROOP_URLS,
  MONSTER_URLS,
  BUILDING_VISUAL_META,
} from './asset-manifest.js';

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

// 异步图片缓存池（按需立刻拉起全部 30 份高清 PNG）
function createAssetBank() {
  const bank = {
    map: null,
    townhalls: {},
    buildings: {},
    heroes: {},
    troops: {},
    monsters: {},
    loadedCount: 0,
    totalCount: 0,
  };

  const loadOne = (src, assign) => {
    bank.totalCount++;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      bank.loadedCount++;
      assign({ ok: true, img, w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
    };
    img.onerror = () => {
      assign({ ok: false, img: null, w: 1, h: 1 });
    };
    img.src = src;
  };

  loadOne(MAP_CFG.src, (res) => { bank.map = res; });
  for (const [lv, src] of Object.entries(TOWNHALL_TIER_URLS)) {
    loadOne(src, (res) => { bank.townhalls[Number(lv)] = res; });
  }
  for (const [key, src] of Object.entries(BUILDING_URLS)) {
    if (key === 'townhall') continue;
    loadOne(src, (res) => { bank.buildings[key] = res; });
  }
  for (const [key, src] of Object.entries(HERO_URLS)) {
    loadOne(src, (res) => { bank.heroes[key] = res; });
  }
  for (const [key, src] of Object.entries(TROOP_URLS)) {
    loadOne(src, (res) => { bank.troops[key] = res; });
  }
  for (const [key, src] of Object.entries(MONSTER_URLS)) {
    loadOne(src, (res) => { bank.monsters[key] = res; });
  }
  return bank;
}

// ==================== GameRenderer 主类 ====================

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.assets = createAssetBank();

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = canvas.clientWidth || window.innerWidth || 1280;
    this.viewH = canvas.clientHeight || window.innerHeight || 720;

    this.camera = {
      x: 0,
      y: -52,
      zoom: 1,
      minZoom: 0.72,
      maxZoom: 2.35,
      targetX: 0,
      targetY: -52,
      targetZoom: 1,
    };
    this._hasUserZoom = false;

    this._lastFrameMs = performance.now();
    this._elapsedSec = 0;

    // 交互命中缓存
    this._collectBubbles = []; // { buildingId, type, sx, sy, r }
    this._buildingScreenRects = new Map();

    // 主城即时粒子特效 & 飘字
    this._villageFx = [];
    this._villageFloatTexts = [];
    this._shakeTime = 0;
    this._shakeAmp = 0;

    // 柔和阳光漂浮微尘
    this._sunMotes = Array.from({ length: 16 }, (_, i) => ({
      x: ((i * 197) % 1400) - 700,
      y: ((i * 131) % 720) - 360,
      vx: 6.5 + (i % 4) * 2.8,
      vy: 3.8 + (i % 3) * 2.1,
      r: 1.6 + (i % 3) * 0.75,
      phase: i * 0.73,
    }));

    // 战斗建筑受击闪白与开火后坐力状态缓存
    this._buildingFxState = new Map(); // id -> { lastHp, flash, recoil, lastShot }

    this.resize();
  }

  // ==================== 1. 视口与镜头 API ====================

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = this.canvas.clientWidth || window.innerWidth || 1280;
    this.viewH = this.canvas.clientHeight || window.innerHeight || 720;
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);

    const safeH = MAP_CFG.worldHeight * 0.5 + MAP_CFG.safeBottomY; // 952px 完整包含沙滩海面且隔离底边
    const coverZoom = Math.max(this.viewW / 1680, this.viewH / safeH);
    this.camera.minZoom = Math.max(this.viewW / 1860, this.viewH / safeH);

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

  centerOnGrid(gx, gy, zoom = undefined, instant = false) {
    const { wx, wy } = gridToWorld(gx, gy);
    const safeH = MAP_CFG.worldHeight * 0.5 + MAP_CFG.safeBottomY;
    const defaultZoom = clamp(Math.max(this.viewW / 1640, this.viewH / safeH), this.camera.minZoom, this.camera.maxZoom);
    const targetZ = typeof zoom === 'number' ? clamp(zoom, this.camera.minZoom, this.camera.maxZoom) : defaultZoom;
    if (typeof zoom !== 'number') this._hasUserZoom = false;

    // 略微上移相机中心，让大草坪在底部操作栏上方更舒展居中
    const targetY = wy - 14;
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
    const wxDelta = dxScreen / this.camera.zoom;
    const wyDelta = dyScreen / this.camera.zoom;
    this.camera.x -= wxDelta;
    this.camera.y -= wyDelta;
    this.camera.targetX = this.camera.x;
    this.camera.targetY = this.camera.y;
    this._clampCamera(true);
  }

  zoomAt(factor, screenX = this.viewW * 0.5, screenY = this.viewH * 0.5) {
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

  spawnVillageEffect(kind, gx, gy, text = '') {
    const { wx, wy } = gridToWorld(gx, gy);
    if (kind === 'collectGold' || kind === 'collectElixir') {
      const col = kind === 'collectGold' ? '#fbbf24' : '#c084fc';
      this._villageFx.push({ kind: 'ring', wx, wy, t: 0, dur: 0.55, maxR: 62, color: col });
      this._villageFx.push({ kind: 'sparks', wx, wy: wy - 20, t: 0, dur: 0.6, color: col, count: 12 });
      if (text) {
        this._villageFloatTexts.push({ wx, wy: wy - 52, text, color: col, t: 0, dur: 1.05 });
      }
    } else if (kind === 'buildDone' || kind === 'upgrade') {
      this._villageFx.push({ kind: 'pillar', wx, wy, t: 0, dur: 0.95, color: '#22d3ee', gold: '#fbbf24' });
      this._villageFx.push({ kind: 'ring', wx, wy, t: 0, dur: 0.75, maxR: 135, color: '#fbbf24' });
      this._villageFx.push({ kind: 'sparks', wx, wy: wy - 16, t: 0, dur: 0.72, color: '#67e8f9', count: 18 });
      this._shakeTime = Math.max(this._shakeTime, 0.16);
      this._shakeAmp = Math.max(this._shakeAmp, 4);
      if (text) {
        this._villageFloatTexts.push({ wx, wy: wy - 64, text, color: '#fef08a', t: 0, dur: 1.05 });
      }
    }
  }

  // ==================== 3. 帧时钟与相机平滑 ====================

  _stepFrameClock() {
    const now = performance.now();
    const dt = clamp((now - this._lastFrameMs) / 1000, 0.001, 0.06);
    this._lastFrameMs = now;
    this._elapsedSec += dt;

    // 相机平滑追踪
    const lerp = 1 - Math.exp(-10 * dt);
    this.camera.x += (this.camera.targetX - this.camera.x) * lerp;
    this.camera.y += (this.camera.targetY - this.camera.y) * lerp;
    this.camera.zoom += (this.camera.targetZoom - this.camera.zoom) * lerp;
    this._clampCamera(false);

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

    return dt;
  }

  _beginWorldPass(ctx) {
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 与底图四周松林一致的深翠底色，避免极端屏幕比例露黑边
    ctx.fillStyle = '#1f5a2c';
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

  _drawBaseMap(ctx, isBattle = false) {
    const res = this.assets.map;
    if (res?.ok && res.img) {
      ctx.drawImage(
        res.img,
        -MAP_CFG.worldWidth * 0.5,
        -MAP_CFG.worldHeight * 0.5,
        MAP_CFG.worldWidth,
        MAP_CFG.worldHeight
      );
    } else {
      // 仅在网络极慢未加载完成前的一瞬间铺柔绿渐变，绝不画格子或河流
      const grad = ctx.createRadialGradient(0, 0, 60, 0, 0, 960);
      grad.addColorStop(0, '#78b845');
      grad.addColorStop(0.65, '#4b8f2d');
      grad.addColorStop(1, '#1f5a2c');
      ctx.fillStyle = grad;
      ctx.fillRect(-960, -540, 1920, 1080);
    }

    // 攻城战斗时略加一缕清凉日光通透滤镜区分“敌方城堡”氛围，依然保持晴天明亮
    if (isBattle) {
      ctx.save();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.045)';
      ctx.fillRect(-MAP_CFG.worldWidth * 0.5, -MAP_CFG.worldHeight * 0.5, MAP_CFG.worldWidth, MAP_CFG.worldHeight);
      ctx.restore();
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

  _drawGroundShadow(ctx, wx, wy, rx, ry, alpha = 0.36) {
    ctx.save();
    const cx = wx + rx * 0.13;
    const cy = wy + ry * 0.14;
    const grad = ctx.createRadialGradient(cx, cy, rx * 0.12, cx, cy, rx);
    grad.addColorStop(0, `rgba(12, 38, 15, ${alpha})`);
    grad.addColorStop(0.65, `rgba(12, 38, 15, ${alpha * 0.55})`);
    grad.addColorStop(1, 'rgba(12, 38, 15, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _getBuildingAssetAndMeta(type, level = 1) {
    const lv = clamp(Math.floor(Number(level) || 1), 1, 5);
    if (type === 'townhall') {
      return {
        res: this.assets.townhalls[lv] || this.assets.townhalls[1],
        meta: BUILDING_VISUAL_META[`townhall_${lv}`] || BUILDING_VISUAL_META.townhall_1,
      };
    }
    return {
      res: this.assets.buildings[type] || null,
      meta: BUILDING_VISUAL_META[type] || { drawW: 112, anchorY: 0.79 },
    };
  }

  // 绘制相邻赛博城墙之间的细能量光束连接
  _drawWallLinks(ctx, buildings) {
    const walls = buildings.filter((b) => b.type === 'wall' && !b.destroyed);
    if (walls.length < 2) return;
    const map = new Map();
    for (const w of walls) map.set(`${w.x},${w.y}`, w);

    ctx.save();
    ctx.lineCap = 'round';
    for (const w of walls) {
      const neighbors = [map.get(`${w.x + 1},${w.y}`), map.get(`${w.x},${w.y + 1}`)];
      const p1 = gridToWorld(w.x + 0.5, w.y + 0.5);
      for (const nb of neighbors) {
        if (!nb) continue;
        const p2 = gridToWorld(nb.x + 0.5, nb.y + 0.5);
        const minLv = Math.min(w.level || 1, nb.level || 1);
        const beamCol = minLv >= 5 ? '#fbbf24' : minLv >= 3 ? '#38bdf8' : '#22d3ee';
        ctx.strokeStyle = beamCol;
        ctx.globalAlpha = 0.45 + minLv * 0.08;
        ctx.lineWidth = 2.4 + minLv * 0.55;
        ctx.beginPath();
        ctx.moveTo(p1.wx, p1.wy - 10);
        ctx.lineTo(p2.wx, p2.wy - 10);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p1.wx, p1.wy - 10);
        ctx.lineTo(p2.wx, p2.wy - 10);
        ctx.stroke();
      }
    }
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
    // 非大本营随等级微幅增大体量（强化 1→5 级升级存在感）
    const lvScale = b.type === 'townhall' ? 1 : 1 + (lv - 1) * 0.036;
    const drawW = meta.drawW * pScale * lvScale;
    const aspect = res?.ok ? res.h / Math.max(1, res.w) : 1;
    const drawH = drawW * aspect;

    // 选中建筑高亮底菱形 + 防御塔射程圈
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

    // 柔和日光贴地阴影（主光左上 -> 阴影自然右下）
    this._drawGroundShadow(
      ctx,
      center.wx,
      center.wy + 3,
      drawW * (b.type === 'wall' ? 0.44 : 0.48),
      drawW * (b.type === 'wall' ? 0.22 : 0.21),
      b.type === 'wall' ? 0.30 : 0.38
    );

    // 高阶赛博能量光韵（3~5级大本营与 4~5 级重塔微弱科技气场）
    const accentCol = LEVEL_ACCENT_COLORS[lv];
    if (accentCol && (b.type === 'townhall' ? lv >= 3 : lv >= 4) && !opts.isGhost) {
      const pulse = 0.16 + Math.sin(this._elapsedSec * 2.6 + b.x) * 0.06;
      ctx.save();
      const gy = center.wy - drawH * 0.36;
      const glow = ctx.createRadialGradient(center.wx, gy, 6, center.wx, gy, drawW * 0.42);
      glow.addColorStop(0, accentCol);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = pulse;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(center.wx, gy, drawW * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 战斗开火后坐力与受击微抖
    let offsetX = 0;
    let offsetY = 0;
    let hitFlash = 0;
    if (opts.fxState) {
      if (opts.fxState.recoil > 0) {
        const rk = Math.sin(opts.fxState.recoil * Math.PI);
        offsetX -= rk * 5.5;
        offsetY -= rk * 3.5;
      }
      if (opts.fxState.flash > 0) {
        hitFlash = opts.fxState.flash;
        offsetX += Math.sin(this._elapsedSec * 90) * 2.2 * hitFlash;
      }
    }

    const drawX = center.wx - drawW * 0.5 + offsetX;
    const drawY = center.wy - drawH * meta.anchorY + offsetY;

    ctx.save();
    if (opts.isGhost) {
      ctx.globalAlpha = 0.78;
    } else if (opts.isBusy) {
      ctx.globalAlpha = 0.86;
    }
    if (res?.ok && res.img) {
      ctx.drawImage(res.img, drawX, drawY, drawW, drawH);
      if (hitFlash > 0.05) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = hitFlash * 0.36;
        ctx.drawImage(res.img, drawX, drawY, drawW, drawH);
      }
    }
    ctx.restore();

    // 缓存主城点击包围盒（屏幕坐标）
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

    // 主城 2 级以上非城墙显示精致小等级角标（仅选中或大本营常驻，平时清爽不杂乱）
    if (!opts.isGhost && !opts.isBattle && (opts.selected || b.type === 'townhall')) {
      const badgeText = b.type === 'townhall' ? `${lv}级·大本营` : `${lv}级`;
      this._drawSmallPill(ctx, center.wx, drawY - 6, badgeText, lv >= 5 ? '#d97706' : '#0284c7');
    }

    // 建造 / 升级中：工程光幕 + 环绕无人机 + 科技进度条
    if (opts.isBusy && opts.busyInfo) {
      this._drawConstructionOverlay(ctx, center.wx, center.wy, drawW, drawY, opts.busyInfo);
    }

    // 战斗中：建筑受伤血条 + EMP 瘫痪电弧
    if (opts.isBattle && b.hp < b.maxHp && b.hp > 0) {
      this._drawHpBar(ctx, center.wx, drawY - 8, Math.max(42, drawW * 0.44), b.hp / Math.max(1, b.maxHp), '#f43f5e');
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

  _drawRubble(ctx, wx, wy, sz, pScale, isTh = false) {
    const r = (sz * 22 + (isTh ? 14 : 0)) * pScale;
    ctx.save();
    const grad = ctx.createRadialGradient(wx, wy, 4, wx, wy, r);
    grad.addColorStop(0, 'rgba(30, 41, 59, 0.72)');
    grad.addColorStop(0.7, 'rgba(51, 65, 85, 0.44)');
    grad.addColorStop(1, 'rgba(30, 41, 59, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(wx, wy, r, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    // 几块细碎金属残片 + 一缕轻烟
    ctx.fillStyle = '#64748b';
    for (let i = 0; i < 5; i++) {
      const ang = i * 1.25 + 0.4;
      const rx = wx + Math.cos(ang) * r * 0.45;
      const ry = wy + Math.sin(ang) * r * 0.24;
      ctx.fillRect(rx - 4, ry - 2.5, 8, 5);
    }
    const smokeY = wy - 10 - ((this._elapsedSec * 18) % 24);
    const smokeA = 0.26 * (1 - ((this._elapsedSec * 18) % 24) / 24);
    ctx.fillStyle = `rgba(203, 213, 225, ${smokeA.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(wx + Math.sin(this._elapsedSec * 2) * 5, smokeY, 9 * pScale, 0, Math.PI * 2);
    ctx.fill();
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
    // 环绕焊接工程无人机
    const ang = this._elapsedSec * 2.4;
    const dx = wx + Math.cos(ang) * drawW * 0.44;
    const dy = wy - 28 + Math.sin(ang) * drawW * 0.16;
    ctx.save();
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(dx, dy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 焊接青金光束
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(dx, dy + 4);
    ctx.lineTo(wx + Math.cos(ang) * drawW * 0.18, wy - 12);
    ctx.stroke();

    // 顶部建造进度条
    const bw = 72;
    const bh = 10;
    const bx = wx - bw * 0.5;
    const by = drawY - 22;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 5);
    ctx.fill();
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.roundRect(bx + 1.5, by + 1.5, Math.max(4, (bw - 3) * busyInfo.pct), bh - 3, 4);
    ctx.fill();

    ctx.font = '700 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeText(busyInfo.label, wx, by - 5);
    ctx.fillText(busyInfo.label, wx, by - 5);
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
    ctx.font = '700 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(text).width;
    const w = tw + 16;
    const h = 21;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, 10.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  _drawHpBar(ctx, x, y, width, ratio, color = '#22c55e', manaRatio = null, shieldRatio = 0) {
    const r = clamp(ratio, 0, 1);
    const h = 6;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - width * 0.5 - 1, y - 1, width + 2, h + 2, 3);
    ctx.fill();

    ctx.fillStyle = color;
    if (r > 0) {
      ctx.beginPath();
      ctx.roundRect(x - width * 0.5, y, Math.max(2, width * r), h, 2.5);
      ctx.fill();
    }
    if (shieldRatio > 0.01) {
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x - width * 0.5, y, width * clamp(shieldRatio, 0, 1), 2.2);
    }
    if (typeof manaRatio === 'number') {
      const mr = clamp(manaRatio, 0, 1);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(x - width * 0.5, y + h + 1.5, width, 3);
      ctx.fillStyle = mr >= 0.92 ? '#fde047' : '#38bdf8';
      ctx.fillRect(x - width * 0.5, y + h + 1.5, width * mr, 3);
    }
    ctx.restore();
  }

  // 绘制单个高清 3D 立体角色（英雄 / 轻科技士兵 / 守城怪 / BOSS）
  _drawUnitSprite(ctx, u, isVillagePatrol = false) {
    let res = null;
    let baseH = 74;
    let anchorY = 0.91;
    let roleColor = '#38bdf8';

    if (u.isHero) {
      res = this.assets.heroes[u.heroId];
      baseH = u.isCyberBossFinal ? 124 : 104 + ((u.star || 1) - 1) * 6;
      anchorY = 0.92;
      const rc = HEROES[u.heroId]?.roleClass || 'assassin';
      roleColor = ROLE_TAG_COLORS[rc] || '#38bdf8';
    } else if (u.isMonster) {
      res = this.assets.monsters[u.monsterId || u.troopId] || this.assets.monsters.guardian;
      baseH = u.isBoss ? 156 : 96;
      anchorY = 0.91;
      roleColor = u.isBoss ? '#dc2626' : '#f97316';
    } else {
      res = this.assets.troops[u.troopId] || this.assets.troops.barbarian;
      baseH = u.troopId === 'wallbreaker' ? 74 : 80;
      anchorY = 0.91;
      roleColor = u.team === 'enemy' ? '#ef4444' : '#0284c7';
    }

    const pos = gridToWorld(u.x, u.y);
    const pScale = getPerspectiveScale(u.x, u.y);
    const drawH = baseH * pScale;
    const aspectW = res?.ok ? res.w / Math.max(1, res.h) : 0.75;
    const drawW = drawH * aspectW;

    // 真实日光柔和贴地阴影（双层接触影+斜向柔影，彻底消除飘浮感且严禁棋子圆盘）
    const shadowRx = drawW * (u.isBoss ? 0.42 : u.isHero ? 0.38 : 0.36);
    const shadowRy = shadowRx * 0.45;
    this._drawGroundShadow(ctx, pos.wx, pos.wy + 3, shadowRx, shadowRy, u.isBoss ? 0.56 : 0.48);
    this._drawGroundShadow(ctx, pos.wx, pos.wy + 1, shadowRx * 0.62, shadowRy * 0.58, u.isBoss ? 0.42 : 0.34);

    // 仅在释放终极技能瞬间浮现光环，平时完全干净
    if ((u.skillCastFlash || 0) > 0.05) {
      const k = clamp(u.skillCastFlash, 0, 1);
      ctx.save();
      ctx.strokeStyle = u.isBoss ? '#f43f5e' : roleColor;
      ctx.globalAlpha = 0.78 * k;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy + 2, shadowRx * (1.2 + (1 - k) * 0.55), shadowRy * (1.2 + (1 - k) * 0.55), 0, 0, Math.PI * 2);
      ctx.stroke();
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

    // 动作动画：奔跑弹性步态 + 攻击前冲/后坐 + 待机轻呼吸
    const isMoving = u.state === 'move' || isVillagePatrol;
    const phase = (u.walkPhase || 0) + this._elapsedSec * (isMoving ? 9.5 : 3.0);
    const bobY = isMoving ? -Math.abs(Math.sin(phase)) * (u.isHero ? 5.5 : 4.2) : 0;
    const breathe = isMoving ? 1 : 1 + Math.sin(phase) * 0.016;
    const tilt = isMoving ? Math.sin(phase) * 0.055 : 0;

    // 根据面向屏幕 X 方向决定立绘朝向（默认素材面朝右前 3/4）
    const vxScreen = Math.cos(u.facing || 0) - Math.sin(u.facing || 0);
    const flipX = vxScreen < -0.15 ? -1 : 1;

    let atkOffX = 0;
    let atkOffY = 0;
    let atkRot = 0;
    const atk = clamp(u.attackAnim || 0, 0, 1);
    if (atk > 0.02) {
      const k = Math.sin(atk * Math.PI);
      const isRanged = (u._range || 0.8) >= 2.0;
      if (isRanged) {
        atkOffX = -flipX * k * 7;
        atkRot = -flipX * k * 0.06;
      } else {
        atkOffX = flipX * k * 15;
        atkOffY = -k * 6;
        atkRot = flipX * k * 0.11;
      }
    }

    ctx.save();
    ctx.translate(pos.wx + atkOffX, pos.wy + bobY + atkOffY);
    ctx.rotate(tilt + atkRot);
    ctx.scale(flipX / Math.sqrt(breathe), breathe);

    if (u.isClone) ctx.globalAlpha = 0.72;
    if (res?.ok && res.img) {
      ctx.drawImage(res.img, -drawW * 0.5, -drawH * anchorY, drawW, drawH);
      if ((u.skillCastFlash || 0) > 0.15 || (u.healFlash || 0) > 0.15) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.28;
        ctx.drawImage(res.img, -drawW * 0.5, -drawH * anchorY, drawW, drawH);
      }
    }
    ctx.restore();

    // 眩晕标志
    if ((u.stunTimer || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy - drawH * anchorY - 4, 14, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 头顶血条 / 名字标（交战区清爽防叠压：普通英雄只挂星级+血蓝条，仅 BOSS 挂醒目短标）
    if (!isVillagePatrol) {
      const topY = pos.wy - drawH * anchorY - 9;
      if (u.isHero) {
        const hpCol = u.team === 'enemy' ? '#f43f5e' : '#22c55e';
        const manaRatio = u.maxMana > 0 ? (u.mana || 0) / u.maxMana : null;
        const shieldRatio = u.maxHp > 0 ? (u.shield || 0) / u.maxHp : 0;
        this._drawHpBar(ctx, pos.wx, topY, 44, u.hp / Math.max(1, u.maxHp), hpCol, manaRatio, shieldRatio);
        const stars = '★'.repeat(clamp(u.star || 1, 1, 3));
        ctx.save();
        ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeText(stars, pos.wx, topY - 4);
        ctx.fillStyle = '#fde047';
        ctx.fillText(stars, pos.wx, topY - 4);
        ctx.restore();
      } else if (u.isBoss) {
        this._drawHpBar(ctx, pos.wx, topY - 4, 66, u.hp / Math.max(1, u.maxHp), '#dc2626');
        const shortBoss = (u.name || '熔核首领').split('·')[0];
        this._drawSmallPill(ctx, pos.wx, topY - 19, `BOSS · ${shortBoss}`, '#dc2626');
      } else if (u.isMonster) {
        this._drawHpBar(ctx, pos.wx, topY, 38, u.hp / Math.max(1, u.maxHp), '#f97316');
      } else if (u.hp < u.maxHp) {
        this._drawHpBar(ctx, pos.wx, topY + 2, 28, u.hp / Math.max(1, u.maxHp), u.team === 'enemy' ? '#f43f5e' : '#22c55e');
      }
    } else if (u.isHero && u.name) {
      const topY = pos.wy - drawH * anchorY - 10;
      this._drawSmallPill(ctx, pos.wx, topY, u.name, roleColor);
    }
  }

  // ==================== 4. 主城渲染 renderVillage ====================

  renderVillage(state, viewCtx = {}) {
    this._stepFrameClock();
    const ctx = this.ctx;
    const nowMs = viewCtx.nowMs || Date.now();
    this._collectBubbles = [];
    this._buildingScreenRects.clear();

    this._beginWorldPass(ctx);
    this._drawBaseMap(ctx, false);

    // 仅在建造/移动预览模式才显露柔和的 45° 菱形草坪可建格
    const showGrid = Boolean(viewCtx.isPlacing || viewCtx.isMoving);
    if (showGrid) {
      this._drawDiamondGrid(ctx, 0.34);
    }

    const buildings = state?.buildings || [];
    const activeBuildings = buildings.filter((b) => !(viewCtx.isMoving && b.id === viewCtx.movingBuildingId));

    // 相邻赛博城墙激光连接
    this._drawWallLinks(ctx, activeBuildings);

    // 汇总按纵深排序的绘制队列（建筑 + 主城站岗巡逻英雄）
    const drawItems = [];

    for (const b of activeBuildings) {
      const sz = BUILDINGS[b.type]?.size || 2;
      const busy = (b.status === 'building' || b.status === 'upgrading') && (b.finishAt || 0) > nowMs;
      let busyInfo = null;
      if (busy) {
        const totalMs = Math.max(1000, (b.buildDurationSec || 1) * 1000);
        const remSec = Math.max(1, Math.ceil((b.finishAt - nowMs) / 1000));
        const pct = clamp(1 - (b.finishAt - nowMs) / totalMs, 0.05, 1);
        busyInfo = { pct, label: remSec >= 60 ? `${Math.ceil(remSec / 60)}分` : `${remSec}秒` };
      }
      drawItems.push({
        depth: b.x + b.y + sz * 0.9,
        draw: () =>
          this._drawBuildingSprite(ctx, b, {
            selected: viewCtx.selectedId === b.id && !showGrid,
            isBusy: busy,
            busyInfo,
            recordHitbox: true,
          }),
      });
    }

    // 主城巡逻英雄（自动选择绝对不被任何建筑/城墙占用的前方阳光草坪空位，零穿模零压建筑）
    const squadIds = Array.isArray(state?.heroSquad) ? state.heroSquad : [];
    const bench = Array.isArray(state?.heroBench) ? state.heroBench : [];
    const isSpotClearOfBuildings = (gx, gy) => {
      for (const b of activeBuildings) {
        const sz = BUILDINGS[b.type]?.size || 2;
        if (gx >= b.x - 0.7 && gx <= b.x + sz + 0.7 && gy >= b.y - 0.7 && gy <= b.y + sz + 0.7) {
          return false;
        }
      }
      return gx >= 1.2 && gx <= GRID_SIZE - 1.2 && gy >= 1.2 && gy <= GRID_SIZE - 1.2;
    };
    const patrolAnchors = [
      { x: 6.2, y: 15.2 },
      { x: 10.6, y: 15.4 },
      { x: 14.4, y: 13.8 },
      { x: 8.6, y: 15.8 },
      { x: 12.6, y: 15.0 },
    ];
    let anchorCursor = 0;

    squadIds.slice(0, 3).forEach((uid, idx) => {
      const hero = bench.find((h) => h.uid === uid);
      if (!hero || !HEROES[hero.heroId]) return;
      let basePt = null;
      while (anchorCursor < patrolAnchors.length) {
        const cand = patrolAnchors[anchorCursor++];
        if (isSpotClearOfBuildings(cand.x, cand.y)) {
          basePt = cand;
          break;
        }
      }
      if (!basePt) basePt = { x: 4.5 + idx * 4.2, y: 16.1 };
      const phase = this._elapsedSec * 0.65 + idx * 2.1;
      const offsetX = Math.sin(phase) * 0.75;
      const offsetY = Math.cos(phase * 0.7) * 0.35;
      const px = isSpotClearOfBuildings(basePt.x + offsetX, basePt.y + offsetY) ? basePt.x + offsetX : basePt.x;
      const py = isSpotClearOfBuildings(basePt.x + offsetX, basePt.y + offsetY) ? basePt.y + offsetY : basePt.y;
      const facing = Math.cos(phase) >= 0 ? 0.35 : Math.PI - 0.35;
      drawItems.push({
        depth: px + py + 0.35,
        draw: () =>
          this._drawUnitSprite(
            ctx,
            {
              isHero: true,
              heroId: hero.heroId,
              star: hero.star || 1,
              name: HEROES[hero.heroId].name,
              x: px,
              y: py,
              facing,
              state: 'move',
              walkPhase: idx * 1.7,
            },
            true
          ),
      });
    });

    // 建造 / 移动幽灵预览
    if (showGrid && viewCtx.ghostPos) {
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

    // 可收取资源气泡（浮在建筑之上，方便直接点击收菜）
    if (!showGrid) {
      for (const b of activeBuildings) {
        if ((b.type === 'goldmine' || b.type === 'collector') && Math.floor(b.stored || 0) >= 10) {
          this._drawCollectBubble(ctx, b, nowMs);
        }
      }
    }

    // 主城完工/收菜特效 + 飘字 + 晴空微尘
    this._drawVillageEffects(ctx);
    this._drawSunMotes(ctx);

    ctx.restore();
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

    // 更新建筑受击闪白与开火后坐力状态
    for (const b of snapshot.buildings || []) {
      let fx = this._buildingFxState.get(b.id);
      if (!fx) {
        fx = { lastHp: b.hp, flash: 0, recoil: 0, lastCooldown: b.fireCooldown || 0 };
        this._buildingFxState.set(b.id, fx);
      }
      if (b.hp < fx.lastHp) fx.flash = 1;
      if ((b.fireCooldown || 0) > fx.lastCooldown + 0.15) fx.recoil = 1;
      fx.lastHp = b.hp;
      fx.lastCooldown = b.fireCooldown || 0;
      fx.flash = Math.max(0, fx.flash - dt * 5.2);
      fx.recoil = Math.max(0, fx.recoil - dt * 4.5);
    }

    this._beginWorldPass(ctx);
    this._drawBaseMap(ctx, true);

    // 攻城禁放区淡红提示（只在玩家手里选了兵/英雄准备投放时显示，干净清晰）
    if (viewCtx.showForbidden && typeof snapshot.isForbiddenTile === 'function') {
      this._drawForbiddenZone(ctx, snapshot);
    }

    // 街头恶魔等羁绊增益地格
    if (Array.isArray(snapshot.paintedHexes) && snapshot.paintedHexes.length > 0) {
      for (const hx of snapshot.paintedHexes) {
        const gx = hx.gx ?? hx.x ?? 8;
        const gy = hx.gy ?? hx.y ?? 8;
        this._drawTileDiamond(ctx, gx - 0.5, gy - 0.5, 1, 'rgba(34, 211, 238, 0.22)', '#22d3ee', 1.8);
      }
    }

    // 场上持续法术圈（狂暴 / 治疗）
    for (const sp of snapshot.spells || []) {
      const isHeal = sp.spellId === 'heal' || sp.kind === 'heal';
      const fill = isHeal ? 'rgba(34, 197, 94, 0.22)' : 'rgba(217, 70, 239, 0.22)';
      const stroke = isHeal ? '#4ade80' : '#e879f9';
      this._drawRangeEllipse(ctx, sp.x, sp.y, sp.radius || 3, fill, stroke);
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
    const drawItems = [];
    for (const b of snapshot.buildings || []) {
      const sz = b.size || BUILDINGS[b.type]?.size || 2;
      drawItems.push({
        depth: b.x + b.y + sz * 0.9,
        draw: () =>
          this._drawBuildingSprite(ctx, b, {
            isBattle: true,
            fxState: this._buildingFxState.get(b.id),
          }),
      });
    }

    for (const u of snapshot.troops || []) {
      if (u.state === 'dead' || u.hp <= 0) continue;
      drawItems.push({
        depth: u.x + u.y + 0.4,
        draw: () => this._drawUnitSprite(ctx, u, false),
      });
    }

    drawItems.sort((a, b) => a.depth - b.depth);
    for (const item of drawItems) item.draw();

    // 战斗弹道、英雄大招光效、伤害飘字与日光微尘
    this._drawBattleProjectiles(ctx, snapshot.projectiles || []);
    this._drawBattleEffects(ctx, snapshot.effects || []);
    this._drawBattleFloatingTexts(ctx, snapshot.floatingTexts || []);
    this._drawSunMotes(ctx);

    ctx.restore();
  }

  _drawForbiddenZone(ctx, snapshot) {
    ctx.save();
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        if (snapshot.isForbiddenTile(gx + 0.5, gy + 0.5)) {
          this._drawTileDiamond(ctx, gx, gy, 1, 'rgba(244, 63, 94, 0.16)', 'rgba(225, 29, 72, 0.36)', 1.1);
        }
      }
    }
    ctx.restore();
  }

  _drawBattleProjectiles(ctx, projectiles) {
    for (const p of projectiles) {
      const t = clamp(p.progress || 0, 0, 1);
      const from = gridToWorld(p.startX, p.startY);
      const to = gridToWorld(p.targetX, p.targetY);
      const arcPx = (p.arcHeight || 0.4) * 32;
      const x = from.wx + (to.wx - from.wx) * t;
      const y = from.wy + (to.wy - from.wy) * t - Math.sin(t * Math.PI) * arcPx - 16;

      const tailT = Math.max(0, t - 0.18);
      const tx = from.wx + (to.wx - from.wx) * tailT;
      const ty = from.wy + (to.wy - from.wy) * tailT - Math.sin(tailT * Math.PI) * arcPx - 16;

      let color = '#38bdf8';
      let r = 5.5;
      let width = 5.5;
      if (p.kind === 'graffitiRocket') { color = '#ec4899'; r = 8.5; width = 9.5; }
      else if (p.kind === 'mortar') { color = '#f97316'; r = 8; width = 8; }
      else if (p.kind === 'wizard') { color = '#a855f7'; r = 6.5; width = 7; }
      else if (p.kind === 'neonShield') { color = '#22d3ee'; r = 7.5; width = 7.5; }
      else if (p.kind === 'arrow') { color = '#67e8f9'; r = 3.8; width = 3.6; }
      else if (p.kind === 'cannon') { color = '#0ea5e9'; r = 6.5; width = 6.5; }
      else if (p.color) { color = p.color; }

      ctx.save();
      const grad = ctx.createLinearGradient(tx, ty, x, y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, color);
      ctx.strokeStyle = grad;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawBattleEffects(ctx, effects) {
    for (const ef of effects) {
      const p = clamp((ef.age || 0) / Math.max(0.05, ef.maxAge || 0.5), 0, 1);
      const alpha = 1 - p;
      const pos = gridToWorld(ef.x, ef.y);
      const col = ef.color || '#22d3ee';
      const baseR = (ef.radius || 1) * 44;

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
        const w = Math.max(26, baseR * 0.72) * (1 - p * 0.35);
        const h = 320;
        const grad = ctx.createLinearGradient(pos.wx, pos.wy, pos.wx, pos.wy - h);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.25, col);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
        ctx.fillStyle = grad;
        ctx.fillRect(pos.wx - w * 0.5, pos.wy - h, w, h);

        // 落地冲击波
        ctx.strokeStyle = col;
        ctx.lineWidth = 4 * alpha + 1;
        ctx.beginPath();
        ctx.ellipse(pos.wx, pos.wy, baseR * (0.4 + p * 0.85), baseR * (0.2 + p * 0.42), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ef.kind === 'dataWave') {
        const r = baseR * (0.3 + p * 0.9);
        const ang = ef.angle || 0;
        ctx.strokeStyle = col;
        ctx.lineWidth = 8 * alpha + 2;
        ctx.globalAlpha = alpha * 0.9;
        ctx.beginPath();
        ctx.arc(pos.wx, pos.wy - 12, r, ang - 0.65, ang + 0.65);
        ctx.stroke();
      } else {
        // explosion / mortarWave / heroDeploy / deploy / shieldBurst / neekoBloom / pixelSlam / empBlast / hit
        const r = Math.max(12, baseR * (0.25 + (1 - Math.pow(1 - p, 2.5)) * 0.95));
        ctx.strokeStyle = col;
        ctx.globalAlpha = alpha * 0.9;
        ctx.lineWidth = (ef.kind === 'hit' ? 2.5 : 5) * (1 - p * 0.5);
        ctx.beginPath();
        ctx.ellipse(pos.wx, pos.wy, r, r * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = col;
        ctx.globalAlpha = alpha * 0.22;
        ctx.fill();

        // 爆炸与技能加几颗脆亮粒子
        if (ef.kind !== 'hit' && ef.kind !== 'deploy') {
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = alpha * 0.85;
          for (let i = 0; i < 8; i++) {
            const a = (Math.PI * 2 * i) / 8 + p * 0.8;
            const px = pos.wx + Math.cos(a) * r * 0.78;
            const py = pos.wy + Math.sin(a) * r * 0.38 - p * 22;
            ctx.beginPath();
            ctx.arc(px, py, 3 * alpha + 0.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }
  }

  _drawBattleFloatingTexts(ctx, texts) {
    for (const ft of texts) {
      const p = clamp((ft.age || 0) / Math.max(0.1, ft.maxAge || 0.95), 0, 1);
      const pos = gridToWorld(ft.x, ft.y);
      ctx.save();
      ctx.globalAlpha = p < 0.72 ? 1 : (1 - p) / 0.28;
      ctx.font = '800 17px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.86)';
      const y = pos.wy - 34 - p * 38;
      ctx.strokeText(ft.text || '', pos.wx, y);
      ctx.fillStyle = ft.color || '#fef08a';
      ctx.fillText(ft.text || '', pos.wx, y);
      ctx.restore();
    }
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
