import * as THREE from '../vendor/three.module.min.js';

/**
 * 为角色关键部件添加轻微卡通外描边，增强在晴天草地背景下的清晰辨识度
 */
function addToonOutline(mesh, outlineMat, thickness = 1.055) {
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}

/**
 * 启用节点树内所有实体的真实投射阴影与受影
 */
function enableShadows(root) {
  root.traverse((obj) => {
    if (obj.isMesh && obj.material && obj.material.side !== THREE.BackSide) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

/**
 * 创建角色脚下柔和地面接触阴影（增强落地实感，非棋子底座）
 */
function createContactShadow(radius = 0.95) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(18, 42, 22, 0.44)');
  g.addColorStop(0.6, 'rgba(18, 42, 22, 0.16)');
  g.addColorStop(1, 'rgba(18, 42, 22, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

/**
 * =====================================================================
 * 立体全身英雄：「圣钛铁锤骑士 · 波比」
 * 造型参考《金铲铲》赛博之城重装骑士辨识度：
 *   - 珠光白钛盔甲 + 鎏金护肩/冠饰 + 青蓝能量胸核
 *   - 灵动天青双马尾 + 立体绘制星眸面部 + 披风
 *   - 巨型「星钛圣锤」能量战锤 + 左臂六边形全息能量盾
 * 动作系统：待机 / 奔跑 / 挥锤普攻 / 跃空裂地大招
 * =====================================================================
 */
export function createHeroPoppy(materials) {
  const root = new THREE.Group();
  root.name = 'HeroPoppy';

  const contactShadow = createContactShadow(1.05);
  root.add(contactShadow);

  // 角色核心骨架根节点（用于整体跃起、呼吸、重心微倾）
  const rig = new THREE.Group();
  root.add(rig);

  const pelvis = new THREE.Group();
  pelvis.position.y = 0.96;
  rig.add(pelvis);

  // ---- 1. 下装裙甲与腰带 ----
  const hipArmor = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.34, 8), materials.whiteTitanium);
  addToonOutline(hipArmor, materials.toonOutline, 1.05);
  pelvis.add(hipArmor);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.12, 8), materials.royalGold);
  belt.position.y = 0.14;
  pelvis.add(belt);

  const beltBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), materials.cyanCore);
  beltBuckle.position.set(0, 0.14, 0.38);
  pelvis.add(beltBuckle);

  // 左右战裙侧甲片
  for (const sx of [-1, 1]) {
    const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.38), materials.whiteTitanium);
    tasset.position.set(sx * 0.44, -0.06, 0);
    tasset.rotation.z = sx * 0.24;
    pelvis.add(tasset);
  }

  // ---- 2. 上身白钛胸甲 + 鎏金肩甲 + 青蓝核心 + 英雄披风 ----
  const torso = new THREE.Group();
  torso.position.y = 0.22;
  pelvis.add(torso);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.68, 8), materials.whiteTitanium);
  chest.position.y = 0.34;
  addToonOutline(chest, materials.toonOutline, 1.05);
  torso.add(chest);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.065, 8, 16), materials.royalGold);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.y = 0.67;
  torso.add(collar);

  // 胸口青蓝圣钛能量核心 + 金框
  const chestFrame = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), materials.royalGold);
  chestFrame.scale.set(1.0, 1.15, 0.45);
  chestFrame.position.set(0, 0.42, 0.37);
  torso.add(chestFrame);

  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), materials.cyanCore);
  chestCore.scale.set(0.95, 1.12, 0.5);
  chestCore.position.set(0, 0.42, 0.42);
  torso.add(chestCore);

  // 飘逸骑士青金披风
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.64, -0.32);
  const capeGeo = new THREE.PlaneGeometry(0.92, 1.15, 6, 8);
  capeGeo.translate(0, -0.58, 0);
  const cp = capeGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const cy = cp.getY(i);
    const t = -cy / 1.15;
    cp.setX(i, cp.getX(i) * (0.74 + t * 0.55));
    cp.setZ(i, -t * 0.26 - t * t * 0.12);
  }
  capeGeo.computeVertexNormals();
  const capeMesh = new THREE.Mesh(capeGeo, materials.heroCape);
  capePivot.add(capeMesh);
  const capeBasePos = capeGeo.attributes.position.array.slice();
  // 披风底缘金边条（随布料底部柔顺起伏）
  const capeHem = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.05), materials.royalGold);
  capeHem.position.set(0, -1.12, -0.36);
  capePivot.add(capeHem);
  torso.add(capePivot);

  // ---- 3. 头部 + 立体绘制星眸面庞 + 赛博骑士皇冠护额 + 双马尾 ----
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.78, 0);
  torso.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.2, 8), materials.heroSkin);
  neck.position.y = 0.02;
  headGroup.add(neck);

  // 头部球体（旋转 -PI/2 使面部贴图正对 +Z 前方）
  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.45, 22, 18), materials.heroFace);
  headSphere.position.y = 0.42;
  headSphere.rotation.y = -Math.PI / 2;
  addToonOutline(headSphere, materials.toonOutline, 1.045);
  headGroup.add(headSphere);

  // 蓬松天青色顶发与前额刘海
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.475, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    materials.heroHair,
  );
  hairCap.position.set(0, 0.44, -0.03);
  hairCap.rotation.x = -0.18;
  addToonOutline(hairCap, materials.toonOutline, 1.04);
  headGroup.add(hairCap);

  // 额前几缕灵动立体刘海
  for (const [bx, bz, rz, sx] of [
    [-0.18, 0.39, 0.28, 0.14],
    [0.0, 0.43, 0.0, 0.16],
    [0.19, 0.38, -0.3, 0.14],
  ]) {
    const bang = new THREE.Mesh(new THREE.ConeGeometry(sx, 0.32, 6), materials.heroHair);
    bang.position.set(bx, 0.63, bz);
    bang.rotation.x = Math.PI + 0.32;
    bang.rotation.z = rz;
    headGroup.add(bang);
  }

  // 赛博白钛鎏金王冠额饰（紧贴前额发际线，干净利落）
  const tiara = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.048, 8, 20, Math.PI * 0.88), materials.royalGold);
  tiara.position.set(0, 0.65, 0.08);
  tiara.rotation.x = Math.PI * 0.35;
  tiara.rotation.z = Math.PI * 0.06;
  headGroup.add(tiara);

  const tiaraGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), materials.cyanCore);
  tiaraGem.position.set(0, 0.74, 0.43);
  headGroup.add(tiaraGem);

  for (const sx of [-1, 1]) {
    const earFin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 6), materials.whiteTitanium);
    earFin.rotation.z = Math.PI * 0.5;
    earFin.position.set(sx * 0.45, 0.48, -0.02);
    headGroup.add(earFin);
    const earGlow = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), materials.cyanCore);
    earGlow.position.set(sx * 0.50, 0.48, -0.02);
    headGroup.add(earGlow);
  }

  // 左右灵动多节双马尾（波比最高辨识度剪影标志！）
  const pigtails = [];
  for (const sx of [-1, 1]) {
    const tiePivot = new THREE.Group();
    tiePivot.position.set(sx * 0.44, 0.62, -0.14);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 14), materials.royalGold);
    ring.rotation.y = Math.PI * 0.5;
    tiePivot.add(ring);

    // 上段蓬松马尾
    const seg1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), materials.heroHair);
    seg1.scale.set(0.95, 1.42, 0.95);
    seg1.position.set(sx * 0.18, -0.16, -0.12);
    seg1.rotation.z = sx * 0.48;
    addToonOutline(seg1, materials.toonOutline, 1.06);
    tiePivot.add(seg1);

    // 下段微卷发梢
    const seg2 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 10), materials.heroHair);
    seg2.position.set(sx * 0.34, -0.56, -0.22);
    seg2.rotation.x = Math.PI - 0.18;
    seg2.rotation.z = -sx * 0.28;
    addToonOutline(seg2, materials.toonOutline, 1.06);
    tiePivot.add(seg2);

    headGroup.add(tiePivot);
    pigtails.push({ pivot: tiePivot, side: sx });
  }

  // ---- 4. 左臂（鎏金护肩 + 白钛臂甲 + 全息六边形能量小圆盾） ----
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(-0.52, 0.58, 0);
  torso.add(leftShoulder);

  const lPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), materials.whiteTitanium);
  lPauldron.scale.set(1.15, 0.85, 1.05);
  addToonOutline(lPauldron, materials.toonOutline, 1.06);
  leftShoulder.add(lPauldron);
  const lPauldronTrim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 16), materials.royalGold);
  lPauldronTrim.rotation.x = Math.PI * 0.5;
  lPauldronTrim.position.y = -0.06;
  leftShoulder.add(lPauldronTrim);

  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.38, 8), materials.heroSuit);
  lUpper.position.y = -0.22;
  leftShoulder.add(lUpper);

  const leftElbow = new THREE.Group();
  leftElbow.position.y = -0.4;
  leftShoulder.add(leftElbow);

  const lGauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.36, 8), materials.whiteTitanium);
  lGauntlet.position.y = -0.18;
  leftElbow.add(lGauntlet);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), materials.royalGold);
  lHand.position.y = -0.38;
  leftElbow.add(lHand);

  // 全息六边形赛博护盾（装备于左前臂外侧）
  const buckler = new THREE.Group();
  buckler.position.set(-0.18, -0.22, 0.12);
  buckler.rotation.y = -Math.PI * 0.42;
  const shieldRim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 6), materials.royalGold);
  shieldRim.rotation.x = Math.PI * 0.5;
  buckler.add(shieldRim);
  const shieldCore = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.09, 6), materials.cyanGlass);
  shieldCore.rotation.x = Math.PI * 0.5;
  buckler.add(shieldCore);
  const shieldGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), materials.cyanCore);
  shieldGem.position.z = 0.06;
  buckler.add(shieldGem);
  leftElbow.add(buckler);

  // ---- 5. 右臂 + 巨型「星钛圣锤」赛博战锤 ----
  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(0.52, 0.58, 0);
  torso.add(rightShoulder);

  const rPauldron = lPauldron.clone();
  rightShoulder.add(rPauldron);
  const rPauldronTrim = lPauldronTrim.clone();
  rightShoulder.add(rPauldronTrim);

  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.38, 8), materials.heroSuit);
  rUpper.position.y = -0.22;
  rightShoulder.add(rUpper);

  const rightElbow = new THREE.Group();
  rightElbow.position.y = -0.4;
  rightShoulder.add(rightElbow);

  const rGauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.36, 8), materials.whiteTitanium);
  rGauntlet.position.y = -0.18;
  rightElbow.add(rGauntlet);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), materials.royalGold);
  rHand.position.y = -0.38;
  rightElbow.add(rHand);

  // 巨型「星钛圣锤」（手柄 + 八角白钛重锤头 + 鎏金翼护 + 青蓝等离子冲击面）
  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0, -0.36, 0.08);
  hammerPivot.rotation.x = Math.PI * 0.42;

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.25, 8), materials.silverTitanium);
  shaft.position.y = 0.65;
  hammerPivot.add(shaft);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), materials.royalGold);
  pommel.position.y = -0.48;
  hammerPivot.add(pommel);

  const neckRing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.24, 8), materials.royalGold);
  neckRing.position.y = 1.48;
  hammerPivot.add(neckRing);

  // 霸气重装白钛锤头
  const hammerHead = new THREE.Group();
  hammerHead.position.set(0, 1.82, 0);

  const headCore = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 8), materials.whiteTitanium);
  headCore.rotation.x = Math.PI * 0.5;
  addToonOutline(headCore, materials.toonOutline, 1.05);
  hammerHead.add(headCore);

  // 前后鎏金重击环 + 青蓝等离子重击核心面
  for (const sz of [-1, 1]) {
    const faceRing = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.44, 0.18, 8), materials.royalGold);
    faceRing.rotation.x = Math.PI * 0.5;
    faceRing.position.z = sz * 0.52;
    hammerHead.add(faceRing);

    const plasmaFace = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 8), materials.cyanCore);
    plasmaFace.rotation.x = Math.PI * 0.5;
    plasmaFace.position.z = sz * 0.61;
    hammerHead.add(plasmaFace);
  }
  // 锤头两侧鎏金翼刃
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.72), materials.royalGold);
    wing.position.set(sx * 0.44, 0.06, 0);
    wing.rotation.z = -sx * 0.22;
    hammerHead.add(wing);
  }
  // 锤顶青蓝过载晶棱
  const hammerCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), materials.cyanCore);
  hammerCrest.scale.set(0.75, 1.35, 1.25);
  hammerCrest.position.set(0, 0.46, 0);
  hammerHead.add(hammerCrest);

  // 大招充能时的锤头圣光球（默认隐藏）
  const hammerOverdrive = new THREE.Mesh(
    new THREE.SphereGeometry(0.86, 16, 12),
    new THREE.MeshBasicMaterial({
      color: '#4ef4ff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  hammerHead.add(hammerOverdrive);

  hammerPivot.add(hammerHead);
  rightElbow.add(hammerPivot);

  // ---- 6. 双腿与白钛鎏金重装骑士战靴 ----
  function buildLeg(sx) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.22, -0.06, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.44, 8), materials.heroSuit);
    thigh.position.y = -0.22;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);

    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), materials.royalGold);
    kneePad.position.set(0, 0, 0.1);
    knee.add(kneePad);

    const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.44, 8), materials.whiteTitanium);
    greave.position.y = -0.22;
    addToonOutline(greave, materials.toonOutline, 1.06);
    knee.add(greave);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.19, 0.42), materials.whiteTitanium);
    boot.position.set(0, -0.44, 0.08);
    knee.add(boot);

    const bootToe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.16), materials.royalGold);
    bootToe.position.set(0, -0.46, 0.24);
    knee.add(bootToe);

    return { hip, knee };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  pelvis.add(leftLeg.hip, rightLeg.hip);

  enableShadows(rig);

  // ---- 动画状态机（支持平滑切换待机 / 奔跑 / 挥锤普攻 / 跃空裂地大招） ----
  const state = {
    mode: 'idle', // 'idle' | 'run' | 'attack' | 'ultimate'
    timer: 0,
    runCycle: 0,
    hitFired: false,
    ultChargeFired: false,
    ultImpactFired: false,
  };

  function setMode(nextMode) {
    if (state.mode === nextMode && (nextMode === 'idle' || nextMode === 'run')) return;
    state.mode = nextMode;
    state.timer = 0;
    state.hitFired = false;
    state.ultChargeFired = false;
    state.ultImpactFired = false;
  }

  function getHammerTipWorldPos(outVec = new THREE.Vector3()) {
    hammerHead.getWorldPosition(outVec);
    return outVec;
  }

  function update(elapsed, dt, callbacks = {}) {
    state.timer += dt;

    // 默认复位值
    let pelY = 0.96;
    let pelRotX = 0;
    let torsoRotX = 0;
    let torsoRotY = 0;
    let headRotX = 0;
    let headRotY = 0;
    let lShX = -0.25, lShZ = -0.22, lElX = -0.55;
    let rShX = -0.32, rShZ = 0.25, rElX = -0.45;
    let hamRotX = Math.PI * 0.42, hamRotZ = 0;
    let lHipX = 0, lKneeX = 0, rHipX = 0, rKneeX = 0;
    let capePitch = 0.16 + Math.sin(elapsed * 2.8) * 0.06;
    let overdriveAlpha = 0;

    if (state.mode === 'idle') {
      const b = Math.sin(elapsed * 3.1);
      pelY = 0.96 + b * 0.04;
      torsoRotX = 0.04 + b * 0.025;
      torsoRotY = Math.sin(elapsed * 1.6) * 0.08;
      headRotY = -torsoRotY * 0.5;
      lShX = -0.35 + b * 0.06;
      lShZ = -0.28;
      lElX = -0.68;
      rShX = -0.38 - b * 0.05;
      rShZ = 0.34;
      rElX = -0.55;
      hamRotX = 1.25 + b * 0.06;
      hamRotZ = -0.18;
      lHipX = -0.06;
      rHipX = 0.08;
      lKneeX = 0.12;
      rKneeX = 0.12;
    } else if (state.mode === 'run') {
      state.runCycle += dt * 10.8;
      const c = state.runCycle;
      const s = Math.sin(c);
      const bounce = Math.abs(Math.cos(c));

      pelY = 0.94 + bounce * 0.16;
      pelRotX = 0.18;
      torsoRotX = 0.2;
      torsoRotY = s * 0.22;
      headRotX = -0.22;

      // 交替大步奔跑腿部曲线
      lHipX = s * 0.85;
      lKneeX = Math.max(0.12, -Math.cos(c) * 0.92 + 0.38);
      rHipX = -s * 0.85;
      rKneeX = Math.max(0.12, Math.cos(c) * 0.92 + 0.38);

      // 左盾牌臂前摆、右战锤臂后蓄势摆动
      lShX = -s * 0.72 - 0.35;
      lShZ = -0.24;
      lElX = -0.82;
      rShX = s * 0.45 + 0.32;
      rShZ = 0.42;
      rElX = -0.58;
      hamRotX = 1.68;
      hamRotZ = -0.35;
      capePitch = 0.42 + Math.sin(c * 2) * 0.08;
    } else if (state.mode === 'attack') {
      const dur = 0.74;
      const p = Math.min(1, state.timer / dur);

      if (p < 0.34) {
        // 蓄力后仰高举圣锤
        const k = p / 0.34;
        const ease = k * k;
        pelY = 0.96 - ease * 0.12;
        torsoRotX = -0.14 * ease;
        torsoRotY = -0.78 * ease;
        rShX = -0.38 - ease * 2.15;
        rShZ = 0.34 + ease * 0.42;
        rElX = -0.55 - ease * 0.45;
        lShX = -0.52;
        lElX = -0.88;
        hamRotX = 1.25 - ease * 0.45;
        lHipX = -0.24 * ease;
        rHipX = 0.26 * ease;
        lKneeX = 0.32 * ease;
        rKneeX = 0.32 * ease;
      } else if (p < 0.62) {
        // 爆发顺劈横扫重砸！
        const k = (p - 0.34) / 0.28;
        const ease = 1 - Math.pow(1 - k, 3);
        pelY = 0.84 + Math.sin(k * Math.PI) * 0.18;
        torsoRotX = THREE.MathUtils.lerp(-0.14, 0.36, ease);
        torsoRotY = THREE.MathUtils.lerp(-0.78, 0.86, ease);
        rShX = THREE.MathUtils.lerp(-2.53, 0.28, ease);
        rShZ = THREE.MathUtils.lerp(0.76, -0.32, ease);
        rElX = THREE.MathUtils.lerp(-1.0, -0.18, ease);
        lShX = 0.38 * ease;
        lElX = -0.5;
        hamRotX = THREE.MathUtils.lerp(0.8, 1.92, ease);
        capePitch = 0.44;
        overdriveAlpha = 0.38;

        if (!state.hitFired && p >= 0.46) {
          state.hitFired = true;
          callbacks.onAttackHit?.(getHammerTipWorldPos());
        }
      } else {
        // 顺滑收招回位
        const k = (p - 0.62) / 0.38;
        const ease = 1 - Math.pow(1 - k, 2);
        pelY = THREE.MathUtils.lerp(0.88, 0.96, ease);
        torsoRotX = THREE.MathUtils.lerp(0.36, 0.04, ease);
        torsoRotY = THREE.MathUtils.lerp(0.86, 0, ease);
        rShX = THREE.MathUtils.lerp(0.28, -0.38, ease);
        rShZ = THREE.MathUtils.lerp(-0.32, 0.34, ease);
        rElX = THREE.MathUtils.lerp(-0.18, -0.55, ease);
        hamRotX = THREE.MathUtils.lerp(1.92, 1.25, ease);
      }

      if (p >= 1) {
        callbacks.onActionDone?.('attack');
      }
    } else if (state.mode === 'ultimate') {
      const dur = 1.48;
      const p = Math.min(1, state.timer / dur);

      if (p < 0.28) {
        // 阶段一：深蹲蓄能，战锤圣光暴涨！
        const k = p / 0.28;
        if (!state.ultChargeFired) {
          state.ultChargeFired = true;
          callbacks.onUltCharge?.(root.position.clone());
        }
        pelY = 0.96 - k * 0.26;
        torsoRotX = 0.28 * k;
        lHipX = -0.55 * k;
        rHipX = -0.45 * k;
        lKneeX = 0.95 * k;
        rKneeX = 0.85 * k;
        rShX = -0.4 - k * 2.4;
        rShZ = 0.22;
        lShX = -0.4 - k * 1.9;
        lShZ = -0.3;
        overdriveAlpha = 0.25 + k * 0.65;
        capePitch = 0.34;
      } else if (p < 0.58) {
        // 阶段二：腾空跃起 2.8 米，双手过顶蓄满「圣钛裂地重锤」！
        const k = (p - 0.28) / 0.3;
        const jumpArc = Math.sin(k * Math.PI);
        pelY = 0.7 + jumpArc * 2.85;
        torsoRotX = -0.32 * Math.sin(k * Math.PI);
        rShX = -2.85;
        lShX = -2.35;
        rElX = -0.35;
        lElX = -0.45;
        hamRotX = 0.72;
        lHipX = -0.48 * jumpArc;
        rHipX = 0.32 * jumpArc;
        lKneeX = 0.82 * jumpArc;
        rKneeX = 0.45 * jumpArc;
        overdriveAlpha = 0.92;
        capePitch = 0.52;
      } else if (p < 0.7) {
        // 阶段三：流星坠地裂地重砸！（抬首凝视目标，战锤凌厉砸落正前方）
        const k = (p - 0.58) / 0.12;
        pelY = THREE.MathUtils.lerp(1.65, 0.82, k);
        torsoRotX = THREE.MathUtils.lerp(-0.15, 0.36, k);
        headRotX = -0.28 * k;
        rShX = THREE.MathUtils.lerp(-2.85, -0.35, k);
        rShZ = 0.32;
        lShX = THREE.MathUtils.lerp(-2.35, -0.45, k);
        lShZ = -0.35;
        rElX = -0.25;
        hamRotX = THREE.MathUtils.lerp(0.72, 1.55, k);
        lHipX = -0.48 * k;
        lKneeX = 0.82 * k;
        rHipX = 0.28 * k;
        rKneeX = 0.55 * k;
        overdriveAlpha = 0.75;
        capePitch = 0.42;

        if (!state.ultImpactFired && p >= 0.63) {
          state.ultImpactFired = true;
          callbacks.onUltImpact?.(getHammerTipWorldPos());
        }
      } else {
        // 阶段四：霸气震地定格后帅气起身
        const k = (p - 0.7) / 0.3;
        const hold = Math.max(0, (k - 0.35) / 0.65);
        pelY = THREE.MathUtils.lerp(0.82, 0.96, hold);
        torsoRotX = THREE.MathUtils.lerp(0.36, 0.04, hold);
        headRotX = THREE.MathUtils.lerp(-0.28, 0, hold);
        rShX = THREE.MathUtils.lerp(-0.35, -0.38, hold);
        lShX = THREE.MathUtils.lerp(-0.45, -0.35, hold);
        hamRotX = THREE.MathUtils.lerp(1.55, 1.25, hold);
        lHipX = THREE.MathUtils.lerp(-0.48, -0.06, hold);
        lKneeX = THREE.MathUtils.lerp(0.82, 0.12, hold);
        rHipX = THREE.MathUtils.lerp(0.28, 0.08, hold);
        rKneeX = THREE.MathUtils.lerp(0.55, 0.12, hold);
        overdriveAlpha = (1 - k) * 0.55;
        capePitch = THREE.MathUtils.lerp(0.42, 0.18, hold);
      }

      if (p >= 1) {
        callbacks.onActionDone?.('ultimate');
      }
    }

    // 应用骨骼姿态
    pelvis.position.y = pelY;
    pelvis.rotation.x = pelRotX;
    torso.rotation.x = torsoRotX;
    torso.rotation.y = torsoRotY;
    headGroup.rotation.x = headRotX;
    headGroup.rotation.y = headRotY;

    leftShoulder.rotation.set(lShX, 0, lShZ);
    leftElbow.rotation.x = lElX;
    rightShoulder.rotation.set(rShX, 0, rShZ);
    rightElbow.rotation.x = rElX;
    hammerPivot.rotation.set(hamRotX, 0, hamRotZ);

    leftLeg.hip.rotation.x = lHipX;
    leftLeg.knee.rotation.x = lKneeX;
    rightLeg.hip.rotation.x = rHipX;
    rightLeg.knee.rotation.x = rKneeX;

    // 脚下接触阴影随离地高度柔和缩放淡化
    const airRatio = Math.max(0, (pelY - 0.96) / 3.0);
    contactShadow.scale.setScalar(1 - airRatio * 0.35);
    contactShadow.material.opacity = 1 - airRatio * 0.55;

    // 披风柔顺布料波浪与双马尾动力学飘动（杜绝硬板直立）
    capePivot.rotation.x = capePitch;
    const capeWaveAmp = state.mode === 'run' || state.mode === 'ultimate' ? 0.14 : 0.06;
    const capeWaveSpd = state.mode === 'run' ? 9.5 : 4.2;
    const capePosAttr = capeGeo.attributes.position;
    for (let i = 0; i < capePosAttr.count; i++) {
      const bx = capeBasePos[i * 3];
      const by = capeBasePos[i * 3 + 1];
      const bz = capeBasePos[i * 3 + 2];
      const t = Math.min(1, Math.max(0, -by / 1.15));
      const flutter = Math.sin(elapsed * capeWaveSpd - t * 4.2 + bx * 2.5) * capeWaveAmp * t;
      capePosAttr.setZ(i, bz + flutter);
    }
    capePosAttr.needsUpdate = true;
    capeHem.position.z = -0.36 + Math.sin(elapsed * capeWaveSpd - 4.2) * capeWaveAmp;
    const speedBoost = state.mode === 'run' ? 2.4 : 1.0;
    for (const pt of pigtails) {
      pt.pivot.rotation.z = pt.side * (0.12 + Math.sin(elapsed * 3.8 * speedBoost + pt.side) * 0.12);
      pt.pivot.rotation.x = (state.mode === 'run' ? 0.52 : 0.1) + Math.cos(elapsed * 3.2 * speedBoost) * 0.08;
    }

    // 锤头圣光脉冲
    hammerOverdrive.material.opacity = overdriveAlpha;
    hammerOverdrive.scale.setScalar(0.92 + Math.sin(elapsed * 18) * 0.12);
    shieldCore.rotation.z = elapsed * 1.2;
  }

  return {
    mesh: root,
    state,
    setMode,
    getHammerTipWorldPos,
    update,
  };
}

/**
 * =====================================================================
 * 守城怪：「晶岩守城巨像」
 * 造型：苔藓玄武岩厚重身躯 + 胸口脉动紫晶魔核 + 肩背锐利晶簇 + 巨型岩拳
 * 动作：威慑待机 / 重拳砸地 / 受击白闪后仰 / 大招重创硬直
 * =====================================================================
 */
export function createGuardianMonster(materials) {
  const root = new THREE.Group();
  root.name = 'GuardianMonster';

  const contactShadow = createContactShadow(1.65);
  root.add(contactShadow);

  const rig = new THREE.Group();
  root.add(rig);

  // 为受击闪白单独克隆一份石躯材质，避免影响场景其他石头
  const bodyMat = materials.monsterRock.clone();
  const crystalMat = materials.monsterCrystal.clone();

  const pelvis = new THREE.Group();
  pelvis.position.y = 1.12;
  rig.add(pelvis);

  const waist = new THREE.Mesh(new THREE.IcosahedronGeometry(0.68, 1), bodyMat);
  waist.scale.set(1.25, 0.72, 0.95);
  addToonOutline(waist, materials.toonOutline, 1.03);
  pelvis.add(waist);

  // ---- 魁梧巨岩躯干 + 胸口紫晶核 + 肩背晶刺 ----
  const torso = new THREE.Group();
  torso.position.y = 0.46;
  pelvis.add(torso);

  const upperBody = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 1), bodyMat);
  upperBody.position.y = 0.82;
  upperBody.scale.set(1.26, 1.02, 0.92);
  addToonOutline(upperBody, materials.toonOutline, 1.028);
  torso.add(upperBody);

  // 肩头自然绿藓护层（与森林环境统一）
  const mossCap = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
    materials.monsterMoss,
  );
  mossCap.position.set(0, 1.15, -0.05);
  mossCap.scale.set(1.25, 0.65, 0.92);
  torso.add(mossCap);

  // 胸口脉动腐化紫晶核心
  const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), crystalMat);
  coreCrystal.scale.set(0.92, 1.28, 0.72);
  coreCrystal.position.set(0, 0.82, 0.82);
  torso.add(coreCrystal);

  // 背部与双肩簇生尖锐紫水晶群
  const crystalSpikes = [];
  const spikeDefs = [
    [-0.95, 1.55, -0.1, 0.24, 0.95, 0.45, 0.15],
    [0.95, 1.55, -0.1, 0.24, 0.95, -0.45, 0.15],
    [-0.45, 1.72, -0.45, 0.22, 1.12, 0.22, -0.35],
    [0.45, 1.72, -0.45, 0.22, 1.12, -0.22, -0.35],
    [0.0, 1.86, -0.58, 0.28, 1.28, 0, -0.42],
  ];
  for (const [x, y, z, r, h, rz, rx] of spikeDefs) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), crystalMat);
    sp.position.set(x, y, z);
    sp.rotation.set(rx, 0, rz);
    torso.add(sp);
    crystalSpikes.push(sp);
  }

  // ---- 符文石魔头颅 + 炽亮琥珀双目 ----
  const head = new THREE.Group();
  head.position.set(0, 1.55, 0.48);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.84), bodyMat);
  addToonOutline(skull, materials.toonOutline, 1.032);
  head.add(skull);

  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.22, 0.34), bodyMat);
  brow.position.set(0, 0.2, 0.34);
  head.add(brow);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.12), materials.monsterEye);
    eye.position.set(sx * 0.22, 0.04, 0.42);
    eye.rotation.z = -sx * 0.18;
    head.add(eye);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.54, 5), crystalMat);
    horn.position.set(sx * 0.42, 0.46, 0.02);
    horn.rotation.z = -sx * 0.48;
    head.add(horn);
  }

  // ---- 巨型重岩双臂与晶刺重拳 ----
  function buildArm(sx) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 1.48, 1.22, 0.05);

    const boulderSh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 1), bodyMat);
    addToonOutline(boulderSh, materials.toonOutline, 1.03);
    shoulder.add(boulderSh);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.88, 7), bodyMat);
    upper.position.y = -0.52;
    shoulder.add(upper);

    const forearm = new THREE.Group();
    forearm.position.y = -0.95;
    shoulder.add(forearm);

    const fist = new THREE.Mesh(new THREE.IcosahedronGeometry(0.54, 1), bodyMat);
    fist.position.y = -0.44;
    fist.scale.set(0.96, 1.12, 0.98);
    addToonOutline(fist, materials.toonOutline, 1.026);
    forearm.add(fist);

    // 拳面嵌紫晶破甲刺
    for (const k of [-0.22, 0.22]) {
      const kn = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), crystalMat);
      kn.position.set(k, -0.78, 0.32);
      forearm.add(kn);
    }

    return { shoulder, forearm };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torso.add(leftArm.shoulder, rightArm.shoulder);

  // ---- 巨岩柱状双腿 ----
  function buildLeg(sx) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.56, -0.1, 0);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.95, 8), bodyMat);
    leg.position.y = -0.45;
    addToonOutline(leg, materials.toonOutline, 1.032);
    hip.add(leg);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.3, 0.92), bodyMat);
    foot.position.set(0, -0.92, 0.14);
    hip.add(foot);

    return hip;
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  pelvis.add(leftLeg, rightLeg);

  enableShadows(rig);

  // ---- 守城怪状态机与受击反馈 ----
  const state = {
    mode: 'idle', // 'idle' | 'attack' | 'hit' | 'stagger'
    timer: 0,
    hitFlash: 0,
    hp: 100,
    maxHp: 100,
    slamFired: false,
  };

  function triggerHit(damage = 14, heavy = false) {
    state.hitFlash = 1.0;
    state.hp = Math.max(8, state.hp - damage);
    if (state.hp <= 12) state.hp = state.maxHp; // 视觉样板自动回满循环演示
    state.mode = heavy ? 'stagger' : 'hit';
    state.timer = 0;
  }

  function triggerAttack() {
    if (state.mode === 'stagger') return;
    state.mode = 'attack';
    state.timer = 0;
    state.slamFired = false;
  }

  function update(elapsed, dt, callbacks = {}) {
    state.timer += dt;

    // 紫晶魔核脉动
    const pulse = 1.0 + Math.sin(elapsed * 3.6) * 0.1;
    coreCrystal.scale.set(0.92 * pulse, 1.28 * pulse, 0.72 * pulse);

    // 受击白闪衰减
    if (state.hitFlash > 0) {
      state.hitFlash = Math.max(0, state.hitFlash - dt * 4.5);
      bodyMat.emissive.setRGB(state.hitFlash * 0.55, state.hitFlash * 0.85, state.hitFlash * 0.95);
      crystalMat.emissiveIntensity = 1.35 + state.hitFlash * 1.6;
    } else {
      bodyMat.emissive.setRGB(0, 0, 0);
      crystalMat.emissiveIntensity = 1.25 + Math.sin(elapsed * 3.6) * 0.25;
    }

    let pelY = 1.12;
    let torsoRotX = 0.08;
    let torsoRotY = 0;
    let lArmX = -0.22, lArmZ = -0.18;
    let rArmX = -0.22, rArmZ = 0.18;
    let lForeX = -0.35, rForeX = -0.35;

    if (state.mode === 'idle') {
      const b = Math.sin(elapsed * 2.2);
      pelY = 1.12 + b * 0.05;
      torsoRotX = 0.1 + b * 0.04;
      torsoRotY = Math.sin(elapsed * 1.1) * 0.08;
      lArmX = -0.25 + b * 0.1;
      rArmX = -0.25 - b * 0.1;
      lArmZ = -0.2 - b * 0.05;
      rArmZ = 0.2 + b * 0.05;
    } else if (state.mode === 'hit') {
      const p = Math.min(1, state.timer / 0.34);
      const kick = Math.sin(p * Math.PI);
      torsoRotX = -0.32 * kick;
      torsoRotY = 0.24 * kick;
      lArmX = -0.65 * kick;
      rArmX = -0.52 * kick;
      pelY = 1.12 + kick * 0.08;
      if (p >= 1) state.mode = 'idle';
    } else if (state.mode === 'stagger') {
      const p = Math.min(1, state.timer / 0.88);
      const kick = Math.sin(p * Math.PI);
      torsoRotX = -0.34 * kick;
      torsoRotY = Math.sin(p * Math.PI * 3) * 0.14 * (1 - p);
      lArmX = -0.95 * kick;
      rArmX = -0.95 * kick;
      lArmZ = -0.58 * kick;
      rArmZ = 0.58 * kick;
      pelY = 1.12 - kick * 0.12;
      if (p >= 1) state.mode = 'idle';
    } else if (state.mode === 'attack') {
      const p = Math.min(1, state.timer / 1.05);
      if (p < 0.45) {
        const k = p / 0.45;
        torsoRotX = -0.26 * k;
        lArmX = -0.2 - k * 2.1;
        rArmX = -0.2 - k * 2.1;
        pelY = 1.12 + k * 0.16;
      } else if (p < 0.65) {
        const k = (p - 0.45) / 0.2;
        torsoRotX = THREE.MathUtils.lerp(-0.26, 0.48, k);
        lArmX = THREE.MathUtils.lerp(-2.3, 0.55, k);
        rArmX = THREE.MathUtils.lerp(-2.3, 0.55, k);
        if (!state.slamFired && p >= 0.56) {
          state.slamFired = true;
          callbacks.onMonsterSlam?.(root.position.clone());
        }
      } else {
        const k = (p - 0.65) / 0.35;
        torsoRotX = THREE.MathUtils.lerp(0.48, 0.08, k);
        lArmX = THREE.MathUtils.lerp(0.55, -0.22, k);
        rArmX = THREE.MathUtils.lerp(0.55, -0.22, k);
      }
      if (p >= 1) state.mode = 'idle';
    }

    pelvis.position.y = pelY;
    torso.rotation.x = torsoRotX;
    torso.rotation.y = torsoRotY;
    leftArm.shoulder.rotation.set(lArmX, 0, lArmZ);
    rightArm.shoulder.rotation.set(rArmX, 0, rArmZ);
    leftArm.forearm.rotation.x = lForeX;
    rightArm.forearm.rotation.x = rForeX;
  }

  return {
    mesh: root,
    state,
    triggerHit,
    triggerAttack,
    update,
  };
}
