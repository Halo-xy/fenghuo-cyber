import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { createMaterialLibrary, createSunnyEnvironment } from './materials.js';
import { createNaturalWorld, getTerrainHeight, WORLD_ANCHORS } from './environment.js';
import { createLv1Outpost, createLv5Citadel } from './buildings.js';
import { createHeroPoppy, createGuardianMonster } from './characters.js';
import { createVfxSystem } from './vfx.js';

// ================= 1. 初始化 Three.js 晴天真 3D 卡通渲染器 =================
const canvas = document.getElementById('scene-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#78cbff');
scene.fog = new THREE.Fog('#cdeeff', 62, 134);

// 晴朗暖阳环境反射（让白钛合金与鎏金边闪耀通透光泽）
scene.environment = createSunnyEnvironment(renderer);

// ================= 2. 《部落冲突》立体倾斜相机与控制器 =================
const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.5, 240);
const CAMERA_PRESETS = {
  overview: {
    pos: new THREE.Vector3(5.8, 25.5, 41.2),
    target: new THREE.Vector3(0.4, 1.8, 1.5),
  },
  lv1: {
    pos: new THREE.Vector3(-4.5, 6.4, 11.6),
    target: new THREE.Vector3(-10.8, 1.65, 0.6),
  },
  lv5: {
    pos: new THREE.Vector3(0.6, 12.6, 21.0),
    target: new THREE.Vector3(11.4, 5.5, -3.2),
  },
  combat: {
    pos: new THREE.Vector3(-0.3, 4.8, 13.6),
    target: new THREE.Vector3(1.85, 1.85, 4.45),
  },
};

camera.position.copy(CAMERA_PRESETS.overview.pos);

const controls = new OrbitControls(camera, canvas);
controls.target.copy(CAMERA_PRESETS.overview.target);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 6.5;
controls.maxDistance = 56;
controls.minPolarAngle = 0.35;
controls.maxPolarAngle = Math.PI * 0.44;
controls.update();
// 用户主动拖拽或缩放时立即让出镜头控制权，避免预设插值与手势对抗
controls.addEventListener('start', () => {
  sim.camLerp = null;
});

// ================= 3. 统一明亮晴天暖日光照明系统 =================
const hemiLight = new THREE.HemisphereLight('#b5e7ff', '#65a240', 1.15);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight('#fff5da', 2.35);
sunLight.position.set(24, 38, 22);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -32;
sunLight.shadow.camera.right = 32;
sunLight.shadow.camera.top = 28;
sunLight.shadow.camera.bottom = -28;
sunLight.shadow.camera.near = 8;
sunLight.shadow.camera.far = 96;
sunLight.shadow.bias = -0.00045;
sunLight.shadow.normalBias = 0.045;
scene.add(sunLight);

// 晴空柔和反侧补光（防止背光面发黑，保持明亮卡通色感）
const skyFill = new THREE.DirectionalLight('#cdeeff', 0.48);
skyFill.position.set(-22, 16, -18);
scene.add(skyFill);

// ================= 4. 构建自然绿野、1级与5级城堡、立体英雄与守城怪 =================
const materials = createMaterialLibrary();

const naturalWorld = createNaturalWorld(materials);
scene.add(naturalWorld.world);

// 1 级大本营：「拓荒前哨」
const lv1Outpost = createLv1Outpost(materials);
lv1Outpost.mesh.position.copy(WORLD_ANCHORS.lv1Pos);
lv1Outpost.mesh.rotation.y = 0.42;
scene.add(lv1Outpost.mesh);

// 5 级大本营：「圣钛王城」
const lv5Citadel = createLv5Citadel(materials);
lv5Citadel.mesh.position.copy(WORLD_ANCHORS.lv5Pos);
lv5Citadel.mesh.rotation.y = -0.12;
scene.add(lv5Citadel.mesh);

// 立体全身英雄：「圣钛铁锤骑士 · 波比」
const hero = createHeroPoppy(materials);
hero.mesh.position.copy(WORLD_ANCHORS.heroHome);
scene.add(hero.mesh);

// 守城怪：「晶岩守城巨像」
const monster = createGuardianMonster(materials);
monster.mesh.position.copy(WORLD_ANCHORS.monsterPos);
monster.mesh.rotation.y = -1.35;
scene.add(monster.mesh);

// 3D 特效系统
const vfx = createVfxSystem(scene);

// ================= 5. 世界标签投影与伤害飘字 =================
const domTagLv1 = document.getElementById('tag-lv1');
const domTagLv5 = document.getElementById('tag-lv5');
const domBarHero = document.getElementById('unit-bar-hero');
const domBarMonster = document.getElementById('unit-bar-monster');
const domHeroEnergyFill = document.getElementById('hero-energy-fill');
const domMonsterHpFill = document.getElementById('monster-hp-fill');
const domFxLayer = document.getElementById('floating-fx-layer');
const domTopHud = document.querySelector('.top-hud');

const projVec = new THREE.Vector3();

function getTopHudSafeBottom() {
  if (!domTopHud) return 68;
  const r = domTopHud.getBoundingClientRect();
  return Math.max(60, Math.ceil(r.bottom));
}

function projectToScreen(worldPos) {
  projVec.copy(worldPos).project(camera);
  // 严格裁剪视锥体边缘与背面锚点，避免特写镜头出现错位远景标签
  const visible =
    projVec.z < 1 &&
    projVec.z > -1 &&
    projVec.x >= -0.88 &&
    projVec.x <= 0.88 &&
    projVec.y >= -0.84 &&
    projVec.y <= 1.06;
  return {
    visible,
    x: (projVec.x * 0.5 + 0.5) * window.innerWidth,
    y: (-projVec.y * 0.5 + 0.5) * window.innerHeight,
  };
}

function placeOverlay(el, worldPos, minTop = 94) {
  const p = projectToScreen(worldPos);
  if (!p.visible) {
    el.style.opacity = '0';
    return;
  }
  const safeTop = Math.max(minTop, getTopHudSafeBottom() + 34);
  const safeX = Math.max(62, Math.min(window.innerWidth - 62, p.x));
  el.style.opacity = '1';
  el.style.left = `${safeX.toFixed(1)}px`;
  el.style.top = `${Math.max(safeTop, p.y).toFixed(1)}px`;
}

function updateOverlays() {
  camera.updateMatrixWorld();
  const safeTop = getTopHudSafeBottom() + 36;
  placeOverlay(domTagLv1, new THREE.Vector3(WORLD_ANCHORS.lv1Pos.x, WORLD_ANCHORS.lv1Pos.y + 5.2, WORLD_ANCHORS.lv1Pos.z), safeTop);
  placeOverlay(domTagLv5, new THREE.Vector3(WORLD_ANCHORS.lv5Pos.x, WORLD_ANCHORS.lv5Pos.y + 11.4, WORLD_ANCHORS.lv5Pos.z), safeTop);
  placeOverlay(domBarHero, new THREE.Vector3(hero.mesh.position.x, hero.mesh.position.y + 2.75, hero.mesh.position.z), safeTop - 4);
  placeOverlay(domBarMonster, new THREE.Vector3(monster.mesh.position.x, monster.mesh.position.y + 3.55, monster.mesh.position.z), safeTop - 4);
}

function spawnFloatingText(worldPos, text, isUlt = false) {
  const p = projectToScreen(worldPos);
  if (!p.visible) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const marginX = isUlt ? Math.min(165, vw * 0.28) : Math.min(90, vw * 0.16);
  const safeTop = getTopHudSafeBottom() + (isUlt ? 54 : 38);
  const clampedX = Math.max(marginX, Math.min(vw - marginX, p.x));
  const clampedY = Math.max(safeTop, Math.min(vh - 130, p.y));

  const node = document.createElement('div');
  node.className = isUlt ? 'float-dmg is-ult' : 'float-dmg';
  node.textContent = text;
  node.style.left = `${clampedX.toFixed(1)}px`;
  node.style.top = `${clampedY.toFixed(1)}px`;
  domFxLayer.appendChild(node);
  window.setTimeout(() => node.remove(), 920);
}

// ================= 6. 英雄动态演示循环（奔跑巡逻 → 冲锋挥锤 → 大招裂地） =================
const combatPos = new THREE.Vector3(0.25, getTerrainHeight(0.25, 4.2), 4.2);
const patrolWaypoints = [
  new THREE.Vector3(-4.2, 0, 6.9),
  new THREE.Vector3(-1.4, 0, 7.8),
  combatPos.clone(),
];
patrolWaypoints.forEach((p) => {
  p.y = getTerrainHeight(p.x, p.z);
});

const sim = {
  elapsed: 0,
  frameCount: 0,
  autoPlay: true,
  phase: 'run_to_fight', // 'run_to_fight' | 'attack_1' | 'monster_turn' | 'attack_2' | 'ultimate' | 'pause' | 'patrol'
  phaseTimer: 0,
  patrolIndex: 0,
  manualRunAngle: 0,
  dustTimer: 0,
  heroEnergy: 45,
  shakeTime: 0,
  shakeIntensity: 0,
  lastShakeOffset: new THREE.Vector3(),
  camLerp: null,
};

function faceTarget(obj, targetPos, dt, speed = 10) {
  const dx = targetPos.x - obj.position.x;
  const dz = targetPos.z - obj.position.z;
  if (dx * dx + dz * dz < 1e-4) return;
  const targetYaw = Math.atan2(dx, dz);
  let diff = targetYaw - obj.rotation.y;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  obj.rotation.y += diff * Math.min(1, dt * speed);
}

function moveHeroTowards(target, speed, dt) {
  const dx = target.x - hero.mesh.position.x;
  const dz = target.z - hero.mesh.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.14) {
    hero.mesh.position.x = target.x;
    hero.mesh.position.z = target.z;
    hero.mesh.position.y = getTerrainHeight(target.x, target.z);
    return true;
  }
  const step = Math.min(dist, speed * dt);
  hero.mesh.position.x += (dx / dist) * step;
  hero.mesh.position.z += (dz / dist) * step;
  hero.mesh.position.y = getTerrainHeight(hero.mesh.position.x, hero.mesh.position.z);
  faceTarget(hero.mesh, target, dt, 12);

  sim.dustTimer += dt;
  if (sim.dustTimer >= 0.22) {
    sim.dustTimer = 0;
    vfx.spawnDustPuff(hero.mesh.position);
  }
  return false;
}

const heroCallbacks = {
  onAttackHit(tipPos) {
    vfx.spawnSlashArc(hero.mesh.position, hero.mesh.rotation.y);
    const dmg = 235 + Math.floor((sim.elapsed * 37) % 45);
    monster.triggerHit(18, false);
    sim.heroEnergy = Math.min(100, sim.heroEnergy + 30);
    spawnFloatingText(
      new THREE.Vector3(monster.mesh.position.x, monster.mesh.position.y + 3.1, monster.mesh.position.z),
      `-${dmg}`,
      false,
    );
    sim.shakeTime = 0.14;
    sim.shakeIntensity = 0.14;
  },
  onUltCharge(pos) {
    vfx.spawnUltCharge(pos);
  },
  onUltImpact(tipPos) {
    const slamCenter = new THREE.Vector3(
      THREE.MathUtils.lerp(hero.mesh.position.x, monster.mesh.position.x, 0.55),
      getTerrainHeight(monster.mesh.position.x, monster.mesh.position.z),
      THREE.MathUtils.lerp(hero.mesh.position.z, monster.mesh.position.z, 0.55),
    );
    vfx.spawnUltImpact(slamCenter);
    monster.triggerHit(38, true);
    sim.heroEnergy = 18;
    spawnFloatingText(
      new THREE.Vector3(
        THREE.MathUtils.lerp(hero.mesh.position.x, monster.mesh.position.x, 0.45),
        monster.mesh.position.y + 3.65,
        monster.mesh.position.z,
      ),
      '圣钛裂地重锤! -680',
      true,
    );
    sim.shakeTime = 0.34;
    sim.shakeIntensity = 0.32;
  },
  onActionDone(actionName) {
    if (!sim.autoPlay) {
      hero.setMode('idle');
      return;
    }
    if (actionName === 'attack') {
      if (sim.phase === 'attack_1') {
        sim.phase = 'monster_turn';
        sim.phaseTimer = 0;
        hero.setMode('idle');
        monster.triggerAttack();
      } else if (sim.phase === 'attack_2') {
        sim.phase = 'ultimate';
        sim.phaseTimer = 0;
        hero.setMode('ultimate');
      }
    } else if (actionName === 'ultimate') {
      sim.phase = 'pause';
      sim.phaseTimer = 0;
      hero.setMode('idle');
    }
  },
};

const monsterCallbacks = {
  onMonsterSlam(pos) {
    const slamPos = pos.clone().add(new THREE.Vector3(-1.1, 0, 0.35));
    slamPos.y = getTerrainHeight(slamPos.x, slamPos.z);
    vfx.spawnMonsterSlam(slamPos);
    sim.shakeTime = 0.18;
    sim.shakeIntensity = 0.16;
  },
};

function updateSimulation(dt) {
    // 恢复上一帧临时震屏偏移，确保震屏绝不造成相机位置永久漂移
    if (sim.lastShakeOffset.lengthSq() > 0) {
      camera.position.sub(sim.lastShakeOffset);
      sim.lastShakeOffset.set(0, 0, 0);
    }

    sim.elapsed += dt;
    sim.phaseTimer += dt;

  // 自然生态与双城堡动画
  naturalWorld.update(sim.elapsed, dt);
  lv1Outpost.update(sim.elapsed, dt);
  lv5Citadel.update(sim.elapsed, dt);

  // 守城怪始终面向波比
  faceTarget(monster.mesh, hero.mesh.position, dt, 4.5);

  if (sim.autoPlay) {
    if (sim.phase === 'run_to_fight') {
      hero.setMode('run');
      const arrived = moveHeroTowards(combatPos, 4.2, dt);
      if (arrived) {
        sim.phase = 'attack_1';
        sim.phaseTimer = 0;
        faceTarget(hero.mesh, monster.mesh.position, 1, 20);
        hero.setMode('attack');
      }
    } else if (sim.phase === 'attack_1' || sim.phase === 'attack_2' || sim.phase === 'ultimate') {
      faceTarget(hero.mesh, monster.mesh.position, dt, 10);
    } else if (sim.phase === 'monster_turn') {
      faceTarget(hero.mesh, monster.mesh.position, dt, 8);
      if (sim.phaseTimer >= 1.15) {
        sim.phase = 'attack_2';
        sim.phaseTimer = 0;
        hero.setMode('attack');
      }
    } else if (sim.phase === 'pause') {
      if (sim.phaseTimer >= 1.15) {
        sim.phase = 'patrol';
        sim.patrolIndex = 0;
        sim.phaseTimer = 0;
        hero.setMode('run');
      }
    } else if (sim.phase === 'patrol') {
      hero.setMode('run');
      const wp = patrolWaypoints[sim.patrolIndex];
      const arrived = moveHeroTowards(wp, 4.3, dt);
      if (arrived) {
        sim.patrolIndex += 1;
        if (sim.patrolIndex >= patrolWaypoints.length) {
          sim.phase = 'attack_1';
          sim.phaseTimer = 0;
          hero.setMode('attack');
        }
      }
    }
  } else if (hero.state.mode === 'run') {
    // 手动预览奔跑模式时，平滑切入并绕中心草坪疾跑，绝不瞬移跳变
    sim.manualRunAngle += dt * 1.25;
    const rx = -0.9 + Math.cos(sim.manualRunAngle) * 2.85;
    const rz = 6.0 + Math.sin(sim.manualRunAngle) * 1.75;
    const nextPt = new THREE.Vector3(rx, getTerrainHeight(rx, rz), rz);
    moveHeroTowards(nextPt, 4.6, dt);
  } else if (hero.state.mode === 'attack' || hero.state.mode === 'ultimate') {
    faceTarget(hero.mesh, monster.mesh.position, dt, 12);
  }

  hero.update(sim.elapsed, dt, heroCallbacks);
  monster.update(sim.elapsed, dt, monsterCallbacks);
  vfx.update(dt);

  // 相机平滑切换插值
  if (sim.camLerp) {
    sim.camLerp.t = Math.min(1, sim.camLerp.t + dt * 2.4);
    const ease = 1 - Math.pow(1 - sim.camLerp.t, 3);
    camera.position.lerpVectors(sim.camLerp.fromPos, sim.camLerp.toPos, ease);
    controls.target.lerpVectors(sim.camLerp.fromTarget, sim.camLerp.toTarget, ease);
    if (sim.camLerp.t >= 1) sim.camLerp = null;
  }

  controls.update();

  // 轻微打击震屏（通过可逆临时偏移施加，帧首精确还原，绝不破坏相机基准位置）
  if (sim.shakeTime > 0) {
    sim.shakeTime = Math.max(0, sim.shakeTime - dt);
    const k = sim.shakeTime * sim.shakeIntensity * 1.8;
    sim.lastShakeOffset.set(
      Math.sin(sim.elapsed * 70) * k,
      Math.cos(sim.elapsed * 64) * k * 0.7,
      0,
    );
    camera.position.add(sim.lastShakeOffset);
  }

  // 更新世界空间标签与单位血条（避让顶部极简 HUD 栏）
  updateOverlays();

  domHeroEnergyFill.style.width = `${Math.round(sim.heroEnergy)}%`;
  domMonsterHpFill.style.width = `${Math.round((monster.state.hp / monster.state.maxHp) * 100)}%`;
}

// ================= 7. 极简 HUD 交互与半透明浅色毛玻璃弹窗 =================
const camChips = [...document.querySelectorAll('.cam-chip')];
const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalContent = document.getElementById('modal-content');

function switchCamera(presetKey, instant = false) {
  const preset = CAMERA_PRESETS[presetKey];
  if (!preset) return;
  camChips.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.cam === presetKey));
  domFxLayer.innerHTML = '';

  // 清除任何残留震屏偏移，确保切换镜头精准对齐目标机位
  if (sim.lastShakeOffset.lengthSq() > 0) {
    camera.position.sub(sim.lastShakeOffset);
    sim.lastShakeOffset.set(0, 0, 0);
  }
  sim.shakeTime = 0;

  if (instant) {
    sim.camLerp = null;
    camera.position.copy(preset.pos);
    controls.target.copy(preset.target);
    controls.update();
    updateOverlays();
    return;
  }
  sim.camLerp = {
    t: 0,
    fromPos: camera.position.clone(),
    toPos: preset.pos.clone(),
    fromTarget: controls.target.clone(),
    toTarget: preset.target.clone(),
  };
}

camChips.forEach((btn) => {
  btn.addEventListener('click', () => switchCamera(btn.dataset.cam, false));
});

function closeModal() {
  modalBackdrop.classList.add('hidden');
}

function openBuildModal() {
  modalTitle.textContent = '城堡演进对比（1级 → 5级）';
  modalContent.innerHTML = `
    <div class="modal-grid">
      <div class="glass-card">
        <span class="card-badge is-lv1">1级 · 起步空地</span>
        <div class="card-title">拓荒前哨</div>
        <div class="card-tags">
          <span class="mini-tag">石木扎根基座</span>
          <span class="mini-tag">初代白钛屋顶</span>
          <span class="mini-tag">青蓝小天线</span>
        </div>
        <button class="glass-action-btn" data-focus="lv1" type="button">拉近查看 1 级</button>
      </div>
      <div class="glass-card is-gold">
        <span class="card-badge">5级 · 终极形态</span>
        <div class="card-title">圣钛王城</div>
        <div class="card-tags">
          <span class="mini-tag">鎏金白钛堡垒</span>
          <span class="mini-tag">双浮空光环</span>
          <span class="mini-tag">流光能量光翼</span>
        </div>
        <button class="glass-action-btn" data-focus="lv5" type="button">拉近查看 5 级</button>
      </div>
    </div>
  `;
  modalContent.querySelectorAll('[data-focus]').forEach((el) => {
    el.addEventListener('click', () => {
      closeModal();
      switchCamera(el.dataset.focus, false);
    });
  });
  modalBackdrop.classList.remove('hidden');
}

function openHeroModal() {
  modalTitle.textContent = '立体英雄 · 波比动作演示';
  modalContent.innerHTML = `
    <div class="glass-card is-gold">
      <span class="card-badge">赛博重装骑士 · 肉盾突袭</span>
      <div class="card-title">圣钛铁锤骑士 · 波比</div>
      <div class="card-tags">
        <span class="mini-tag">全身 3D 骨骼模型</span>
        <span class="mini-tag">星钛圣锤</span>
        <span class="mini-tag">大招：圣钛裂地重锤</span>
      </div>
      <div class="action-row">
        <button class="glass-action-btn" data-act="idle" type="button">待机</button>
        <button class="glass-action-btn" data-act="run" type="button">奔跑</button>
        <button class="glass-action-btn" data-act="attack" type="button">挥锤普攻</button>
        <button class="glass-action-btn" data-act="ultimate" type="button">释放大招</button>
      </div>
    </div>
  `;
  modalContent.querySelectorAll('[data-act]').forEach((el) => {
    el.addEventListener('click', () => {
      const act = el.dataset.act;
      closeModal();
      triggerHeroPreview(act);
      switchCamera('combat', false);
    });
  });
  modalBackdrop.classList.remove('hidden');
}

function triggerHeroPreview(action) {
  if (action === 'attack' || action === 'ultimate') {
    sim.autoPlay = false;
    hero.mesh.position.copy(combatPos);
    faceTarget(hero.mesh, monster.mesh.position, 1, 20);
    hero.setMode(action);
  } else if (action === 'run') {
    sim.autoPlay = false;
    sim.manualRunAngle = Math.atan2(
      (hero.mesh.position.z - 6.0) / 1.75,
      (hero.mesh.position.x + 0.9) / 2.85,
    );
    hero.setMode('run');
  } else if (action === 'idle') {
    sim.autoPlay = false;
    hero.mesh.position.copy(combatPos);
    faceTarget(hero.mesh, monster.mesh.position, 1, 20);
    hero.setMode('idle');
  }
}

document.getElementById('btn-build').addEventListener('click', openBuildModal);
document.getElementById('btn-hero').addEventListener('click', openHeroModal);
document.getElementById('btn-attack').addEventListener('click', () => {
  closeModal();
  sim.autoPlay = true;
  hero.mesh.position.copy(combatPos);
  faceTarget(hero.mesh, monster.mesh.position, 1, 20);
  sim.phase = 'ultimate';
  sim.phaseTimer = 0;
  hero.setMode('ultimate');
  switchCamera('combat', false);
});

document.getElementById('btn-modal-close').addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modalBackdrop.classList.contains('hidden')) {
    closeModal();
  }
});

// 窗口尺寸自适应
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateOverlays();
});

// ================= 8. 主渲染循环与自动化验证接口 =================
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  updateSimulation(dt);
  renderer.render(scene, camera);
  sim.frameCount += 1;
}
requestAnimationFrame(animate);

// 暴露干净可控的调试/验图钩子（供自动化回归与多角度截图验证）
window.__DEMO__ = {
  setCamera(preset, instant = true) {
    switchCamera(preset, instant);
    renderer.render(scene, camera);
    updateOverlays();
  },
  getCameraPose() {
    return {
      pos: camera.position.toArray().map((n) => Number(n.toFixed(4))),
      target: controls.target.toArray().map((n) => Number(n.toFixed(4))),
    };
  },
  setHeroAction(action) {
    triggerHeroPreview(action);
  },
  setAutoPlay(flag) {
    sim.autoPlay = !!flag;
  },
  step(seconds = 0.1, stepDt = 1 / 60) {
    const steps = Math.max(1, Math.round(seconds / stepDt));
    for (let i = 0; i < steps; i++) {
      updateSimulation(stepDt);
    }
    renderer.render(scene, camera);
  },
  openModal(kind) {
    if (kind === 'build') openBuildModal();
    else if (kind === 'hero') openHeroModal();
    else closeModal();
  },
  getStatus() {
    const gl = renderer.getContext();
    return {
      ready: sim.frameCount > 0,
      frameCount: sim.frameCount,
      webglRenderer: gl ? gl.getParameter(gl.RENDERER) : null,
      treeCount: naturalWorld.treeCount,
      lv1Parts: lv1Outpost.partCount,
      lv5Parts: lv5Citadel.partCount,
      heroMode: hero.state.mode,
      heroPos: hero.mesh.position.toArray().map((n) => Number(n.toFixed(2))),
      monsterMode: monster.state.mode,
      monsterHp: monster.state.hp,
      activeVfx: vfx.getActiveCount(),
      modalOpen: !modalBackdrop.classList.contains('hidden'),
    };
  },
};
