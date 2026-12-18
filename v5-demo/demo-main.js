import { loadPhase1Assets } from '../src/asset-manifest.js';
import { CyberStageRenderer, gridToWorld } from '../src/stage-renderer.js';

const canvas = document.getElementById('stage-canvas');
const missingBanner = document.getElementById('missing-banner');
const missingList = document.getElementById('missing-list');
const modeChips = [...document.querySelectorAll('.mode-chip[data-mode]')];
const btnGrid = document.getElementById('btn-grid-toggle');
const btnReset = document.getElementById('btn-reset-cam');
const btnJinxUlt = document.getElementById('btn-jinx-ult');
const btnPoppyUlt = document.getElementById('btn-poppy-ult');
const btnCannonFire = document.getElementById('btn-cannon-fire');
const btnUpgradeLv5 = document.getElementById('btn-upgrade-lv5');

function createModeLayout(mode) {
  if (mode === 'lv1') {
    return {
      mode: 'lv1',
      buildings: [
        { id: 'th', assetKey: 'townhall_lv1', gx: 8.5, gy: 7.2, footprint: 3, recoil: 0 },
        { id: 'cannon', assetKey: 'cannon_lv1', gx: 12.2, gy: 10.6, footprint: 2, recoil: 0 },
      ],
      heroes: [
        { id: 'jinx', gx: 5.2, gy: 12.2, attackTimer: 0, attackDur: 0.55 },
        { id: 'poppy', gx: 9.8, gy: 13.4, attackTimer: 0, attackDur: 0.55 },
      ],
    };
  }
  if (mode === 'lv5') {
    return {
      mode: 'lv5',
      buildings: [
        { id: 'th', assetKey: 'townhall_lv5', gx: 8.5, gy: 7.0, footprint: 3, recoil: 0 },
        { id: 'cannon', assetKey: 'cannon_lv1', gx: 12.2, gy: 10.6, footprint: 2, recoil: 0 },
      ],
      heroes: [
        { id: 'jinx', gx: 5.2, gy: 12.2, attackTimer: 0, attackDur: 0.55 },
        { id: 'poppy', gx: 9.8, gy: 13.4, attackTimer: 0, attackDur: 0.55 },
      ],
    };
  }
  // 默认：1 级前哨 + 5 级王城 + 赛博加农炮 + 金克丝 & 波比 疏朗展开同屏对比（零遮挡）
  return {
    mode: 'compare',
    buildings: [
      { id: 'th1', assetKey: 'townhall_lv1', gx: 4.5, gy: 6.0, footprint: 3, recoil: 0 },
      { id: 'th5', assetKey: 'townhall_lv5', gx: 11.8, gy: 5.2, footprint: 3, recoil: 0 },
      { id: 'cannon', assetKey: 'cannon_lv1', gx: 8.6, gy: 9.8, footprint: 2, recoil: 0 },
    ],
    heroes: [
      { id: 'jinx', gx: 4.5, gy: 12.2, attackTimer: 0, attackDur: 0.55 },
      { id: 'poppy', gx: 13.8, gy: 10.6, attackTimer: 0, attackDur: 0.55 },
    ],
  };
}

async function boot() {
  const assets = await loadPhase1Assets();
  if (assets.missing.length > 0) {
    missingList.textContent = assets.missing.join('\n');
    missingBanner.classList.remove('hidden');
  }

  const renderer = new CyberStageRenderer(canvas, assets);
  let state = createModeLayout('compare');
  let elapsed = 0;
  let frameCount = 0;

  function setMode(nextMode, withUpgradeFx = false) {
    renderer.clearTransientFx();
    state = createModeLayout(nextMode);
    modeChips.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.mode === nextMode));
    if (withUpgradeFx) {
      renderer.spawnUpgradePillar(8.5, 7.0);
    }
  }

  modeChips.forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode, false));
  });

  btnGrid.addEventListener('click', () => {
    renderer.showGrid = !renderer.showGrid;
    btnGrid.classList.toggle('is-active', renderer.showGrid);
  });

  btnReset.addEventListener('click', () => renderer.resetCamera());

  function triggerJinx() {
    const jinx = state.heroes.find((h) => h.id === 'jinx');
    if (!jinx) return;
    jinx.attackTimer = jinx.attackDur;
    renderer.spawnJinxRocket(jinx.gx, jinx.gy, jinx.gx + 4.8, jinx.gy + 2.1);
  }

  function triggerPoppy() {
    const poppy = state.heroes.find((h) => h.id === 'poppy');
    if (!poppy) return;
    poppy.attackTimer = poppy.attackDur;
    renderer.spawnPoppySlam(poppy.gx + 1.5, poppy.gy + 1.4);
  }

  function triggerCannon() {
    const cannon = state.buildings.find((b) => b.id === 'cannon');
    if (!cannon) return;
    cannon.recoil = 1;
    renderer.spawnCannonShot(cannon.gx, cannon.gy, cannon.gx + 2.8, cannon.gy + 4.6);
  }

  btnJinxUlt.addEventListener('click', triggerJinx);
  btnPoppyUlt.addEventListener('click', triggerPoppy);
  btnCannonFire.addEventListener('click', triggerCannon);
  btnUpgradeLv5.addEventListener('click', () => setMode('lv5', true));

  // 鼠标拖拽平移 & 滚轮缩放
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    renderer.panBy(e.clientX - lastX, e.clientY - lastY);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  canvas.addEventListener('pointerup', () => {
    dragging = false;
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      renderer.zoomAt(e.deltaY < 0 ? 1.1 : 0.91);
    },
    { passive: false },
  );

  window.addEventListener('resize', () => renderer.resize());

  let lastNow = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    elapsed += dt;

    for (const b of state.buildings) {
      if (b.recoil > 0) b.recoil = Math.max(0, b.recoil - dt * 4.2);
    }
    for (const h of state.heroes) {
      if (h.attackTimer > 0) h.attackTimer = Math.max(0, h.attackTimer - dt);
    }

    renderer.update(dt);
    renderer.render(state, elapsed);
    frameCount += 1;
  }
  requestAnimationFrame(loop);

  window.__V5_DEMO__ = {
    setMode,
    setShowGrid(flag) {
      renderer.showGrid = !!flag;
      btnGrid.classList.toggle('is-active', renderer.showGrid);
    },
    focusHero() {
      const p = gridToWorld(8.6, 10.6);
      renderer.focusWorld(p.wx, p.wy - 5, 1.18);
    },
    focusCenter() {
      renderer.resetCamera();
    },
    triggerJinx,
    triggerPoppy,
    triggerCannon,
    getStatus() {
      return {
        frameCount,
        mode: state.mode,
        missing: assets.missing,
        showGrid: renderer.showGrid,
        effectCount: renderer.effects.length + renderer.projectiles.length,
      };
    },
  };
}

boot();
