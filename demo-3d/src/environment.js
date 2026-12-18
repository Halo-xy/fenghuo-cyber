import * as THREE from '../vendor/three.module.min.js';
import { createSeededRandom } from './materials.js';

// 统一溪流水面基准高程（河床严格下切至此高程以下）
export const WATER_LEVEL = -0.22;

// 核心场地锚点坐标（供建筑、角色与镜头统一对齐）
export const WORLD_ANCHORS = {
  lv1Pos: new THREE.Vector3(-10.8, 0, 0.2),
  lv5Pos: new THREE.Vector3(11.4, 0, -3.2),
  heroHome: new THREE.Vector3(-2.6, 0, 5.4),
  monsterPos: new THREE.Vector3(3.45, 0, 4.6),
  bridgePos: new THREE.Vector3(-2.4, 0, 13.7),
  waterfallPos: new THREE.Vector3(-26.5, 0, -18.5),
};

// 蜿蜒溪流 Catmull-Rom 样条控制点（流畅自然弯曲，彻底杜绝折线色块）
const RIVER_CONTROL_POINTS = [
  new THREE.Vector3(-27.2, 0, -19.0),
  new THREE.Vector3(-23.2, 0, -12.8),
  new THREE.Vector3(-19.5, 0, -5.2),
  new THREE.Vector3(-17.8, 0, 3.6),
  new THREE.Vector3(-13.8, 0, 10.6),
  new THREE.Vector3(-6.2, 0, 13.4),
  new THREE.Vector3(2.2, 0, 13.8),
  new THREE.Vector3(11.6, 0, 12.6),
  new THREE.Vector3(21.4, 0, 15.2),
  new THREE.Vector3(31.8, 0, 20.5),
  new THREE.Vector3(44.0, 0, 26.8),
];

export const riverCurve = new THREE.CatmullRomCurve3(RIVER_CONTROL_POINTS, false, 'centripetal', 0.5);

// 预采样 180 个河道中心点以高效计算任意坐标到溪流的距离与宽度
const RIVER_SAMPLES = (() => {
  const count = 180;
  const arr = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const pt = riverCurve.getPoint(t);
    const tangent = riverCurve.getTangent(t).normalize();
    // 河道宽度自然起伏：上游泉潭较宽，中段灵动蜿蜒，下游舒展
    const halfWidth = 2.35 + 0.48 * Math.sin(t * Math.PI * 3.2) + (t < 0.08 ? (0.08 - t) * 14 : 0);
    arr.push({ x: pt.x, z: pt.z, tx: tangent.x, tz: tangent.z, t, halfWidth });
  }
  return arr;
})();

// 温暖乡间石板小径控制点（连接木石拱桥 → 中央激战草坪 → 1级营地 & 5级王城石阶）
const PATH_MAIN = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-2.6, 0, 22.0),
  new THREE.Vector3(-2.4, 0, 13.7),
  new THREE.Vector3(-1.4, 0, 7.2),
  new THREE.Vector3(0.4, 0, 4.4),
  new THREE.Vector3(4.2, 0, 1.8),
  new THREE.Vector3(7.6, 0, -0.4),
]);

const PATH_TO_LV1 = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-1.0, 0, 5.2),
  new THREE.Vector3(-5.2, 0, 3.2),
  new THREE.Vector3(-8.4, 0, 1.4),
]);

const PATH_SAMPLES = [
  ...PATH_MAIN.getPoints(70).map((p) => ({ x: p.x, z: p.z, r: 1.85 })),
  ...PATH_TO_LV1.getPoints(35).map((p) => ({ x: p.x, z: p.z, r: 1.55 })),
];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * 计算任意 (x, z) 到溪流中心线的最近距离与河道参数
 */
export function getRiverInfo(x, z) {
  let minD2 = Infinity;
  let best = RIVER_SAMPLES[0];
  for (let i = 0; i < RIVER_SAMPLES.length; i++) {
    const s = RIVER_SAMPLES[i];
    const dx = x - s.x;
    const dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) {
      minD2 = d2;
      best = s;
    }
  }
  return {
    dist: Math.sqrt(minD2),
    halfWidth: best.halfWidth,
    t: best.t,
    sample: best,
  };
}

/**
 * 计算任意 (x, z) 到乡间石板小径的柔和权重 (0~1)
 */
function getPathWeight(x, z) {
  let best = 0;
  for (let i = 0; i < PATH_SAMPLES.length; i++) {
    const p = PATH_SAMPLES[i];
    const d = Math.hypot(x - p.x, z - p.z);
    const w = 1 - smoothstep(p.r * 0.45, p.r * 1.45, d);
    if (w > best) best = w;
  }
  return best;
}

/**
 * 统一确定性地形高度函数：地形网格、建筑基座、森林、角色与特效全部严格对齐于此
 */
export function getTerrainHeight(x, z) {
  // 1. 柔和自然山谷起伏（外围青山缓坡，内部开阔阳光空地）
  const r = Math.hypot(x * 0.92, (z + 2) * 1.05);
  let h =
    Math.sin(x * 0.085) * Math.cos(z * 0.078) * 0.42 +
    Math.sin(x * 0.17 + z * 0.13) * 0.16;

  // 外围山丘抬升（营造《部落冲突》山谷环抱感）
  const rimRise = smoothstep(22.0, 44.0, r) * 4.4;
  // 北侧与西北瀑布崖壁抬升
  const northRidge = smoothstep(-10.0, -34.0, z) * 3.8;
  const cliffDist = Math.hypot(x + 28.5, z + 21.5);
  const waterfallCliff = (1 - smoothstep(3.5, 13.5, cliffDist)) * 4.8;

  h += rimRise + northRidge + waterfallCliff;

  // 2. 平整核心草地空地与 1 级前哨区域
  const dClearing = Math.hypot((x + 1.5) * 0.8, (z - 3.0) * 0.95);
  const clearFlat = 1 - smoothstep(10.5, 18.5, dClearing);
  h *= (1 - clearFlat * 0.88);

  // 1 级前哨平坦草坪锚点
  const dLv1 = Math.hypot(x - WORLD_ANCHORS.lv1Pos.x, z - WORLD_ANCHORS.lv1Pos.z);
  const lv1Blend = 1 - smoothstep(4.6, 8.2, dLv1);
  h = THREE.MathUtils.lerp(h, 0.05, lv1Blend);

  // 中央英雄与守城怪战斗空地完全平稳
  const dBattle = Math.hypot(x - 0.5, z - 4.8);
  const battleBlend = 1 - smoothstep(5.4, 9.2, dBattle);
  h = THREE.MathUtils.lerp(h, 0.0, battleBlend);

  // 3. 5 级圣钛王城专属缓升山岗平台（+0.92m 优雅高台，凸显王城威严又不遮挡前排）
  const dLv5 = Math.hypot(x - WORLD_ANCHORS.lv5Pos.x, z - WORLD_ANCHORS.lv5Pos.z);
  const lv5Plateau = 1 - smoothstep(7.2, 12.2, dLv5);
  h = THREE.MathUtils.lerp(h, 0.92, lv5Plateau);

  // 4. 真实下切蜿蜒河床（河水稳稳流淌于凹槽之中，两岸自然过渡到沙砾滩岸）
  const river = getRiverInfo(x, z);
  const bankFactor = 1 - smoothstep(river.halfWidth * 0.62, river.halfWidth + 1.55, river.dist);
  if (bankFactor > 0.001) {
    const bedDepth = -1.35;
    h = THREE.MathUtils.lerp(h, bedDepth, bankFactor);
  }

  return h;
}

// 同步初始化锚点 Y 坐标
WORLD_ANCHORS.lv1Pos.y = getTerrainHeight(WORLD_ANCHORS.lv1Pos.x, WORLD_ANCHORS.lv1Pos.z);
WORLD_ANCHORS.lv5Pos.y = getTerrainHeight(WORLD_ANCHORS.lv5Pos.x, WORLD_ANCHORS.lv5Pos.z);
WORLD_ANCHORS.heroHome.y = getTerrainHeight(WORLD_ANCHORS.heroHome.x, WORLD_ANCHORS.heroHome.z);
WORLD_ANCHORS.monsterPos.y = getTerrainHeight(WORLD_ANCHORS.monsterPos.x, WORLD_ANCHORS.monsterPos.z);

/**
 * 创建晴朗暖阳天空穹顶 + 蓬松漂浮云朵
 */
function createSunlitSkyAndClouds() {
  const skyGroup = new THREE.Group();

  const skyGeo = new THREE.SphereGeometry(140, 36, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#3b9eff') },
      uMidColor: { value: new THREE.Color('#86d4ff') },
      uHorizonColor: { value: new THREE.Color('#fff5d6') },
      uSunDir: { value: new THREE.Vector3(0.45, 0.52, -0.72).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.82, h));
        float sunDot = max(dot(normalize(vDir), uSunDir), 0.0);
        col += vec3(1.0, 0.96, 0.80) * pow(sunDot, 16.0) * 0.45;
        col += vec3(1.0, 0.99, 0.90) * smoothstep(0.992, 0.998, sunDot) * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  skyGroup.add(new THREE.Mesh(skyGeo, skyMat));

  // 蓬松卡通白云
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.92,
  });
  const puffGeo = new THREE.SphereGeometry(1, 14, 12);
  const rand = createSeededRandom(551);

  for (let i = 0; i < 11; i++) {
    const cloud = new THREE.Group();
    const puffCount = 4 + Math.floor(rand() * 3);
    for (let p = 0; p < puffCount; p++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      const s = 2.0 + rand() * 2.4;
      m.scale.set(s * 1.35, s * 0.72, s * 0.95);
      m.position.set((p - puffCount * 0.5) * 2.4, (rand() - 0.3) * 0.9, (rand() - 0.5) * 1.4);
      cloud.add(m);
    }
    const angle = (i / 11) * Math.PI * 2 + rand() * 0.4;
    const dist = 54 + rand() * 28;
    cloud.position.set(Math.cos(angle) * dist, 24 + rand() * 14, Math.sin(angle) * dist - 12);
    cloud.userData = { speed: 0.35 + rand() * 0.45, baseZ: cloud.position.z };
    skyGroup.add(cloud);
    clouds.push(cloud);
  }

  return { skyGroup, clouds };
}

/**
 * 创建高精自然起伏草地地形（顶点色有机融合暖阳草坪、乡间石径、溪畔沙砾与青苔）
 */
function createSculptedTerrain(materials) {
  const size = 96;
  const segs = 132;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const colGrassWarm = new THREE.Color('#c9ef84'); // 与贴图正片相乘后呈阳光嫩绿
  const colGrassFresh = new THREE.Color('#a8de6e');
  const colGrassForest = new THREE.Color('#7bc25a');
  const colPath = new THREE.Color('#efd39c');
  const colShore = new THREE.Color('#d8c493');
  const colRiverbed = new THREE.Color('#8bb8a8');
  const colHill = new THREE.Color('#8acc5d');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const river = getRiverInfo(x, z);
    const pathW = getPathWeight(x, z);

    // 基础草地暖冷有机过渡（完全打破单调平涂）
    const patch = 0.5 + 0.5 * Math.sin(x * 0.14 + Math.cos(z * 0.12) * 1.8);
    tmp.copy(colGrassFresh).lerp(colGrassWarm, patch * 0.72);

    // 外围林地微深绿
    const r = Math.hypot(x, z + 2);
    tmp.lerp(colGrassForest, smoothstep(18, 36, r) * 0.55);

    // 5 级高台草坪略带明亮阳光高光
    const dLv5 = Math.hypot(x - WORLD_ANCHORS.lv5Pos.x, z - WORLD_ANCHORS.lv5Pos.z);
    tmp.lerp(colHill, (1 - smoothstep(6.5, 11.5, dLv5)) * 0.25);

    // 柔和乡间石板泥路（暖沙金配色，打破单一绿地）
    if (pathW > 0.01 && river.dist > river.halfWidth + 0.35) {
      tmp.lerp(colPath, pathW * 0.95);
    }

    // 河岸浅滩与鹅卵石河床着色
    const shoreW = 1 - smoothstep(river.halfWidth - 0.15, river.halfWidth + 1.85, river.dist);
    if (shoreW > 0.01) {
      tmp.lerp(colShore, shoreW * 0.88);
    }
    const bedW = 1 - smoothstep(river.halfWidth * 0.4, river.halfWidth * 1.05, river.dist);
    if (bedW > 0.01) {
      tmp.lerp(colRiverbed, bedW * 0.9);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: materials.textures.grassAlbedo,
    bumpMap: materials.textures.grassBump,
    bumpScale: 0.09,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, terrainMat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 创建自定义 GLSL 流动清澈溪流 + 飞瀑水雾（波光、焦散、岸边浪花一应俱全）
 */
function createAnimatedStreamAndWaterfall() {
  const group = new THREE.Group();

  // 沿着 Catmull-Rom 河道生成平滑高密水带网格
  const lengthSegs = 170;
  const widthSegs = 12;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const pt = riverCurve.getPoint(t);
    const tangent = riverCurve.getTangent(t).normalize();
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
    const baseHalfW = 2.35 + 0.48 * Math.sin(t * Math.PI * 3.2) + (t < 0.08 ? (0.08 - t) * 14 : 0);
    // 水面宽度略延展切入沙砾斜坡，令真实地形岸线裁切出水岸，杜绝浮空光晕缝隙
    const halfWidth = baseHalfW + 1.05;

    for (let j = 0; j <= widthSegs; j++) {
      const u = j / widthSegs;
      const offset = (u - 0.5) * 2 * halfWidth;
      const wx = pt.x + normal.x * offset;
      const wz = pt.z + normal.z * offset;
      const wy = WATER_LEVEL;
      positions.push(wx, wy, wz);
      uvs.push(u, t * 26.0);
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < widthSegs; j++) {
      const a = i * (widthSegs + 1) + j;
      const b = a + 1;
      const c = (i + 1) * (widthSegs + 1) + j;
      const d = c + 1;
      // 朝上法线绕序 (+Y)，避免背面剔除
      indices.push(a, b, c, b, d, c);
    }
  }

  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  waterGeo.setIndex(indices);
  waterGeo.computeVertexNormals();

  const waterUniforms = {
    uTime: { value: 0 },
  };

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: waterUniforms,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        // 轻柔水面涟漪起伏
        float wave = sin(uv.y * 2.6 - uTime * 3.2 + uv.x * 5.0) * 0.032
                   + cos(uv.y * 4.4 - uTime * 2.1 - uv.x * 7.0) * 0.018;
        p.y += wave;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float edgeDist = min(vUv.x, 1.0 - vUv.x);

        // 流动双层水波纹与焦散
        vec2 flow1 = vec2(vUv.x * 3.8, vUv.y * 1.15 - uTime * 0.95);
        vec2 flow2 = vec2(vUv.x * 6.2 + 1.3, vUv.y * 1.85 - uTime * 1.45);
        float n1 = noise(flow1 * 2.4);
        float n2 = noise(flow2 * 3.0);
        float caustic = smoothstep(0.56, 0.82, (n1 + n2) * 0.56);

        // 浅滩青碧 → 深水澄澈天蓝（晴空高通透卡通水色）
        vec3 shallowCol = vec3(0.26, 0.86, 0.90);
        vec3 deepCol    = vec3(0.08, 0.58, 0.90);
        vec3 col = mix(shallowCol, deepCol, smoothstep(0.12, 0.38, edgeDist));

        // 明亮阳光波光与焦散丝带
        col += vec3(0.42, 0.92, 1.0) * caustic * 0.36;

        // 紧贴真实岸线的细腻白沫涟漪 + 中心灵动流纹（避免厚重白边糊上草地）
        float foamNoise = noise(vec2(vUv.x * 11.0, vUv.y * 3.6 - uTime * 1.55));
        float bankFoam = smoothstep(0.24, 0.14, edgeDist + (foamNoise - 0.5) * 0.05) * smoothstep(0.04, 0.12, edgeDist);
        float midStreak = smoothstep(0.75, 0.90, n1 * n2 * 1.75) * 0.52;
        col = mix(col, vec3(0.96, 0.99, 1.0), clamp(bankFoam * 0.72 + midStreak, 0.0, 0.86));

        // 晴天日光星点闪烁
        float sparkle = pow(max(0.0, sin(vUv.y * 14.0 - uTime * 4.5 + vUv.x * 19.0) * n2), 5.0);
        col += vec3(1.0, 0.98, 0.88) * sparkle * 0.82;

        float alpha = smoothstep(0.01, 0.09, edgeDist) * 0.86;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  // 上游西北崖壁飞瀑（赋予溪流真实源头与生机）
  const fallGeo = new THREE.PlaneGeometry(3.6, 5.4, 8, 16);
  const fallPos = fallGeo.attributes.position;
  for (let i = 0; i < fallPos.count; i++) {
    const py = fallPos.getY(i);
    // 顶部微弯向前倾泻
    const curveZ = Math.pow(Math.max(0, (py + 2.7) / 5.4), 1.8) * -1.1;
    fallPos.setZ(i, curveZ);
  }
  fallGeo.computeVertexNormals();

  const fallMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: waterUniforms,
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
        float stripe = sin(vUv.x * 26.0) * 0.5 + 0.5;
        float flow = fract(vUv.y * 2.5 + uTime * 1.8 + stripe * 0.35);
        float foam = smoothstep(0.35, 0.95, flow) * 0.5 + smoothstep(0.28, 0.0, vUv.y) * 0.85;
        vec3 col = mix(vec3(0.30, 0.86, 0.98), vec3(0.95, 0.99, 1.0), clamp(foam, 0.0, 1.0));
        float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        gl_FragColor = vec4(col, edge * 0.84);
      }
    `,
  });
  const waterfall = new THREE.Mesh(fallGeo, fallMat);
  waterfall.position.set(-26.8, 1.9, -19.4);
  waterfall.rotation.y = Math.PI * 0.24;
  group.add(waterfall);

  // 瀑布底部蓬松水花雾团
  const mistPuffs = [];
  const mistMat = new THREE.MeshBasicMaterial({
    color: '#eefcff',
    transparent: true,
    opacity: 0.62,
  });
  const mistGeo = new THREE.SphereGeometry(0.65, 10, 8);
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(mistGeo, mistMat);
    const ang = (i / 7) * Math.PI * 2;
    m.position.set(-25.8 + Math.cos(ang) * 1.4, -0.15, -18.2 + Math.sin(ang) * 1.1);
    m.userData = { baseY: -0.15, phase: i * 0.9 };
    group.add(m);
    mistPuffs.push(m);
  }

  return { group, waterUniforms, mistPuffs };
}

/**
 * 构建手雕风格有机多团树冠大树（绝对禁用圆锥/三角形树！）
 * 每棵树含：抓地树根 + 微弯分叉树干 + 7~9 团受光层次分明的立体蓬松树冠
 */
function createOrganicStylizedTree(materials, rand, style = 'oak', scale = 1.0) {
  const tree = new THREE.Group();

  // 1. 抓地树根 + 自然弯曲主干
  const trunkH = (style === 'tall' ? 3.2 : 2.5) * scale;
  const trunkRBot = 0.42 * scale;
  const trunkRTop = 0.22 * scale;

  const trunkGeo = new THREE.CylinderGeometry(trunkRTop, trunkRBot, trunkH, 8, 4);
  const tPos = trunkGeo.attributes.position;
  const bendX = (rand() - 0.5) * 0.45 * scale;
  const bendZ = (rand() - 0.5) * 0.45 * scale;
  for (let i = 0; i < tPos.count; i++) {
    const py = tPos.getY(i) + trunkH * 0.5;
    const ratio = py / trunkH;
    tPos.setX(i, tPos.getX(i) + bendX * ratio * ratio);
    tPos.setZ(i, tPos.getZ(i) + bendZ * ratio * ratio);
  }
  trunkGeo.computeVertexNormals();

  const trunk = new THREE.Mesh(trunkGeo, materials.treeBark);
  trunk.position.y = trunkH * 0.5 - 0.15;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // 3 条伸入草地的立体树根
  for (let r = 0; r < 3; r++) {
    const ang = (r / 3) * Math.PI * 2 + rand() * 0.6;
    const rootGeo = new THREE.CylinderGeometry(0.11 * scale, 0.22 * scale, 0.85 * scale, 6);
    const root = new THREE.Mesh(rootGeo, materials.treeBark);
    root.position.set(Math.cos(ang) * 0.34 * scale, 0.12 * scale, Math.sin(ang) * 0.34 * scale);
    root.rotation.z = -Math.cos(ang) * 0.95;
    root.rotation.x = Math.sin(ang) * 0.95;
    root.castShadow = true;
    tree.add(root);
  }

  // 2 条斜伸枝干
  for (let b = 0; b < 2; b++) {
    const ang = rand() * Math.PI * 2;
    const branch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.15 * scale, 1.15 * scale, 6),
      materials.treeBark,
    );
    branch.position.set(
      bendX * 0.65 + Math.cos(ang) * 0.35 * scale,
      trunkH * 0.74,
      bendZ * 0.65 + Math.sin(ang) * 0.35 * scale,
    );
    branch.rotation.z = -Math.cos(ang) * 0.62;
    branch.rotation.x = Math.sin(ang) * 0.62;
    tree.add(branch);
  }

  // 2. 多团有机蓬松云状树冠（三层受光配色，富有体积感）
  const canopyGroup = new THREE.Group();
  canopyGroup.position.set(bendX, trunkH * 0.92, bendZ);

  const puffConfigs =
    style === 'tall'
      ? [
          { x: 0, y: 0.4, z: 0, r: 1.45, mat: materials.foliageDeep },
          { x: -0.95, y: 0.55, z: 0.45, r: 1.05, mat: materials.foliageMid },
          { x: 0.92, y: 0.6, z: -0.35, r: 1.08, mat: materials.foliageMid },
          { x: 0.15, y: 1.45, z: 0.5, r: 1.15, mat: materials.foliageMid },
          { x: -0.55, y: 1.65, z: -0.45, r: 1.05, mat: materials.foliageBright },
          { x: 0.48, y: 2.25, z: 0.15, r: 0.95, mat: materials.foliageBright },
          { x: -0.1, y: 2.75, z: 0.0, r: 0.78, mat: materials.foliageWarmGold },
        ]
      : style === 'golden'
        ? [
            { x: 0, y: 0.35, z: 0, r: 1.55, mat: materials.foliageMid },
            { x: -1.15, y: 0.45, z: 0.3, r: 1.15, mat: materials.foliageMid },
            { x: 1.1, y: 0.5, z: -0.4, r: 1.18, mat: materials.foliageBright },
            { x: -0.3, y: 0.55, z: -1.05, r: 1.12, mat: materials.foliageMid },
            { x: 0.35, y: 0.62, z: 1.05, r: 1.14, mat: materials.foliageBright },
            { x: -0.45, y: 1.38, z: 0.25, r: 1.1, mat: materials.foliageWarmGold },
            { x: 0.52, y: 1.35, z: -0.25, r: 1.05, mat: materials.foliageWarmGold },
            { x: 0.0, y: 1.85, z: 0.0, r: 0.92, mat: materials.foliageWarmGold },
          ]
        : [
            { x: 0, y: 0.35, z: 0, r: 1.65, mat: materials.foliageDeep },
            { x: -1.25, y: 0.45, z: 0.38, r: 1.22, mat: materials.foliageMid },
            { x: 1.2, y: 0.52, z: -0.32, r: 1.2, mat: materials.foliageMid },
            { x: -0.28, y: 0.58, z: -1.12, r: 1.18, mat: materials.foliageDeep },
            { x: 0.38, y: 0.65, z: 1.1, r: 1.18, mat: materials.foliageMid },
            { x: -0.58, y: 1.4, z: 0.22, r: 1.12, mat: materials.foliageBright },
            { x: 0.56, y: 1.44, z: -0.2, r: 1.08, mat: materials.foliageBright },
            { x: 0.05, y: 1.92, z: 0.05, r: 0.96, mat: materials.foliageWarmGold },
          ];

  for (const cfg of puffConfigs) {
    const puffGeo = new THREE.IcosahedronGeometry(cfg.r * scale, 2);
    const pAttr = puffGeo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const vx = pAttr.getX(i);
      const vy = pAttr.getY(i);
      const vz = pAttr.getZ(i);
      // 柔和的有机凸起变形，像手捏的卡通云朵叶簇
      const bump =
        1.0 +
        0.13 * Math.sin(vx * 3.1 + vy * 2.4) +
        0.09 * Math.cos(vz * 3.5 - vy * 2.2);
      pAttr.setXYZ(i, vx * bump, vy * bump * 0.86, vz * bump);
    }
    puffGeo.computeVertexNormals();
    const puff = new THREE.Mesh(puffGeo, cfg.mat);
    puff.position.set(cfg.x * scale, cfg.y * scale, cfg.z * scale);
    puff.castShadow = true;
    puff.receiveShadow = true;
    canopyGroup.add(puff);
  }

  tree.add(canopyGroup);
  tree.userData = { canopy: canopyGroup, swayPhase: rand() * Math.PI * 2 };
  return tree;
}

/**
 * 构建手雕带苔藓岩石
 */
function createMossyBoulder(materials, rand, radius = 1.0) {
  const group = new THREE.Group();
  const geo = new THREE.DodecahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n = 0.85 + 0.25 * Math.sin(vx * 2.8 + vz * 2.1 + rand() * 0.2);
    pos.setXYZ(i, vx * n * 1.15, vy * n * 0.72, vz * n * 1.05);
  }
  geo.computeVertexNormals();

  const rock = new THREE.Mesh(geo, materials.rockBase);
  rock.castShadow = true;
  rock.receiveShadow = true;
  group.add(rock);

  // 顶部绿藓帽
  const capGeo = new THREE.SphereGeometry(radius * 0.72, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.45);
  const cap = new THREE.Mesh(capGeo, materials.rockMossTop);
  cap.position.y = radius * 0.22;
  cap.scale.set(1.08, 0.55, 0.98);
  cap.receiveShadow = true;
  group.add(cap);

  return group;
}

/**
 * 构建横跨蜿蜒溪流的木石拱桥（精致点睛建筑小品）
 */
function createWoodenStoneBridge(materials) {
  const bridge = new THREE.Group();
  const span = 5.6;
  const width = 2.6;

  // 两端天然雕岩桥墩
  for (const side of [-1, 1]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(width + 0.55, 1.35, 1.35), materials.naturalRock);
    pier.position.set(0, 0.15, side * (span * 0.5 + 0.1));
    pier.castShadow = true;
    pier.receiveShadow = true;
    bridge.add(pier);
  }

  // 拱形铺木桥板（13 块随弧度排布）
  const plankCount = 13;
  for (let i = 0; i < plankCount; i++) {
    const t = i / (plankCount - 1) - 0.5;
    const z = t * span;
    const archY = 0.62 + (1 - 4 * t * t) * 0.68;
    const slope = -8 * t * 0.68 / span;

    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.16, span / plankCount - 0.05),
      i % 2 === 0 ? materials.timber : materials.darkTimber,
    );
    plank.position.set(0, archY, z);
    plank.rotation.x = -Math.atan(slope);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);
  }

  // 左右木质栏杆 + 暖光小桥灯
  for (const sx of [-width * 0.48, width * 0.48]) {
    const posts = [-2.4, -1.2, 0, 1.2, 2.4];
    const railPts = [];
    for (let i = 0; i < posts.length; i++) {
      const pz = posts[i];
      const t = pz / span;
      const py = 0.62 + (1 - 4 * t * t) * 0.68;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.92, 0.18), materials.darkTimber);
      post.position.set(sx, py + 0.42, pz);
      post.castShadow = true;
      bridge.add(post);
      railPts.push(new THREE.Vector3(sx, py + 0.82, pz));

      // 桥头两端放置温暖小灯笼
      if (i === 0 || i === posts.length - 1) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.28), materials.royalGold);
        cap.position.set(sx, py + 0.92, pz);
        bridge.add(cap);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), materials.warmBeacon);
        lamp.position.set(sx, py + 1.04, pz);
        bridge.add(lamp);
      }
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const railGeo = new THREE.TubeGeometry(railCurve, 20, 0.065, 6, false);
    const rail = new THREE.Mesh(railGeo, materials.timber);
    rail.castShadow = true;
    bridge.add(rail);
  }

  bridge.position.set(WORLD_ANCHORS.bridgePos.x, -0.35, WORLD_ANCHORS.bridgePos.z);
  bridge.rotation.y = 0.12;
  return bridge;
}

/**
 * 创建海量随风轻摆的 3D 草簇 + 野花集群（InstancedMesh 高性能渲染）
 */
function createInstancedGrassAndFlowers(materials, rand) {
  const group = new THREE.Group();

  // 3 片交错微弯的立体草叶组成单簇草丛
  const bladeGeos = [];
  for (let b = 0; b < 3; b++) {
    const g = new THREE.PlaneGeometry(0.16, 0.48, 1, 3);
    g.translate(0, 0.24, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const r = y / 0.48;
      // 叶尖自然变细并向外弯垂
      p.setX(i, p.getX(i) * (1 - r * 0.82));
      p.setZ(i, r * r * 0.14);
    }
    g.rotateY((b / 3) * Math.PI + 0.25);
    g.computeVertexNormals();
    bladeGeos.push(g);
  }

  // 合并 3 片草叶到单一 BufferGeometry
  const mergedPositions = [];
  const mergedNormals = [];
  const mergedIndices = [];
  let vertOffset = 0;
  for (const bg of bladeGeos) {
    const p = bg.attributes.position;
    const n = bg.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      mergedPositions.push(p.getX(i), p.getY(i), p.getZ(i));
      mergedNormals.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    const idx = bg.index;
    for (let i = 0; i < idx.count; i++) {
      mergedIndices.push(idx.getX(i) + vertOffset);
    }
    vertOffset += p.count;
    bg.dispose();
  }

  const tuftGeo = new THREE.BufferGeometry();
  tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(mergedPositions, 3));
  tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(mergedNormals, 3));
  tuftGeo.setIndex(mergedIndices);

  const grassUniforms = { uTime: { value: 0 } };
  const tuftMat = new THREE.MeshToonMaterial({
    color: '#88d64c',
    gradientMap: materials.textures.toonGrad3,
    side: THREE.DoubleSide,
  });
  tuftMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float sway = sin(uTime * 2.2 + instanceMatrix[3][0] * 0.45 + instanceMatrix[3][2] * 0.35) * 0.09;
         transformed.x += sway * position.y * position.y * 3.0;`,
      );
  };

  const grassTransforms = [];
  const flowerPositions = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < 650; i++) {
    const x = (rand() - 0.5) * 62;
    const z = (rand() - 0.5) * 56;
    const river = getRiverInfo(x, z);
    if (river.dist < river.halfWidth + 0.85) continue;
    if (getPathWeight(x, z) > 0.35) continue;
    // 建筑正中心内部不长草，但边缘保留草簇实现自然扎根融合！
    const dLv1 = Math.hypot(x - WORLD_ANCHORS.lv1Pos.x, z - WORLD_ANCHORS.lv1Pos.z);
    if (dLv1 < 2.8) continue;
    const dLv5 = Math.hypot(x - WORLD_ANCHORS.lv5Pos.x, z - WORLD_ANCHORS.lv5Pos.z);
    if (dLv5 < 6.2) continue;

    const y = getTerrainHeight(x, z);
    grassTransforms.push({
      x,
      y: y - 0.04,
      z,
      s: 0.72 + rand() * 0.88,
      ry: rand() * Math.PI * 2,
    });

    if (rand() < 0.14 && Math.hypot(x, z) < 28) {
      flowerPositions.push({ x, y: y + 0.16, z, colorIdx: Math.floor(rand() * 3) });
    }
  }

  // 额外在 1 级前哨与 5 级王城台基外缘点缀一圈嫩草簇，让石基真正「长在草地里」
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2 + rand() * 0.15;
    const r1 = 3.15 + rand() * 0.8;
    const gx1 = WORLD_ANCHORS.lv1Pos.x + Math.cos(ang) * r1;
    const gz1 = WORLD_ANCHORS.lv1Pos.z + Math.sin(ang) * r1;
    grassTransforms.push({ x: gx1, y: getTerrainHeight(gx1, gz1) - 0.03, z: gz1, s: 0.95 + rand() * 0.45, ry: rand() * 6.28 });

    const r5 = 6.55 + rand() * 1.1;
    const gx5 = WORLD_ANCHORS.lv5Pos.x + Math.cos(ang) * r5;
    const gz5 = WORLD_ANCHORS.lv5Pos.z + Math.sin(ang) * r5;
    grassTransforms.push({ x: gx5, y: getTerrainHeight(gx5, gz5) - 0.03, z: gz5, s: 1.0 + rand() * 0.5, ry: rand() * 6.28 });
  }

  const grassInst = new THREE.InstancedMesh(tuftGeo, tuftMat, grassTransforms.length);
  const tintColor = new THREE.Color();
  for (let i = 0; i < grassTransforms.length; i++) {
    const g = grassTransforms[i];
    dummy.position.set(g.x, g.y, g.z);
    dummy.rotation.set(0, g.ry, 0);
    dummy.scale.setScalar(g.s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);

    tintColor.setHSL(0.24 + rand() * 0.05, 0.56, 0.54 + rand() * 0.14);
    grassInst.setColorAt(i, tintColor);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.receiveShadow = true;
  group.add(grassInst);

  // 盛开的点缀五瓣立体野花（白雏菊 / 暖黄毛茛 / 晴蓝小花，杜绝硬朗方块感）
  if (flowerPositions.length > 0) {
    const petalPositions = [];
    const petalNormals = [];
    const petalIndices = [];
    let pOff = 0;
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2;
      const g = new THREE.CircleGeometry(0.075, 6);
      g.rotateX(-Math.PI * 0.42);
      g.rotateY(ang);
      g.translate(Math.cos(ang) * 0.075, 0.03, Math.sin(ang) * 0.075);
      const posAttr = g.attributes.position;
      const normAttr = g.attributes.normal;
      for (let v = 0; v < posAttr.count; v++) {
        petalPositions.push(posAttr.getX(v), posAttr.getY(v), posAttr.getZ(v));
        petalNormals.push(normAttr.getX(v), normAttr.getY(v), normAttr.getZ(v));
      }
      for (let j = 0; j < g.index.count; j++) {
        petalIndices.push(g.index.getX(j) + pOff);
      }
      pOff += posAttr.count;
      g.dispose();
    }
    const flowerGeo = new THREE.BufferGeometry();
    flowerGeo.setAttribute('position', new THREE.Float32BufferAttribute(petalPositions, 3));
    flowerGeo.setAttribute('normal', new THREE.Float32BufferAttribute(petalNormals, 3));
    flowerGeo.setIndex(petalIndices);

    const flowerMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerPositions.length);
    const centerGeo = new THREE.SphereGeometry(0.045, 6, 5);
    const centerMat = new THREE.MeshBasicMaterial({ color: '#ffca2c' });
    const centerInst = new THREE.InstancedMesh(centerGeo, centerMat, flowerPositions.length);
    const palette = [new THREE.Color('#fffef5'), new THREE.Color('#ffe066'), new THREE.Color('#8be7ff')];
    for (let i = 0; i < flowerPositions.length; i++) {
      const f = flowerPositions[i];
      const fs = 0.85 + rand() * 0.35;
      dummy.position.set(f.x, f.y - 0.06, f.z);
      dummy.rotation.set(0, rand() * 6.28, 0);
      dummy.scale.setScalar(fs);
      dummy.updateMatrix();
      flowerInst.setMatrixAt(i, dummy.matrix);
      flowerInst.setColorAt(i, palette[f.colorIdx]);

      dummy.position.set(f.x, f.y - 0.03, f.z);
      dummy.scale.setScalar(fs);
      dummy.updateMatrix();
      centerInst.setMatrixAt(i, dummy.matrix);
    }
    flowerInst.instanceMatrix.needsUpdate = true;
    if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
    centerInst.instanceMatrix.needsUpdate = true;
    group.add(flowerInst, centerInst);
  }

  return { group, grassUniforms };
}

/**
 * 构建完整晴天自然绿野生态世界（天空 + 地形 + 溪流瀑布 + 木石桥 + 立体森林 + 岩石 + 花草 + 阳光浮尘）
 */
export function createNaturalWorld(materials) {
  const world = new THREE.Group();
  const rand = createSeededRandom(202607);

  // 1. 晴空穹顶与漂浮白云
  const { skyGroup, clouds } = createSunlitSkyAndClouds();
  world.add(skyGroup);

  // 2. 起伏地形
  const terrain = createSculptedTerrain(materials);
  world.add(terrain);

  // 3. 蜿蜒溪流与崖壁飞瀑
  const { group: waterGroup, waterUniforms, mistPuffs } = createAnimatedStreamAndWaterfall();
  world.add(waterGroup);

  // 4. 跨溪木石拱桥 + 温暖乡间青石踏步小径
  const bridge = createWoodenStoneBridge(materials);
  world.add(bridge);

  // 沿小径铺设零星天然手工踏步青石（无砖墙网格，自然嵌于草径）
  const paverGeo = new THREE.CylinderGeometry(0.56, 0.64, 0.08, 7);
  const paverPts = [
    ...PATH_MAIN.getPoints(24),
    ...PATH_TO_LV1.getPoints(10),
  ];
  for (let i = 0; i < paverPts.length; i++) {
    const pt = paverPts[i];
    const rv = getRiverInfo(pt.x, pt.z);
    if (rv.dist < rv.halfWidth + 1.25) continue;
    const py = getTerrainHeight(pt.x, pt.z);
    const paver = new THREE.Mesh(paverGeo, i % 2 === 0 ? materials.paverStone : materials.naturalRock);
    paver.position.set(pt.x + (rand() - 0.5) * 0.42, py + 0.012, pt.z + (rand() - 0.5) * 0.42);
    paver.scale.set(0.85 + rand() * 0.4, 1, 0.72 + rand() * 0.34);
    paver.rotation.y = rand() * Math.PI;
    paver.receiveShadow = true;
    world.add(paver);
  }

  // 5. 环抱式精致立体森林（绝无圆锥树，精心避开核心镜头视线）
  const trees = [];
  const treeSpots = [
    // 西北瀑布与森林背景
    [-22.5, -16.5, 'tall', 1.35],
    [-16.2, -16.8, 'oak', 1.28],
    [-10.2, -15.4, 'golden', 1.18],
    [-3.5, -16.2, 'oak', 1.32],
    [3.2, -17.0, 'tall', 1.25],
    [10.8, -18.2, 'oak', 1.34],
    [18.5, -16.5, 'golden', 1.28],
    [24.5, -13.2, 'tall', 1.36],
    // 西侧绿林环抱（衬托 1 级前哨）
    [-24.2, -6.5, 'oak', 1.26],
    [-25.0, 2.2, 'golden', 1.22],
    [-23.5, 9.6, 'oak', 1.18],
    [-17.8, 16.5, 'tall', 1.15],
    [-12.2, -9.8, 'oak', 1.02],
    [-5.8, -11.4, 'golden', 1.05],
    // 东侧林带（衬托 5 级圣钛王城）
    [24.2, -5.2, 'oak', 1.3],
    [25.6, 2.5, 'golden', 1.22],
    [22.8, 9.2, 'oak', 1.12],
    [17.5, -11.8, 'tall', 1.08],
    // 远处环谷林冠层（营造纵深感，特别充实 5 级王城右后方山脊背景）
    [-29.5, -11.0, 'tall', 1.45],
    [-19.0, -23.0, 'oak', 1.42],
    [-7.5, -24.0, 'tall', 1.48],
    [5.5, -24.5, 'oak', 1.46],
    [14.2, -22.5, 'golden', 1.38],
    [19.5, -24.0, 'tall', 1.52],
    [25.2, -20.5, 'oak', 1.44],
    [30.5, -16.2, 'golden', 1.42],
    [29.8, -9.5, 'oak', 1.4],
    [31.0, -2.5, 'tall', 1.35],
    // 东北与北侧高地远景密林（充实 5 级王城特写背景山脊）
    [11.5, -27.5, 'oak', 1.5],
    [22.5, -26.8, 'golden', 1.48],
    [29.2, -23.5, 'tall', 1.55],
    [34.5, -18.5, 'oak', 1.46],
    [35.2, -10.8, 'golden', 1.42],
    [34.8, -3.5, 'oak', 1.38],
    // 前景左右远角点缀（绝不阻挡核心视角）
    [-18.8, 20.2, 'oak', 1.08],
    [23.5, 20.5, 'golden', 1.06],
  ];

  for (const [tx, tz, style, scale] of treeSpots) {
    const t = createOrganicStylizedTree(materials, rand, style, scale);
    const ty = getTerrainHeight(tx, tz);
    t.position.set(tx, ty - 0.12, tz);
    t.rotation.y = rand() * Math.PI * 2;
    world.add(t);
    trees.push(t);
  }

  // 树脚与草坪边缘圆润开花灌木丛
  const bushGeo = new THREE.IcosahedronGeometry(0.65, 1);
  const bushSpots = [
    [-15.2, -4.5], [-14.8, 4.8], [-6.8, -7.2], [1.2, -9.6],
    [19.2, -7.4], [19.8, 3.8], [13.5, 9.2], [-9.2, 16.8],
    [4.6, 17.4], [-15.8, 12.6],
  ];
  for (const [bx, bz] of bushSpots) {
    const bush = new THREE.Group();
    const count = 3;
    for (let k = 0; k < count; k++) {
      const m = new THREE.Mesh(
        bushGeo,
        k === 0 ? materials.foliageMid : materials.foliageBright,
      );
      const s = 0.68 + rand() * 0.42;
      m.scale.set(s * 1.15, s * 0.78, s);
      m.position.set((k - 1) * 0.55, s * 0.35, (rand() - 0.5) * 0.45);
      m.castShadow = true;
      m.receiveShadow = true;
      bush.add(m);
    }
    bush.position.set(bx, getTerrainHeight(bx, bz) - 0.08, bz);
    world.add(bush);
  }

  // 6. 沿河岸、瀑布崖壁与山坡摆放青苔岩石群 + 溪中汀步圆石
  const boulderSpots = [
    // 瀑布左右与崖顶巨石（自然托住飞瀑源头，杜绝浮空水片）
    [-29.2, -18.5, 2.4], [-24.4, -20.8, 2.1], [-28.0, -14.8, 1.55], [-23.4, -15.6, 1.35],
    [-27.8, -21.2, 2.35], [-25.6, -21.6, 2.15],
    // 溪流两岸自然溪石
    [-20.4, -8.8, 1.1], [-16.6, -2.0, 0.95], [-15.0, 7.6, 1.05], [-9.8, 10.6, 0.82],
    [4.4, 11.4, 0.92], [9.8, 15.6, 1.15], [16.8, 12.2, 1.05], [22.5, 18.2, 1.35],
    // 溪水中点缀鹅卵汀步石（带自然水流阻隔感）
    [-16.2, 4.2, 0.58], [-11.6, 12.2, 0.52], [6.2, 13.1, 0.62], [15.4, 13.6, 0.55],
    // 5 级王城高台山崖边自然锚石
    [4.6, -7.2, 1.25], [18.4, -8.8, 1.35], [18.8, 1.6, 1.15],
  ];
  for (const [rx, rz, rad] of boulderSpots) {
    const boulder = createMossyBoulder(materials, rand, rad);
    const ry = getTerrainHeight(rx, rz);
    // 溪中汀步石略抬升，确保灰岩本体与顶部绿藓清晰露于澄澈水面之上
    const waterLift = ry < WATER_LEVEL - 0.15 ? 0.35 : 0;
    boulder.position.set(rx, ry + rad * 0.22 + waterLift, rz);
    boulder.rotation.y = rand() * Math.PI * 2;
    world.add(boulder);
  }

  // 7. 随风起伏 3D 草簇与盛开野花
  const { group: floraGroup, grassUniforms } = createInstancedGrassAndFlowers(materials, rand);
  world.add(floraGroup);

  // 8. 阳光下轻盈飞舞的暖金花粉圆形微光粒子（绝无方形像素块）
  const moteCount = 46;
  const motePositions = new Float32Array(moteCount * 3);
  const motePhases = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (rand() - 0.5) * 44;
    motePositions[i * 3 + 1] = 2.6 + rand() * 8.0;
    motePositions[i * 3 + 2] = (rand() - 0.5) * 34;
    motePhases[i] = rand() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: '#fff6be',
    map: materials.textures.glowSprite,
    size: 0.42,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  world.add(motes);

  return {
    world,
    treeCount: trees.length,
    update(elapsed, dt) {
      waterUniforms.uTime.value = elapsed;
      grassUniforms.uTime.value = elapsed;

      // 云朵悠然飘移
      for (const cloud of clouds) {
        cloud.position.x += cloud.userData.speed * dt;
        if (cloud.position.x > 82) cloud.position.x = -82;
      }

      // 树冠微风轻摆
      for (const t of trees) {
        const p = t.userData.swayPhase;
        t.userData.canopy.rotation.z = Math.sin(elapsed * 1.15 + p) * 0.025;
        t.userData.canopy.rotation.x = Math.cos(elapsed * 0.92 + p) * 0.018;
      }

      // 瀑布水雾翻涌
      for (const m of mistPuffs) {
        const s = 0.82 + 0.28 * Math.sin(elapsed * 3.1 + m.userData.phase);
        m.scale.setScalar(s);
        m.position.y = m.userData.baseY + Math.sin(elapsed * 2.4 + m.userData.phase) * 0.14;
      }

      // 阳光暖尘缓缓上升飘荡
      const mp = moteGeo.attributes.position;
      for (let i = 0; i < moteCount; i++) {
        let y = mp.getY(i) + dt * 0.28;
        if (y > 10.6) y = 2.6;
        mp.setY(i, y);
        mp.setX(i, mp.getX(i) + Math.sin(elapsed * 0.8 + motePhases[i]) * dt * 0.18);
      }
      mp.needsUpdate = true;
    },
  };
}
