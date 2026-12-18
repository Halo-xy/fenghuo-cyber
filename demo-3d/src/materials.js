import * as THREE from '../vendor/three.module.min.js';

/**
 * 确定性伪随机数（保证每次渲染纹理与植被布局完全一致、精致可控）
 */
export function createSeededRandom(seed = 202605) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * 生成三段/四段卡通渲染梯度图（暖亮部 + 柔过渡 + 通透暗部）
 */
function createToonGradientTexture(steps) {
  const width = steps.length;
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const v = steps[i];
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 手绘风格阳光草地无缝贴图（绝无棋盘格，含柔和草叶笔触、三叶草与暖阳斑驳）
 */
function createPainterlyGrassTextures() {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  const rand = createSeededRandom(101);

  // 温暖清新的基底绿（部落冲突阳光草坪色温）
  ctx.fillStyle = '#6db843';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // 大面积柔和色块晕染（用周期平铺保证四边无缝）
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 28 + rand() * 68;
    const palette = ['#7ec84b', '#63ae3d', '#86cf50', '#5aa239', '#77c246'];
    const col = palette[Math.floor(rand() * palette.length)];

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 2, x + ox, y + oy, r);
        g.addColorStop(0, col + '70');
        g.addColorStop(1, col + '00');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 细腻手绘草簇笔触（多层明暗）
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const h = 5 + rand() * 10;
    const lean = (rand() - 0.5) * 6;
    const isLight = rand() > 0.45;
    const color = isLight
      ? (rand() > 0.5 ? 'rgba(164, 224, 96, 0.55)' : 'rgba(138, 210, 82, 0.45)')
      : 'rgba(62, 128, 42, 0.38)';
    const bumpCol = isLight ? 'rgba(210,210,210,0.4)' : 'rgba(70,70,70,0.35)';

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox < -20 || x + ox > size + 20 || y + oy < -20 || y + oy > size + 20) continue;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4 + rand() * 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo(x + ox + lean * 0.5, y + oy - h * 0.6, x + ox + lean, y + oy - h);
        ctx.stroke();

        bctx.strokeStyle = bumpCol;
        bctx.lineWidth = 1.6;
        bctx.beginPath();
        bctx.moveTo(x + ox, y + oy);
        bctx.lineTo(x + ox + lean, y + oy - h);
        bctx.stroke();
      }
    }
  }

  // 点缀柔和三叶草光斑与极小暖色花点
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.6 + rand() * 2.2;
    ctx.fillStyle = rand() > 0.85 ? 'rgba(255, 247, 175, 0.65)' : 'rgba(182, 238, 114, 0.42)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(9, 9);
  albedo.anisotropy = 8;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(9, 9);

  return { albedo, bump };
}

/**
 * 柔和圆形圣辉粒子贴图（避免 PointsMaterial 默认渲染生硬方形色块）
 */
function createGlowSpriteTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 2, size * 0.5, size * 0.5, size * 0.48);
  g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.32, 'rgba(255, 255, 255, 0.82)');
  g.addColorStop(0.68, 'rgba(220, 248, 255, 0.25)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 天然风化雕岩 / 花岗岩纹理（无规则砖缝，专供自然巨石、踏步石与晶岩守城怪）
 */
function createNaturalRockTextures(seed = 266) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d');

  const rand = createSeededRandom(seed);

  ctx.fillStyle = '#8b979e';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, size, size);

  // 多层不规则岩石切面与明暗矿物斑块
  for (let i = 0; i < 120; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 18 + rand() * 58;
    const sides = 5 + Math.floor(rand() * 3);
    const shade = 118 + Math.floor(rand() * 68);
    const cool = Math.floor(rand() * 14);
    ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + cool}, 0.42)`;
    const bVal = 90 + Math.floor(rand() * 120);
    bctx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.45)`;

    const drawPoly = (targetCtx) => {
      targetCtx.beginPath();
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + rand() * 0.4;
        const r = rad * (0.68 + rand() * 0.42);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (s === 0) targetCtx.moveTo(px, py);
        else targetCtx.lineTo(px, py);
      }
      targetCtx.closePath();
      targetCtx.fill();
    };
    drawPoly(ctx);
    drawPoly(bctx);
  }

  // 自然风化细裂纹（无规则折线，非砖墙）
  for (let i = 0; i < 34; i++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.strokeStyle = 'rgba(46, 56, 68, 0.36)';
    ctx.lineWidth = 1.6 + rand() * 1.8;
    bctx.strokeStyle = 'rgba(30, 30, 30, 0.55)';
    bctx.lineWidth = 2.2;
    ctx.beginPath();
    bctx.beginPath();
    ctx.moveTo(x, y);
    bctx.moveTo(x, y);
    const segs = 3 + Math.floor(rand() * 4);
    for (let s = 0; s < segs; s++) {
      x += (rand() - 0.5) * 62;
      y += (rand() - 0.5) * 62;
      ctx.lineTo(x, y);
      bctx.lineTo(x, y);
    }
    ctx.stroke();
    bctx.stroke();
  }

  // 细微苔藓点缀与暖阳高光石粒
  for (let i = 0; i < 55; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 24;
    const isMoss = rand() > 0.55;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    if (isMoss) {
      g.addColorStop(0, 'rgba(94, 152, 66, 0.36)');
      g.addColorStop(1, 'rgba(94, 152, 66, 0)');
    } else {
      g.addColorStop(0, 'rgba(235, 244, 250, 0.25)');
      g.addColorStop(1, 'rgba(235, 244, 250, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = 8;

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;

  return { albedo, bump };
}

/**
 * 底部岩石 / 雕石台基 + 青苔纹理（让赛博白钛建筑像扎根草地般自然）
 */
function createMossyStoneTextures() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d');

  const rand = createSeededRandom(202);

  // 缝隙底色
  ctx.fillStyle = '#5c6058';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#282828';
  bctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4 + (r % 2);
    const offset = (r % 2) * (size / cols) * 0.5;
    for (let col = -1; col <= cols; col++) {
      const w = size / cols;
      const x = col * w + offset;
      const y = r * rowH;
      const pad = 4;
      const shade = 148 + Math.floor(rand() * 34);
      const warm = Math.floor(rand() * 14);
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + warm - 3}, ${shade - 8})`;
      ctx.beginPath();
      ctx.roundRect(x + pad, y + pad, w - pad * 2, rowH - pad * 2, 7);
      ctx.fill();

      // 顶缘暖阳受光边
      ctx.strokeStyle = 'rgba(255, 250, 235, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 高度图石块
      const bVal = 175 + Math.floor(rand() * 50);
      bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bctx.beginPath();
      bctx.roundRect(x + pad, y + pad, w - pad * 2, rowH - pad * 2, 7);
      bctx.fill();
    }
  }

  // 底部与石缝自然青苔晕染
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 12 + rand() * 32;
    const mossBias = y > size * 0.55 ? 0.55 : 0.25;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, `rgba(92, 152, 62, ${mossBias})`);
    g.addColorStop(1, 'rgba(92, 152, 62, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = 8;

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;

  return { albedo, bump };
}

/**
 * 珠光白钛合金赛博装甲贴图（明亮、干净、微接缝与淡青能量细纹）
 */
function createWhiteTitaniumTextures() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d');

  // 明亮珍珠白钛底色
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#f8fbff');
  grad.addColorStop(0.5, '#edf3f9');
  grad.addColorStop(1, '#f4f8fc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, size, size);

  // 几何科技分缝
  ctx.strokeStyle = 'rgba(130, 156, 184, 0.42)';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#404040';
  bctx.lineWidth = 4;

  const lines = [128, 256, 384];
  for (const pos of lines) {
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, pos);
    bctx.lineTo(size, pos);
    bctx.stroke();
  }
  for (const pos of [170, 342]) {
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();
    bctx.beginPath();
    bctx.moveTo(pos, 0);
    bctx.lineTo(pos, size);
    bctx.stroke();
  }

  // 精致斜切倒角装饰与淡淡青色科技丝印
  ctx.strokeStyle = 'rgba(40, 210, 238, 0.34)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(24, 64);
  ctx.lineTo(146, 64);
  ctx.lineTo(160, 82);
  ctx.moveTo(192, 320);
  ctx.lineTo(318, 320);
  ctx.lineTo(334, 302);
  ctx.stroke();

  // 鎏金小铆钉点缀
  ctx.fillStyle = '#dfae42';
  for (const rx of [20, 152, 188, 324, 360, 492]) {
    for (const ry of [20, 148, 276, 404]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = 8;

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;

  return { albedo, bump };
}

/**
 * 温暖原木 / 树皮纹理
 */
function createWoodTexture(baseColor = '#9b673c', streakColor = '#704523', seed = 303) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rand = createSeededRandom(seed);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const w = 1.5 + rand() * 4;
    ctx.fillStyle = rand() > 0.35 ? streakColor + '66' : 'rgba(255, 224, 178, 0.22)';
    ctx.fillRect(x, 0, w, size);
  }
  for (let i = 0; i < 40; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.strokeStyle = streakColor + '88';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + rand() * 5, 14 + rand() * 18, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * 英雄「波比」立体卡通面部贴图（明亮大眼、高光、红晕、自信笑容）
 */
function createHeroFaceTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // 柔和明亮的暖米肤色
  ctx.fillStyle = '#ffe0c4';
  ctx.fillRect(0, 0, size, size);

  // 面部朝向 UV 居中（SphereGeometry 正面位于 u=0.5 附近，这里映射到 u=0.25..0.75 中央）
  const cx = size * 0.5;
  const eyeY = size * 0.49;
  const eyeDx = size * 0.088;

  // 柔和粉嫩腮红
  for (const dir of [-1, 1]) {
    const gx = cx + dir * (eyeDx + 18);
    const gy = eyeY + 34;
    const blush = ctx.createRadialGradient(gx, gy, 3, gx, gy, 28);
    blush.addColorStop(0, 'rgba(255, 136, 144, 0.42)');
    blush.addColorStop(1, 'rgba(255, 136, 144, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(gx, gy, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  // 双眼（青蓝赛博星眸 + 清晰高光）
  for (const dir of [-1, 1]) {
    const ex = cx + dir * eyeDx;
    // 眼白
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 24, 28, 0, 0, Math.PI * 2);
    ctx.fill();

    // 虹膜渐变
    const ig = ctx.createLinearGradient(ex, eyeY - 22, ex, eyeY + 24);
    ig.addColorStop(0, '#10548e');
    ig.addColorStop(0.55, '#19a8dc');
    ig.addColorStop(1, '#7cf7ff');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 2, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // 深蓝瞳孔
    ctx.fillStyle = '#0c2344';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 2, 9, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // 大眼高光 + 小星光
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 6, eyeY - 7, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 7, eyeY + 8, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // 上睫毛
    ctx.strokeStyle = '#25263d';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ex, eyeY + 2, 24, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // 灵动眉毛（天蓝色对应双马尾发色）
    ctx.strokeStyle = '#1875a8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ex - 18 * dir, eyeY - 36);
    ctx.quadraticCurveTo(ex, eyeY - 44, ex + 18 * dir, eyeY - 34);
    ctx.stroke();
  }

  // 挺翘小鼻点
  ctx.fillStyle = 'rgba(210, 140, 110, 0.55)';
  ctx.beginPath();
  ctx.arc(cx, eyeY + 26, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // 元气自信微笑
  ctx.strokeStyle = '#9e4742';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, eyeY + 38, 17, Math.PI * 0.16, Math.PI * 0.84);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 晴天暖阳程序化环境光贴图（让白钛合金与鎏金边在晴空下熠熠生辉，绝不发黑）
 */
export function createSunnyEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  // 天空+阳光草地反射半球
  const skyGeo = new THREE.SphereGeometry(50, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color('#57b3ff') },
      horizonColor: { value: new THREE.Color('#fff5d6') },
      groundColor: { value: new THREE.Color('#74b54a') },
      sunDir: { value: new THREE.Vector3(0.55, 0.68, 0.48).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 d = normalize(vWorldPos);
        float h = d.y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(h, 0.55))
          : mix(horizonColor * 0.88, groundColor, pow(-h, 0.45));
        float sunAmt = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.96, 0.84) * pow(sunAmt, 24.0) * 1.8;
        col += vec3(1.0, 0.94, 0.78) * pow(sunAmt, 4.0) * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  const envRT = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  skyGeo.dispose();
  skyMat.dispose();
  return envRT.texture;
}

/**
 * 统一材质库（明亮晴天卡通渲染 + 扎根岩石 + 珠光白钛 + 鎏金 + 青蓝能量核心）
 */
export function createMaterialLibrary() {
  const toonGrad4 = createToonGradientTexture([132, 182, 228, 255]);
  const toonGrad3 = createToonGradientTexture([142, 204, 255]);

  const grassTex = createPainterlyGrassTextures();
  const stoneTex = createMossyStoneTextures();
  const naturalRockTex = createNaturalRockTextures(266);
  const titaniumTex = createWhiteTitaniumTextures();
  const woodTex = createWoodTexture('#b07746', '#764924', 301);
  const barkTex = createWoodTexture('#96633e', '#653e22', 309);
  const faceTex = createHeroFaceTexture();
  const glowSprite = createGlowSpriteTexture();

  return {
    textures: {
      toonGrad4,
      toonGrad3,
      grassAlbedo: grassTex.albedo,
      grassBump: grassTex.bump,
      stoneAlbedo: stoneTex.albedo,
      stoneBump: stoneTex.bump,
      naturalRockAlbedo: naturalRockTex.albedo,
      naturalRockBump: naturalRockTex.bump,
      titaniumAlbedo: titaniumTex.albedo,
      titaniumBump: titaniumTex.bump,
      woodTex,
      barkTex,
      faceTex,
      glowSprite,
    },

    // ---- 建筑材质 ----
    // 扎根基座石材 + 青苔
    mossyStone: new THREE.MeshStandardMaterial({
      map: stoneTex.albedo,
      bumpMap: stoneTex.bump,
      bumpScale: 0.14,
      roughness: 0.86,
      metalness: 0.04,
    }),
    // 浅暖雕花石阶/基座
    carvedStone: new THREE.MeshToonMaterial({
      color: '#ddd7c5',
      map: stoneTex.albedo,
      gradientMap: toonGrad4,
    }),
    // 1 级营地原木
    timber: new THREE.MeshToonMaterial({
      color: '#d49a5e',
      map: woodTex,
      gradientMap: toonGrad4,
    }),
    // 1 级深木加固梁
    darkTimber: new THREE.MeshToonMaterial({
      color: '#a26b3b',
      map: woodTex,
      gradientMap: toonGrad3,
    }),
    // 赛博珠光白钛合金主体
    whiteTitanium: new THREE.MeshStandardMaterial({
      color: '#f2f7fd',
      map: titaniumTex.albedo,
      bumpMap: titaniumTex.bump,
      bumpScale: 0.06,
      roughness: 0.28,
      metalness: 0.22,
    }),
    // 次级浅银蓝钛板（增加结构层次对比）
    silverTitanium: new THREE.MeshStandardMaterial({
      color: '#c8d9ec',
      map: titaniumTex.albedo,
      roughness: 0.32,
      metalness: 0.34,
    }),
    // 鎏金皇家包边与徽饰
    royalGold: new THREE.MeshStandardMaterial({
      color: '#f4b732',
      emissive: '#784804',
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.72,
    }),
    // 青蓝能量核心（高饱和晴天青蓝晶核，不泛白过曝）
    cyanCore: new THREE.MeshStandardMaterial({
      color: '#26e2ff',
      emissive: '#009fe8',
      emissiveIntensity: 1.05,
      roughness: 0.14,
      metalness: 0.18,
    }),
    // 能量玻璃护罩 / 门幕
    cyanGlass: new THREE.MeshPhysicalMaterial({
      color: '#7ef8ff',
      emissive: '#12c8f5',
      emissiveIntensity: 0.55,
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.62,
    }),
    // 1 级暖阳火盆/营地灯笼
    warmBeacon: new THREE.MeshStandardMaterial({
      color: '#ffe082',
      emissive: '#ff9d1c',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
    // 营地彩旗（清爽天青旗帜）
    flagCloth: new THREE.MeshToonMaterial({
      color: '#19b6e6',
      gradientMap: toonGrad3,
      side: THREE.DoubleSide,
    }),

    // ---- 自然环境材质 ----
    treeBark: new THREE.MeshToonMaterial({
      color: '#c48d5d',
      map: barkTex,
      gradientMap: toonGrad4,
    }),
    // 天然无砖缝岩石材质（用于扎根巨石、桥墩、山岩、石板踏步）
    naturalRock: new THREE.MeshStandardMaterial({
      color: '#cfd8d4',
      map: naturalRockTex.albedo,
      bumpMap: naturalRockTex.bump,
      bumpScale: 0.14,
      roughness: 0.86,
      metalness: 0.04,
    }),
    // 暖色手工踏步青石（无砖墙网格）
    paverStone: new THREE.MeshToonMaterial({
      color: '#dcd6c4',
      map: naturalRockTex.albedo,
      gradientMap: toonGrad4,
    }),
    foliageBright: new THREE.MeshToonMaterial({
      color: '#79c944',
      gradientMap: toonGrad4,
    }),
    foliageMid: new THREE.MeshToonMaterial({
      color: '#4ea83b',
      gradientMap: toonGrad4,
    }),
    foliageDeep: new THREE.MeshToonMaterial({
      color: '#34833d',
      gradientMap: toonGrad3,
    }),
    foliageWarmGold: new THREE.MeshToonMaterial({
      color: '#9bd241',
      gradientMap: toonGrad4,
    }),
    rockBase: new THREE.MeshToonMaterial({
      color: '#9aa49e',
      gradientMap: toonGrad4,
    }),
    rockMossTop: new THREE.MeshToonMaterial({
      color: '#6ca843',
      gradientMap: toonGrad3,
    }),

    // ---- 英雄「波比」材质 ----
    heroSkin: new THREE.MeshToonMaterial({
      color: '#ffe0c4',
      gradientMap: toonGrad3,
    }),
    heroFace: new THREE.MeshToonMaterial({
      map: faceTex,
      gradientMap: toonGrad3,
    }),
    heroHair: new THREE.MeshToonMaterial({
      color: '#35c6f2',
      emissive: '#09496e',
      emissiveIntensity: 0.18,
      gradientMap: toonGrad4,
    }),
    heroSuit: new THREE.MeshToonMaterial({
      color: '#283d63',
      gradientMap: toonGrad3,
    }),
    heroCape: new THREE.MeshToonMaterial({
      color: '#15a8dc',
      gradientMap: toonGrad4,
      side: THREE.DoubleSide,
    }),
    // 卡通清晰深海蓝描边材质（柔和突出立体轮廓，不僵硬发黑）
    toonOutline: new THREE.MeshBasicMaterial({
      color: '#2c415c',
      side: THREE.BackSide,
    }),

    // ---- 守城怪「晶岩巨像」材质（天然风化花岗岩，绝非砖墙） ----
    monsterRock: new THREE.MeshToonMaterial({
      color: '#a9b7c9',
      map: naturalRockTex.albedo,
      gradientMap: toonGrad4,
    }),
    monsterMoss: new THREE.MeshToonMaterial({
      color: '#5da64a',
      gradientMap: toonGrad4,
    }),
    monsterCrystal: new THREE.MeshStandardMaterial({
      color: '#d15cff',
      emissive: '#8f24f2',
      emissiveIntensity: 1.25,
      roughness: 0.18,
      metalness: 0.22,
    }),
    monsterEye: new THREE.MeshStandardMaterial({
      color: '#ffcf54',
      emissive: '#ff7b00',
      emissiveIntensity: 1.9,
      roughness: 0.1,
    }),
  };
}
