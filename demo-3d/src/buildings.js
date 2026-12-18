import * as THREE from '../vendor/three.module.min.js';

/**
 * 在石台边缘铺设一圈自然扎根岩石，让建筑底座真正「长在草地里」
 */
function addGroundingRockRing(parent, radius, count, materials, scale = 1.0) {
  const rockGeo = new THREE.DodecahedronGeometry(0.45 * scale, 1);
  const rockMat = materials.naturalRock || materials.mossyStone;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (i % 2) * 0.14;
    const jitter = 0.92 + ((i * 37) % 10) * 0.02;
    const m = new THREE.Mesh(rockGeo, i % 3 === 0 ? materials.rockMossTop : rockMat);
    m.position.set(
      Math.cos(ang) * radius * jitter,
      0.12 * scale,
      Math.sin(ang) * radius * jitter,
    );
    m.scale.set(
      1.1 + ((i * 19) % 7) * 0.1,
      0.55 + ((i * 13) % 5) * 0.08,
      0.95 + ((i * 23) % 6) * 0.09,
    );
    m.rotation.set(0.15, ang, 0.1);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
  }
}

/**
 * =====================================================================
 * 1 级大本营：「拓荒前哨」
 * 结构特征：扎根石木地基 + 原木栅栏 + 简陋石木庇护所 + 初代白钛屋顶板 + 小型青蓝信号天线
 * =====================================================================
 */
export function createLv1Outpost(materials) {
  const root = new THREE.Group();
  root.name = 'Lv1Outpost';

  // 1. 底部粗糙石土扎根基座（外圈天然碎石边缘 + 顶部暖石铺地，杜绝生硬砖瓦感）
  const basePlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(3.05, 3.45, 0.48, 10),
    materials.naturalRock || materials.mossyStone,
  );
  basePlinth.position.y = 0.22;
  basePlinth.castShadow = true;
  basePlinth.receiveShadow = true;
  root.add(basePlinth);

  const baseDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(2.82, 2.86, 0.08, 10),
    materials.paverStone || materials.carvedStone,
  );
  baseDeck.position.y = 0.47;
  baseDeck.receiveShadow = true;
  root.add(baseDeck);
  addGroundingRockRing(root, 3.25, 14, materials, 0.92);

  // 入口暖石台阶
  for (let s = 0; s < 2; s++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(1.5 - s * 0.18, 0.18, 0.55),
      materials.paverStone || materials.carvedStone,
    );
    step.position.set(0, 0.12 + s * 0.16, 2.35 - s * 0.42);
    step.castShadow = true;
    step.receiveShadow = true;
    root.add(step);
  }

  // 2. 后半圈原木防御栅栏（含上下两道横绑原木围栏，环绕后侧与左右，正面石阶与木门敞亮通畅）
  const stakeGeo = new THREE.CylinderGeometry(0.11, 0.15, 1.35, 6);
  const stakeTipGeo = new THREE.ConeGeometry(0.11, 0.34, 6);
  const railPtsLow = [];
  const railPtsHigh = [];
  for (let i = 0; i < 11; i++) {
    const ang = -Math.PI * 0.08 + (i / 10) * Math.PI * 1.16;
    const r = 2.68;
    const px = Math.cos(ang) * r;
    const pz = -Math.sin(ang) * r;
    const stake = new THREE.Mesh(stakeGeo, i % 2 === 0 ? materials.timber : materials.darkTimber);
    const hVar = 0.92 + (i % 3) * 0.08;
    stake.scale.y = hVar;
    stake.position.set(px, 0.45 + 0.62 * hVar, pz);
    stake.castShadow = true;
    stake.receiveShadow = true;
    root.add(stake);

    const tip = new THREE.Mesh(stakeTipGeo, materials.timber);
    tip.position.set(px, 0.45 + 1.28 * hVar, pz);
    tip.castShadow = true;
    root.add(tip);

    railPtsLow.push(new THREE.Vector3(px * 0.96, 0.88, pz * 0.96));
    railPtsHigh.push(new THREE.Vector3(px * 0.96, 1.34, pz * 0.96));
  }
  for (const pts of [railPtsLow, railPtsHigh]) {
    const railCurve = new THREE.CatmullRomCurve3(pts);
    const railMesh = new THREE.Mesh(
      new THREE.TubeGeometry(railCurve, 24, 0.065, 6, false),
      materials.darkTimber,
    );
    railMesh.castShadow = true;
    root.add(railMesh);
  }

  // 3. 石木主营房（底座乱石砌墙 + 粗木角柱 + 初代铆接白钛合金斜顶）
  const stoneWall = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.45, 2.45), materials.mossyStone);
  stoneWall.position.set(0, 1.16, -0.1);
  stoneWall.castShadow = true;
  stoneWall.receiveShadow = true;
  root.add(stoneWall);

  // 4 根粗木承重角柱
  for (const sx of [-1.36, 1.36]) {
    for (const sz of [-1.3, 1.1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.72, 0.24), materials.darkTimber);
      post.position.set(sx, 1.28, sz);
      post.castShadow = true;
      root.add(post);
    }
  }

  // 上层原木横向挑梁
  const beamF = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.22, 0.26), materials.timber);
  beamF.position.set(0, 2.02, 1.12);
  beamF.castShadow = true;
  root.add(beamF);
  const beamB = beamF.clone();
  beamB.position.z = -1.32;
  root.add(beamB);

  // 双坡初代赛博白钛拼装屋顶（木梁承托 + 白钛合金护板 + 淡金压边）
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, 2.55, -0.1);
  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.16, 2.95), materials.whiteTitanium);
    slope.position.set(side * 0.82, 0.0, 0);
    slope.rotation.z = -side * 0.48;
    slope.castShadow = true;
    slope.receiveShadow = true;
    roofGroup.add(slope);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 3.02), materials.royalGold);
    trim.position.set(side * 1.64, -0.4, 0);
    trim.rotation.z = -side * 0.48;
    roofGroup.add(trim);
  }
  // 屋脊合金梁
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 3.06), materials.royalGold);
  ridge.position.set(0, 0.46, 0);
  ridge.castShadow = true;
  roofGroup.add(ridge);

  // 山墙三角形木封板
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.35, 0);
  gableShape.lineTo(1.35, 0);
  gableShape.lineTo(0, 0.72);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 2.36, bevelEnabled: false });
  gableGeo.translate(0, 0, -1.18);
  const gable = new THREE.Mesh(gableGeo, materials.timber);
  gable.position.set(0, -0.45, 0);
  gable.castShadow = true;
  roofGroup.add(gable);
  root.add(roofGroup);

  // 营房木拱门 + 暖光小营灯
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.32, 0.24), materials.darkTimber);
  doorFrame.position.set(0, 1.1, 1.14);
  root.add(doorFrame);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.12, 0.28), materials.timber);
  doorLeaf.position.set(0, 1.04, 1.16);
  root.add(doorLeaf);
  const doorPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.32), materials.royalGold);
  doorPlate.position.set(0, 1.12, 1.17);
  root.add(doorPlate);

  // 门旁暖灯挂架
  const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.15, 6), materials.darkTimber);
  lanternPost.position.set(0.95, 1.05, 1.55);
  root.add(lanternPost);
  const lanternOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), materials.warmBeacon);
  lanternOrb.position.set(0.95, 1.55, 1.62);
  root.add(lanternOrb);

  // 营地物资木箱 & 便携蓝能储罐
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.68), materials.timber);
  crate.position.set(-1.72, 0.75, 1.02);
  crate.rotation.y = 0.28;
  crate.castShadow = true;
  root.add(crate);

  const canisterBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.72, 10), materials.whiteTitanium);
  canisterBody.position.set(-1.68, 0.8, 0.22);
  canisterBody.castShadow = true;
  root.add(canisterBody);
  const canisterCore = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 10), materials.cyanCore);
  canisterCore.position.set(-1.68, 0.84, 0.22);
  root.add(canisterCore);

  // 4. 屋顶核心标志：小型青蓝信号天线（带缓转微型雷达碟与脉冲信标球）
  const antennaGroup = new THREE.Group();
  antennaGroup.position.set(0.55, 2.95, -0.35);

  const antMount = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.26, 8), materials.silverTitanium);
  antMount.castShadow = true;
  antennaGroup.add(antMount);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 1.78, 8), materials.whiteTitanium);
  mast.position.y = 0.92;
  mast.castShadow = true;
  antennaGroup.add(mast);

  // 金色信号环
  const sigRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 18), materials.royalGold);
  sigRing.position.y = 1.25;
  sigRing.rotation.x = Math.PI * 0.5;
  antennaGroup.add(sigRing);

  // 微型旋转雷达碟
  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 1.05, 0);
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
    materials.whiteTitanium,
  );
  dish.rotation.x = Math.PI * 0.68;
  dish.position.set(0, 0.06, 0.22);
  dish.castShadow = true;
  dishPivot.add(dish);
  const dishRim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.025, 8, 18), materials.royalGold);
  dishRim.position.set(0, 0.02, 0.32);
  dishRim.rotation.x = Math.PI * 0.18;
  dishPivot.add(dishRim);
  antennaGroup.add(dishPivot);

  // 天线顶端脉冲青蓝信标
  const beaconOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 1), materials.cyanCore);
  beaconOrb.position.y = 1.92;
  antennaGroup.add(beaconOrb);
  root.add(antennaGroup);

  // 营地小三角彩旗（置于前左营口侧，迎风飘扬清晰可见）
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.65, 6), materials.darkTimber);
  flagPole.position.set(-1.95, 1.78, 0.55);
  flagPole.castShadow = true;
  root.add(flagPole);

  const flagFinial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), materials.royalGold);
  flagFinial.position.set(-1.95, 3.12, 0.55);
  root.add(flagFinial);

  const flagGeo = new THREE.PlaneGeometry(1.02, 0.54, 8, 2);
  flagGeo.translate(0.51, 0, 0);
  const flagMesh = new THREE.Mesh(flagGeo, materials.flagCloth);
  flagMesh.position.set(-1.93, 2.82, 0.55);
  flagMesh.castShadow = true;
  root.add(flagMesh);
  const flagBasePos = flagGeo.attributes.position.array.slice();

  return {
    mesh: root,
    level: 1,
    partCount: root.children.length,
    update(elapsed) {
      dishPivot.rotation.y = elapsed * 1.15;
      beaconOrb.rotation.y = elapsed * 2.2;
      const pulse = 0.88 + 0.22 * Math.sin(elapsed * 3.4);
      beaconOrb.scale.setScalar(pulse);

      // 旗帜迎风波浪
      const fp = flagGeo.attributes.position;
      for (let i = 0; i < fp.count; i++) {
        const bx = flagBasePos[i * 3];
        const by = flagBasePos[i * 3 + 1];
        const wave = Math.sin(elapsed * 5.2 - bx * 4.5) * 0.12 * bx;
        fp.setZ(i, wave);
        fp.setY(i, by * (1 - bx * 0.35)); // 三角燕尾渐变
      }
      fp.needsUpdate = true;
    },
  };
}

/**
 * 构建 5 级圣钛王城专属：流光全息青金能量光翼（多片雕塑弧形羽刃 + 自定义能量流动 Shader）
 */
function createRadiantEnergyWings() {
  const wingsRoot = new THREE.Group();

  const wingUniforms = {
    uTime: { value: 0 },
  };

  const wingMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: wingUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        // 沿着羽翼根部(vUv.x=0)向外展翼尖(vUv.x=1)流动的圣辉能量波
        float flow = sin(vUv.x * 16.0 - uTime * 4.2 + vUv.y * 5.0) * 0.5 + 0.5;
        float vein = smoothstep(0.30, 0.50, 1.0 - abs(vUv.y - 0.5) * 2.0);
        float rib = pow(sin(vUv.x * 22.0 - uTime * 3.0) * 0.5 + 0.5, 3.0) * 0.32;

        // 根部高亮天青 → 中段饱满电光青蓝 → 翼尖华贵鎏金（在晴空下色彩层次清晰不泛白）
        vec3 colCore = vec3(0.45, 0.96, 1.0);
        vec3 colCyan = vec3(0.02, 0.72, 0.98);
        vec3 colGold = vec3(0.98, 0.72, 0.14);

        vec3 col = mix(colCore, colCyan, smoothstep(0.0, 0.48, vUv.x));
        col = mix(col, colGold, smoothstep(0.56, 0.96, vUv.x));
        col += vec3(0.28, 0.85, 1.0) * (flow * 0.22 + rib);

        // 柔滑羽刃轮廓衰减
        float edgeY = smoothstep(0.0, 0.20, vUv.y) * smoothstep(1.0, 0.80, vUv.y);
        float edgeX = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
        float alpha = edgeX * edgeY * (0.72 + 0.22 * vein + 0.1 * flow);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // 雕塑化弧形羽刃生成器（每侧 6 根优雅交错展开的宏伟能量光羽 + 鎏金羽脊）
  function buildWingSide(side) {
    const sideGroup = new THREE.Group();
    const feathers = [
      { len: 6.2, wid: 1.24, y: 1.85, rotZ: 0.44, rotY: -0.22, bend: 1.15 },
      { len: 5.55, wid: 1.12, y: 1.25, rotZ: 0.24, rotY: -0.19, bend: 0.96 },
      { len: 4.85, wid: 1.0, y: 0.72, rotZ: 0.05, rotY: -0.16, bend: 0.78 },
      { len: 4.1, wid: 0.88, y: 0.22, rotZ: -0.12, rotY: -0.13, bend: 0.62 },
      { len: 3.3, wid: 0.76, y: -0.25, rotZ: -0.28, rotY: -0.1, bend: 0.46 },
      { len: 2.45, wid: 0.64, y: -0.68, rotZ: -0.44, rotY: -0.07, bend: 0.32 },
    ];

    for (const f of feathers) {
      const geo = new THREE.PlaneGeometry(f.len, f.wid, 14, 4);
      geo.translate(f.len * 0.5, 0, 0);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const ly = pos.getY(i);
        const t = THREE.MathUtils.clamp(lx / f.len, 0, 1);
        // 锋锐流线羽刃收尖 + 向后上方优雅弧翘
        const taper = Math.sin(Math.pow(t, 0.65) * Math.PI);
        const sweptY = ly * Math.max(0.08, taper) + Math.pow(t, 1.7) * f.bend;
        const sweptZ = -Math.pow(t, 1.5) * 0.85;
        pos.setXYZ(i, lx * side, sweptY, sweptZ);
      }
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, wingMat);
      mesh.position.set(side * 0.75, f.y, -0.3);
      mesh.rotation.z = side * f.rotZ;
      mesh.rotation.y = side * f.rotY;
      mesh.renderOrder = 4;
      sideGroup.add(mesh);
    }
    return sideGroup;
  }

  const leftWing = buildWingSide(-1);
  const rightWing = buildWingSide(1);
  wingsRoot.add(leftWing, rightWing);

  return { wingsRoot, leftWing, rightWing, wingUniforms };
}

/**
 * =====================================================================
 * 5 级大本营：「圣钛王城」
 * 结构特征：双层扎根青苔雕石高台 + 宏伟白钛八角堡垒 + 四座鎏金穹顶角塔 +
 *           多层飞扶壁圣钛主殿 + 悬浮巨型晶核 + 双重反向浮空光环 + 流光青金能量光翼！
 * =====================================================================
 */
export function createLv5Citadel(materials) {
  const root = new THREE.Group();
  root.name = 'Lv5Citadel';

  // ---- 第一部分：扎实扎根绿地的双层雕石青苔台基与礼仪石阶 ----
  const plinthBottom = new THREE.Mesh(
    new THREE.CylinderGeometry(5.85, 6.65, 1.05, 8),
    materials.mossyStone,
  );
  plinthBottom.position.y = 0.48;
  plinthBottom.rotation.y = Math.PI / 8;
  plinthBottom.castShadow = true;
  plinthBottom.receiveShadow = true;
  root.add(plinthBottom);

  const plinthUpper = new THREE.Mesh(
    new THREE.CylinderGeometry(5.05, 5.45, 0.62, 8),
    materials.carvedStone,
  );
  plinthUpper.position.y = 1.28;
  plinthUpper.rotation.y = Math.PI / 8;
  plinthUpper.castShadow = true;
  plinthUpper.receiveShadow = true;
  root.add(plinthUpper);

  // 鎏金台基腰线装饰环
  const plinthTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(5.16, 5.2, 0.16, 8),
    materials.royalGold,
  );
  plinthTrim.position.y = 1.58;
  plinthTrim.rotation.y = Math.PI / 8;
  root.add(plinthTrim);

  addGroundingRockRing(root, 6.42, 20, materials, 1.35);

  // 气派宏伟的正面皇家石阶（朝向西南中央激战广场）
  const stairGroup = new THREE.Group();
  stairGroup.rotation.y = -0.35;
  for (let i = 0; i < 6; i++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(2.9 + i * 0.14, 0.26, 0.56),
      i % 2 === 0 ? materials.carvedStone : materials.mossyStone,
    );
    step.position.set(0, 1.42 - i * 0.24, 4.95 + i * 0.42);
    step.castShadow = true;
    step.receiveShadow = true;
    stairGroup.add(step);
  }
  // 台阶两侧鎏金能量火盆柱（外扩至阶梯两侧，绝不遮挡正面台阶）
  for (const sx of [-2.12, 2.12]) {
    for (const sz of [5.45, 7.15]) {
      const colH = sz < 6 ? 1.45 : 0.92;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, colH, 6), materials.whiteTitanium);
      col.position.set(sx, colH * 0.5 + (sz < 6 ? 0.55 : 0.05), sz);
      col.castShadow = true;
      stairGroup.add(col);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.2, 0.16, 6), materials.royalGold);
      bowl.position.set(sx, col.position.y + colH * 0.5 + 0.08, sz);
      stairGroup.add(bowl);
      const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), materials.cyanCore);
      flame.position.set(sx, bowl.position.y + 0.24, sz);
      stairGroup.add(flame);
    }
  }
  root.add(stairGroup);

  // ---- 第二部分：第一层白钛合金八角要塞城墙 + 四座鎏金角塔 + 能量正门 ----
  const bastionWall = new THREE.Mesh(
    new THREE.CylinderGeometry(4.25, 4.55, 2.25, 8),
    materials.whiteTitanium,
  );
  bastionWall.position.y = 2.7;
  bastionWall.rotation.y = Math.PI / 8;
  bastionWall.castShadow = true;
  bastionWall.receiveShadow = true;
  root.add(bastionWall);

  // 要塞城头鎏金冠檐与青蓝光脉带
  const bastionCornice = new THREE.Mesh(
    new THREE.CylinderGeometry(4.48, 4.32, 0.28, 8),
    materials.royalGold,
  );
  bastionCornice.position.y = 3.86;
  bastionCornice.rotation.y = Math.PI / 8;
  bastionCornice.castShadow = true;
  root.add(bastionCornice);

  const bastionGlowBand = new THREE.Mesh(
    new THREE.CylinderGeometry(4.36, 4.36, 0.14, 8),
    materials.cyanCore,
  );
  bastionGlowBand.position.y = 3.52;
  bastionGlowBand.rotation.y = Math.PI / 8;
  root.add(bastionGlowBand);

  // 4 座角堡高塔（严格相对正门轴线 ±45° 对称布局，杜绝塔身与皇家正门碰撞穿模！）
  const gateYaw = -0.35;
  const gatePolarAng = Math.atan2(Math.cos(gateYaw), Math.sin(gateYaw));
  const towerAngles = [
    gatePolarAng + Math.PI * 0.25,
    gatePolarAng + Math.PI * 0.75,
    gatePolarAng + Math.PI * 1.25,
    gatePolarAng + Math.PI * 1.75,
  ];
  const cornerCrystals = [];
  for (const ang of towerAngles) {
    const tower = new THREE.Group();
    tower.name = 'Lv5CornerTower';
    tower.position.set(Math.cos(ang) * 4.55, 1.55, Math.sin(ang) * 4.55);

    const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.96, 0.85, 6), materials.mossyStone);
    tBase.position.y = 0.42;
    tBase.castShadow = true;
    tower.add(tBase);

    const tBody = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 2.85, 6), materials.whiteTitanium);
    tBody.position.y = 2.22;
    tBody.castShadow = true;
    tBody.receiveShadow = true;
    tower.add(tBody);

    const tBand = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.18, 6), materials.royalGold);
    tBand.position.y = 3.65;
    tower.add(tBand);

    const tDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      materials.royalGold,
    );
    tDome.position.y = 3.72;
    tDome.castShadow = true;
    tower.add(tDome);

    const tSpire = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), materials.cyanCore);
    tSpire.scale.set(0.75, 1.65, 0.75);
    tSpire.position.y = 4.65;
    tower.add(tSpire);
    cornerCrystals.push(tSpire);

    root.add(tower);
  }

  // 皇家白钛鎏金正门（带青蓝能量光幕）
  const gateGroup = new THREE.Group();
  gateGroup.name = 'Lv5RoyalGate';
  gateGroup.rotation.y = gateYaw;
  gateGroup.position.set(0, 1.6, 0);

  for (const sx of [-1.2, 1.2]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.75, 0.92), materials.whiteTitanium);
    pylon.position.set(sx, 1.38, 4.15);
    pylon.castShadow = true;
    gateGroup.add(pylon);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 1.02), materials.royalGold);
    cap.position.set(sx, 2.82, 4.15);
    gateGroup.add(cap);
  }
  const archTop = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.22, 8, 20, Math.PI), materials.royalGold);
  archTop.position.set(0, 2.02, 4.22);
  gateGroup.add(archTop);

  const gateShield = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 2.32), materials.cyanGlass);
  gateShield.position.set(0, 1.2, 4.16);
  gateGroup.add(gateShield);

  // 门楣金色王冠徽记
  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), materials.cyanCore);
  emblem.scale.set(0.85, 1.35, 0.55);
  emblem.position.set(0, 3.22, 4.32);
  gateGroup.add(emblem);
  root.add(gateGroup);

  // ---- 第三部分：第二层与第三层圣钛主殿 + 鎏金飞扶壁 ----
  const keepTier2 = new THREE.Mesh(
    new THREE.CylinderGeometry(2.65, 3.25, 2.75, 8),
    materials.whiteTitanium,
  );
  keepTier2.position.y = 5.25;
  keepTier2.rotation.y = Math.PI / 8;
  keepTier2.castShadow = true;
  keepTier2.receiveShadow = true;
  root.add(keepTier2);

  // 8 道优雅上扬的鎏金飞扶壁肋柱 + 墙面青蓝拱形赛博能量窗
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.15, 0.55), materials.royalGold);
    rib.position.set(Math.cos(ang) * 3.05, 5.2, Math.sin(ang) * 3.05);
    rib.rotation.y = -ang + Math.PI * 0.5;
    rib.rotation.x = 0.16;
    rib.castShadow = true;
    root.add(rib);

    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.35, 0.16), materials.cyanCore);
    vein.position.set(Math.cos(ang) * 2.95, 5.25, Math.sin(ang) * 2.95);
    vein.rotation.y = -ang + Math.PI * 0.5;
    vein.rotation.x = 0.16;
    root.add(vein);

    // 墙面中段镶嵌青蓝能量细长拱窗与金框（严格贴合八角塔身锥度，绝不穿模裁切）
    const winAng = ang + Math.PI / 8;
    const winGroup = new THREE.Group();
    winGroup.position.set(Math.cos(winAng) * 2.86, 5.22, Math.sin(winAng) * 2.86);
    winGroup.rotation.y = -winAng + Math.PI * 0.5;
    winGroup.rotation.x = -0.21;

    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.48, 0.14), materials.royalGold);
    winGroup.add(winFrame);

    const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.24, 0.18), materials.cyanGlass);
    winGlass.position.z = 0.02;
    winGroup.add(winGlass);
    root.add(winGroup);
  }

  // 主殿顶层鎏金冠台
  const crownDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(2.98, 2.68, 0.34, 8),
    materials.royalGold,
  );
  crownDeck.position.y = 6.72;
  crownDeck.rotation.y = Math.PI / 8;
  crownDeck.castShadow = true;
  root.add(crownDeck);

  // 镂空穹顶四翼白钛金爪（托举中央巨型浮空晶核）
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const prongGroup = new THREE.Group();
    prongGroup.rotation.y = ang;

    const lowerProng = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.4, 0.52), materials.whiteTitanium);
    lowerProng.position.set(2.15, 7.9, 0);
    lowerProng.rotation.z = 0.24;
    lowerProng.castShadow = true;
    prongGroup.add(lowerProng);

    const goldEdge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.55, 0.58), materials.royalGold);
    goldEdge.position.set(2.3, 7.95, 0);
    goldEdge.rotation.z = 0.24;
    prongGroup.add(goldEdge);

    const spireTip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.35, 4), materials.royalGold);
    spireTip.position.set(1.62, 9.55, 0);
    spireTip.rotation.z = 0.34;
    spireTip.castShadow = true;
    prongGroup.add(spireTip);

    root.add(prongGroup);
  }

  // ---- 第四部分：悬浮巨型青蓝能量晶核 + 环绕晶碎 + 双重反向浮空光环 ----
  const reactorPivot = new THREE.Group();
  reactorPivot.position.set(0, 8.65, 0);

  const mainCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.12, 0), materials.cyanCore);
  mainCrystal.scale.set(0.86, 1.58, 0.86);
  reactorPivot.add(mainCrystal);

  // 晶核外部半透明轻柔光晕球（保留清晰棱面）
  const auraMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.52, 18, 14),
    new THREE.MeshBasicMaterial({
      color: '#19d8ff',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }),
  );
  reactorPivot.add(auraMesh);

  // 4 枚环绕主晶核旋转的悬浮棱晶
  const orbitShards = [];
  for (let i = 0; i < 4; i++) {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), materials.royalGold);
    shard.scale.set(0.7, 1.5, 0.7);
    reactorPivot.add(shard);
    orbitShards.push({ mesh: shard, angle: (i / 4) * Math.PI * 2 });
  }
  root.add(reactorPivot);

  // 外环 1：鎏金白钛浮空大光环（嵌青蓝光环）
  const haloOuter = new THREE.Group();
  haloOuter.position.set(0, 8.72, 0);
  haloOuter.rotation.x = 0.22;
  const hRing1 = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.14, 10, 48), materials.royalGold);
  hRing1.rotation.x = Math.PI * 0.5;
  haloOuter.add(hRing1);
  const hGlow1 = new THREE.Mesh(new THREE.TorusGeometry(3.26, 0.065, 8, 48), materials.cyanCore);
  hGlow1.rotation.x = Math.PI * 0.5;
  haloOuter.add(hGlow1);
  // 光环上均匀镶嵌 6 颗白钛节点
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const node = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.28), materials.whiteTitanium);
    node.position.set(Math.cos(a) * 3.45, 0, Math.sin(a) * 3.45);
    node.rotation.y = -a;
    haloOuter.add(node);
  }
  root.add(haloOuter);

  // 内环 2：反向倾斜青金浮空光环
  const haloInner = new THREE.Group();
  haloInner.position.set(0, 8.72, 0);
  haloInner.rotation.z = -0.28;
  const hRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.09, 8, 40), materials.cyanCore);
  hRing2.rotation.x = Math.PI * 0.5;
  haloInner.add(hRing2);
  const hGold2 = new THREE.Mesh(new THREE.TorusGeometry(2.68, 0.055, 8, 40), materials.royalGold);
  hGold2.rotation.x = Math.PI * 0.5;
  haloInner.add(hGold2);
  root.add(haloInner);

  // ---- 第五部分：标志性「青金流光能量光翼」 ----
  const { wingsRoot, leftWing, rightWing, wingUniforms } = createRadiantEnergyWings();
  wingsRoot.position.set(0, 6.55, -0.92);
  wingsRoot.rotation.y = gateYaw; // 朝向主视角优雅舒展！
  root.add(wingsRoot);

  // 王城光翼背后的鎏金白钛发射基座
  for (const sx of [-1, 1]) {
    const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.95, 0.65), materials.royalGold);
    emitter.position.set(sx * 0.85, 0.45, -0.22);
    emitter.rotation.z = -sx * 0.22;
    wingsRoot.add(emitter);
  }

  // 王城周围缓缓升腾的圆形青金圣辉微粒
  const sparkCount = 28;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkMeta = [];
  for (let i = 0; i < sparkCount; i++) {
    const ang = (i / sparkCount) * Math.PI * 2;
    const rad = 1.8 + (i % 5) * 0.78;
    const sy = 3.2 + (i % 7) * 1.15;
    sparkPos[i * 3] = Math.cos(ang) * rad;
    sparkPos[i * 3 + 1] = sy;
    sparkPos[i * 3 + 2] = Math.sin(ang) * rad;
    sparkMeta.push({ ang, rad, speed: 0.75 + (i % 4) * 0.28 });
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkPoints = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({
      color: '#7ef8ff',
      map: materials.textures?.glowSprite || null,
      size: 0.55,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  root.add(sparkPoints);

  return {
    mesh: root,
    level: 5,
    partCount: root.children.length,
    gatePolarAng,
    towerAngles,
    update(elapsed, dt) {
      wingUniforms.uTime.value = elapsed;

      // 悬浮晶核旋转 + 呼吸浮动
      reactorPivot.position.y = 8.65 + Math.sin(elapsed * 2.1) * 0.26;
      mainCrystal.rotation.y = elapsed * 0.95;
      auraMesh.scale.setScalar(0.94 + Math.sin(elapsed * 3.0) * 0.08);

      for (const s of orbitShards) {
        const a = s.angle + elapsed * 1.45;
        s.mesh.position.set(Math.cos(a) * 1.82, Math.sin(a * 2) * 0.25, Math.sin(a) * 1.82);
        s.mesh.rotation.y = -a * 2;
      }

      // 双重浮空光环反向优雅自转
      haloOuter.rotation.y = elapsed * 0.52;
      haloInner.rotation.y = -elapsed * 0.88;
      haloOuter.position.y = 8.72 + Math.sin(elapsed * 1.8) * 0.14;
      haloInner.position.y = 8.72 - Math.sin(elapsed * 1.8) * 0.14;

      // 能量光翼宏伟轻缓呼吸舒展
      const wingBreath = Math.sin(elapsed * 1.65) * 0.085;
      leftWing.rotation.y = -wingBreath;
      rightWing.rotation.y = wingBreath;
      leftWing.rotation.z = wingBreath * 0.45;
      rightWing.rotation.z = -wingBreath * 0.45;

      // 四角塔能量晶尖微脉冲
      for (let i = 0; i < cornerCrystals.length; i++) {
        cornerCrystals[i].rotation.y = elapsed * 1.4 + i;
      }

      // 圣辉粒子螺旋上升
      const sp = sparkGeo.attributes.position;
      for (let i = 0; i < sparkCount; i++) {
        const m = sparkMeta[i];
        let y = sp.getY(i) + dt * m.speed;
        if (y > 12.2) y = 3.2;
        const a = m.ang + elapsed * 0.45;
        sp.setXYZ(i, Math.cos(a) * m.rad, y, Math.sin(a) * m.rad);
      }
      sp.needsUpdate = true;
    },
  };
}
