/**
 * 《烽火部落》5.0 正统 2.5D 等距阳光舞台渲染器
 * 严格遵循视觉铁律：
 * - 底层采用整张高清《部落冲突》阳光绿野菱形空地 + 四周松林 + 底部海岸原画
 * - 采用真实四顶点双线性透视映射，让 18×18 可建草坪与原画松林边界丝毫不差贴合
 * - 建筑与英雄全部采用高清透明 3D 手办渲染立绘 + 统一左上日光柔和投影
 */

import { ASSET_MANIFEST } from './asset-manifest.js';

export const GRID_SIZE = 18;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

// 将 18×18 逻辑格精准双线性映射到底图 45° 阳光菱形草坪四顶点
export function gridToWorld(gx, gy) {
  const { top, right, bottom, left } = ASSET_MANIFEST.map.village_base.meadowCorners;
  const u = gx / GRID_SIZE;
  const v = gy / GRID_SIZE;
  const w00 = (1 - u) * (1 - v);
  const w10 = u * (1 - v);
  const w11 = u * v;
  const w01 = (1 - u) * v;
  return {
    wx: top.wx * w00 + right.wx * w10 + bottom.wx * w11 + left.wx * w01,
    wy: top.wy * w00 + right.wy * w10 + bottom.wy * w11 + left.wy * w01,
  };
}

// 远近透视缩放系数（越靠近前景草坪略微放大，强化《部落冲突》真实立体纵深感）
export function getPerspectiveScale(gx, gy) {
  const depth = clamp((gx + gy) / (GRID_SIZE * 2), 0, 1);
  return 0.86 + depth * 0.24;
}

export class CyberStageRenderer {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.assets = assets;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = canvas.clientWidth || window.innerWidth || 1280;
    this.viewH = canvas.clientHeight || window.innerHeight || 720;

    this.camera = {
      x: 0,
      y: -16,
      zoom: 1,
      minZoom: 0.78,
      maxZoom: 2.2,
    };

    this.showGrid = false;
    this.shakeTime = 0;
    this.shakeAmp = 0;
    this.effects = [];
    this.projectiles = [];
    this.floatTexts = [];
    this.sunMotes = Array.from({ length: 16 }, (_, i) => ({
      x: ((i * 197) % 1400) - 700,
      y: ((i * 131) % 720) - 360,
      vx: 7 + (i % 4) * 3,
      vy: 4 + (i % 3) * 2.2,
      r: 1.7 + (i % 3) * 0.7,
      phase: i * 0.7,
    }));

    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = this.canvas.clientWidth || window.innerWidth || 1280;
    this.viewH = this.canvas.clientHeight || window.innerHeight || 720;
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);

    // 完整保留晴空松林、菱形大草坪与底边沙滩海浪，自然避开最底端 11% 水印区
    const safeH = 950;
    const coverZoom = Math.max(this.viewW / 1680, this.viewH / safeH);
    this.camera.minZoom = Math.max(this.viewW / 1860, this.viewH / safeH);
    if (!this._userZoomed) {
      this.camera.zoom = coverZoom;
      this.camera.x = 0;
      this.camera.y = -62;
    }
    this._clampCamera();
  }

  _clampCamera() {
    const mapCfg = ASSET_MANIFEST.map.village_base;
    const halfViewW = (this.viewW * 0.5) / this.camera.zoom;
    const halfViewH = (this.viewH * 0.5) / this.camera.zoom;
    const maxPanX = Math.max(0, mapCfg.worldWidth * 0.5 - halfViewW);
    const minPanY = -mapCfg.worldHeight * 0.5 + halfViewH;
    // 底边安全边界锁定在 y=952（完整呈现沙滩与海浪，彻底隔离底角角标）
    const maxPanY = Math.max(minPanY, 412 - halfViewH);
    this.camera.x = clamp(this.camera.x, -maxPanX, maxPanX);
    this.camera.y = clamp(this.camera.y, minPanY, maxPanY);
  }

  panBy(dxScreen, dyScreen) {
    this.camera.x -= dxScreen / this.camera.zoom;
    this.camera.y -= dyScreen / this.camera.zoom;
    this._clampCamera();
  }

  zoomAt(factor) {
    this._userZoomed = true;
    this.camera.zoom = clamp(this.camera.zoom * factor, this.camera.minZoom, this.camera.maxZoom);
    this._clampCamera();
  }

  focusWorld(wx, wy, zoom = null) {
    this.camera.x = wx;
    this.camera.y = wy;
    if (typeof zoom === 'number') {
      this._userZoomed = true;
      this.camera.zoom = clamp(zoom, this.camera.minZoom, this.camera.maxZoom);
    }
    this._clampCamera();
  }

  resetCamera() {
    this._userZoomed = false;
    this.resize();
  }

  clearTransientFx() {
    this.effects = [];
    this.projectiles = [];
    this.floatTexts = [];
    this.shakeTime = 0;
  }

  triggerShake(duration, amp) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeAmp = Math.max(this.shakeAmp, amp);
  }

  spawnUpgradePillar(gx, gy) {
    const { wx, wy } = gridToWorld(gx, gy);
    this.effects.push({ kind: 'pillar', wx, wy, t: 0, dur: 1.05, color: '#22d3ee', gold: '#fbbf24' });
    this.effects.push({ kind: 'ring', wx, wy, t: 0, dur: 0.78, maxR: 185, color: '#fbbf24' });
    this.triggerShake(0.22, 6);
  }

  spawnCannonShot(fromGx, fromGy, toGx, toGy) {
    const from = gridToWorld(fromGx, fromGy);
    const to = gridToWorld(toGx, toGy);
    this.effects.push({ kind: 'muzzle', wx: from.wx + 48, wy: from.wy - 22, t: 0, dur: 0.28, color: '#38bdf8' });
    this.projectiles.push({
      kind: 'plasma',
      x0: from.wx + 48,
      y0: from.wy - 22,
      x1: to.wx,
      y1: to.wy - 10,
      arc: 62,
      t: 0,
      dur: 0.44,
      color: '#22d3ee',
      onHit: () => {
        this.effects.push({ kind: 'ring', wx: to.wx, wy: to.wy, t: 0, dur: 0.55, maxR: 112, color: '#38bdf8' });
        this.effects.push({ kind: 'sparks', wx: to.wx, wy: to.wy - 8, t: 0, dur: 0.52, color: '#67e8f9', count: 16 });
        this.floatTexts.push({ wx: to.wx, wy: to.wy - 48, text: '等离子重炮 -320', color: '#38bdf8', t: 0, dur: 0.95 });
        this.triggerShake(0.16, 4.5);
      },
    });
  }

  spawnJinxRocket(fromGx, fromGy, toGx, toGy) {
    const from = gridToWorld(fromGx, fromGy);
    const to = gridToWorld(toGx, toGy);
    this.effects.push({ kind: 'muzzle', wx: from.wx + 44, wy: from.wy - 88, t: 0, dur: 0.36, color: '#f43f5e' });
    this.projectiles.push({
      kind: 'rocket',
      x0: from.wx + 44,
      y0: from.wy - 88,
      x1: to.wx,
      y1: to.wy - 12,
      arc: 88,
      t: 0,
      dur: 0.52,
      color: '#ec4899',
      onHit: () => {
        this.effects.push({ kind: 'ring', wx: to.wx, wy: to.wy, t: 0, dur: 0.68, maxR: 158, color: '#ec4899' });
        this.effects.push({ kind: 'ring', wx: to.wx, wy: to.wy, t: 0, dur: 0.52, maxR: 108, color: '#22d3ee' });
        this.effects.push({ kind: 'sparks', wx: to.wx, wy: to.wy - 12, t: 0, dur: 0.64, color: '#f472b6', count: 24 });
        this.floatTexts.push({ wx: to.wx, wy: to.wy - 64, text: '超究极赛博飞弹! -780', color: '#fb7185', t: 0, dur: 1.1 });
        this.triggerShake(0.28, 7.5);
      },
    });
  }

  spawnPoppySlam(gx, gy) {
    const { wx, wy } = gridToWorld(gx, gy);
    this.effects.push({ kind: 'pillar', wx, wy, t: 0, dur: 0.72, color: '#38bdf8', gold: '#fbbf24' });
    this.effects.push({ kind: 'ring', wx, wy, t: 0, dur: 0.66, maxR: 162, color: '#fbbf24' });
    this.effects.push({ kind: 'ring', wx, wy, t: 0, dur: 0.52, maxR: 114, color: '#22d3ee' });
    this.effects.push({ kind: 'sparks', wx, wy: wy - 8, t: 0, dur: 0.6, color: '#fde047', count: 22 });
    this.floatTexts.push({ wx, wy: wy - 70, text: '圣钛裂地重锤! -680', color: '#fbbf24', t: 0, dur: 1.1 });
    this.triggerShake(0.3, 8.5);
  }

  update(dt) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    for (const m of this.sunMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x > 740) m.x = -740;
      if (m.y > 380) m.y = -380;
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += dt;
      if (p.t >= p.dur) {
        if (p.onHit) p.onHit();
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.t += dt;
      if (e.t >= e.dur) this.effects.splice(i, 1);
    }

    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const f = this.floatTexts[i];
      f.t += dt;
      if (f.t >= f.dur) this.floatTexts.splice(i, 1);
    }
  }

  render(sceneState, elapsedSec) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    ctx.fillStyle = '#1f5a2c';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      const k = this.shakeAmp * (this.shakeTime / 0.3);
      sx = Math.sin(elapsedSec * 72) * k;
      sy = Math.cos(elapsedSec * 64) * k * 0.7;
    }

    ctx.translate(this.viewW * 0.5 + sx, this.viewH * 0.5 + sy);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);

    // 1. 高清《部落冲突》阳光绿野大地图（含四周深绿松林与底部海岸）
    this._drawBaseMap(ctx);

    // 2. 可选 45° 菱形可建草坪引导网格（按需显示，绝非默认棋盘草地）
    if (this.showGrid) {
      this._drawDiamondGrid(ctx);
    }

    // 3. 按纵深排序绘制建筑与全身立体英雄
    const drawItems = [];

    for (const b of sceneState.buildings) {
      drawItems.push({
        depth: b.gx + b.gy + (b.footprint || 2) * 0.45,
        draw: () => this._drawBuilding(ctx, b, elapsedSec),
      });
    }

    for (const h of sceneState.heroes) {
      drawItems.push({
        depth: h.gx + h.gy + 0.35,
        draw: () => this._drawHero(ctx, h, elapsedSec),
      });
    }

    drawItems.sort((a, b) => a.depth - b.depth);
    for (const item of drawItems) {
      item.draw();
    }

    // 4. 弹道、技能冲击波、飘字与阳光微尘
    this._drawEffects(ctx);
    this._drawProjectiles(ctx);
    this._drawFloatTexts(ctx);
    this._drawSunMotes(ctx, elapsedSec);

    ctx.restore();
  }

  _drawBaseMap(ctx) {
    const cfg = ASSET_MANIFEST.map.village_base;
    const res = this.assets?.map?.village_base;
    if (res?.ok && res.img) {
      ctx.drawImage(
        res.img,
        cfg.offsetX - cfg.worldWidth * 0.5,
        cfg.offsetY - cfg.worldHeight * 0.5,
        cfg.worldWidth,
        cfg.worldHeight,
      );
    }
  }

  _drawDiamondGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 1.2;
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
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.82)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(t.wx, t.wy);
    ctx.lineTo(r.wx, r.wy);
    ctx.lineTo(bt.wx, bt.wy);
    ctx.lineTo(l.wx, l.wy);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  _drawGroundShadow(ctx, wx, wy, rx, ry, alpha = 0.34) {
    ctx.save();
    // 主光在左上方，柔和阴影向右下方自然偏移贴地
    const cx = wx + rx * 0.14;
    const cy = wy + ry * 0.16;
    const grad = ctx.createRadialGradient(cx, cy, rx * 0.14, cx, cy, rx);
    grad.addColorStop(0, `rgba(14, 42, 16, ${alpha})`);
    grad.addColorStop(0.66, `rgba(14, 42, 16, ${alpha * 0.56})`);
    grad.addColorStop(1, 'rgba(14, 42, 16, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawBuilding(ctx, b, elapsedSec) {
    const cfg = ASSET_MANIFEST.buildings[b.assetKey];
    const res = this.assets?.buildings?.[b.assetKey];
    if (!cfg || !res?.ok || !res.img) return;

    const center = gridToWorld(b.gx, b.gy);
    const pScale = getPerspectiveScale(b.gx, b.gy);
    const drawW = cfg.drawWidth * pScale * (b.scale || 1);
    const aspect = res.height / Math.max(1, res.width);
    const drawH = drawW * aspect;

    this._drawGroundShadow(
      ctx,
      center.wx,
      center.wy + 4,
      drawW * 0.50 * cfg.shadowScaleX,
      drawW * 0.50 * cfg.shadowScaleY,
      0.38,
    );

    let recoilX = 0;
    let recoilY = 0;
    if (b.recoil > 0) {
      recoilX = -Math.sin(b.recoil * Math.PI) * 10;
      recoilY = -Math.sin(b.recoil * Math.PI) * 5;
    }

    const drawX = center.wx - drawW * 0.5 + recoilX;
    const drawY = center.wy - drawH * cfg.anchorY + recoilY;
    ctx.drawImage(res.img, drawX, drawY, drawW, drawH);

    // 5 级王城顶冠晶核微弱呼吸辉光
    if (b.assetKey === 'townhall_lv5') {
      const pulse = 0.22 + Math.sin(elapsedSec * 2.8) * 0.08;
      ctx.save();
      const gx = center.wx;
      const gy = drawY + drawH * 0.20;
      const glow = ctx.createRadialGradient(gx, gy, 6, gx, gy, drawW * 0.30);
      glow.addColorStop(0, `rgba(56, 189, 248, ${pulse})`);
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(gx, gy, drawW * 0.30, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (b.showTag !== false) {
      this._drawPillTag(ctx, center.wx, drawY - 10, cfg.label, b.assetKey === 'townhall_lv5' ? '#d97706' : '#0284c7');
    }
  }

  _drawHero(ctx, h, elapsedSec) {
    const cfg = ASSET_MANIFEST.heroes[h.id];
    const pack = this.assets?.heroes?.[h.id];
    if (!cfg || !pack?.idle?.ok) return;

    const useAttack = h.attackTimer > 0 && pack.attack?.ok;
    const imgObj = useAttack ? pack.attack : pack.idle;

    const pos = gridToWorld(h.gx, h.gy);
    const pScale = getPerspectiveScale(h.gx, h.gy);
    const drawH = cfg.drawHeight * pScale;
    const drawW = drawH * (imgObj.width / Math.max(1, imgObj.height));

    this._drawGroundShadow(
      ctx,
      pos.wx,
      pos.wy + 2,
      cfg.shadowRadiusX * pScale,
      cfg.shadowRadiusY * pScale,
      0.40,
    );

    // 仅在释放技能瞬间浮现柔和能量光环，平时完全不画底座圆圈（杜绝棋子观感）
    if (h.attackTimer > 0) {
      const kRing = Math.sin(clamp(h.attackTimer / h.attackDur, 0, 1) * Math.PI);
      ctx.save();
      ctx.strokeStyle = cfg.roleColor;
      ctx.globalAlpha = 0.72 * kRing;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy + 2, cfg.shadowRadiusX * pScale * (1 + kRing * 0.28), cfg.shadowRadiusY * pScale * (1 + kRing * 0.28), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const breathe = 1 + Math.sin(elapsedSec * 3.1 + (h.id === 'poppy' ? 1.5 : 0)) * 0.015;
    let offsetX = 0;
    let offsetY = 0;
    let rot = 0;
    if (h.attackTimer > 0) {
      const k = Math.sin(clamp(h.attackTimer / h.attackDur, 0, 1) * Math.PI);
      if (h.id === 'jinx') {
        offsetX = -k * 12;
        rot = -k * 0.07;
      } else {
        offsetX = k * 24;
        offsetY = -k * 12;
        rot = k * 0.1;
      }
    }

    ctx.save();
    ctx.translate(pos.wx + offsetX, pos.wy + offsetY);
    ctx.rotate(rot);
    ctx.scale(1 / Math.sqrt(breathe), breathe);
    ctx.drawImage(imgObj.img, -drawW * 0.5, -drawH * cfg.anchorY, drawW, drawH);
    ctx.restore();

    this._drawPillTag(ctx, pos.wx, pos.wy - drawH * cfg.anchorY - 12, `${cfg.role} · ${cfg.name}`, cfg.roleColor);
  }

  _drawPillTag(ctx, x, y, text, accentColor) {
    ctx.save();
    ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    const textW = ctx.measureText(text).width;
    const padX = 11;
    const w = textW + padX * 2;
    const h = 24;
    const rx = x - w * 0.5;
    const ry = y - h * 0.5;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(rx, ry, w, h, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  _drawEffects(ctx) {
    for (const e of this.effects) {
      const p = clamp(e.t / e.dur, 0, 1);
      const alpha = 1 - p;
      ctx.save();

      if (e.kind === 'ring') {
        const r = 18 + e.maxR * (1 - Math.pow(1 - p, 3));
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = alpha * 0.88;
        ctx.lineWidth = 6 * (1 - p * 0.6);
        ctx.beginPath();
        ctx.ellipse(e.wx, e.wy, r, r * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = e.color;
        ctx.globalAlpha = alpha * 0.16;
        ctx.fill();
      } else if (e.kind === 'pillar') {
        const w = 68 * (1 - p * 0.45);
        const h = 300 * (0.4 + p * 0.6);
        const grad = ctx.createLinearGradient(e.wx, e.wy, e.wx, e.wy - h);
        grad.addColorStop(0, e.gold || '#fbbf24');
        grad.addColorStop(0.45, e.color);
        grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.74;
        ctx.fillStyle = grad;
        ctx.fillRect(e.wx - w * 0.5, e.wy - h, w, h);
      } else if (e.kind === 'muzzle') {
        const r = 20 + 40 * p;
        const grad = ctx.createRadialGradient(e.wx, e.wy, 2, e.wx, e.wy, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, e.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(e.wx, e.wy, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'sparks') {
        ctx.fillStyle = e.color;
        ctx.globalAlpha = alpha;
        for (let i = 0; i < e.count; i++) {
          const ang = (Math.PI * 2 * i) / e.count + 0.35;
          const dist = (26 + (i % 3) * 28) * (1 - Math.pow(1 - p, 2));
          const px = e.wx + Math.cos(ang) * dist;
          const py = e.wy + Math.sin(ang) * dist * 0.55 - p * 26;
          ctx.beginPath();
          ctx.arc(px, py, 3.8 * (1 - p * 0.6), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  _drawProjectiles(ctx) {
    for (const pr of this.projectiles) {
      const p = clamp(pr.t / pr.dur, 0, 1);
      const x = pr.x0 + (pr.x1 - pr.x0) * p;
      const y = pr.y0 + (pr.y1 - pr.y0) * p - Math.sin(p * Math.PI) * pr.arc;

      ctx.save();
      const tailP = Math.max(0, p - 0.18);
      const tx = pr.x0 + (pr.x1 - pr.x0) * tailP;
      const ty = pr.y0 + (pr.y1 - pr.y0) * tailP - Math.sin(tailP * Math.PI) * pr.arc;
      const grad = ctx.createLinearGradient(tx, ty, x, y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, pr.color);
      ctx.strokeStyle = grad;
      ctx.lineWidth = pr.kind === 'rocket' ? 11 : 7.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = pr.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(x, y, pr.kind === 'rocket' ? 9 : 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawFloatTexts(ctx) {
    for (const f of this.floatTexts) {
      const p = clamp(f.t / f.dur, 0, 1);
      ctx.save();
      ctx.globalAlpha = p < 0.7 ? 1 : (1 - p) / 0.3;
      ctx.font = '800 20px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.strokeText(f.text, f.wx, f.wy - p * 44);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.wx, f.wy - p * 44);
      ctx.restore();
    }
  }

  _drawSunMotes(ctx, elapsedSec) {
    ctx.save();
    for (const m of this.sunMotes) {
      const a = 0.24 + Math.sin(elapsedSec * 1.9 + m.phase) * 0.14;
      ctx.fillStyle = `rgba(254, 249, 195, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
