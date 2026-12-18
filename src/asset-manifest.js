/**
 * 《烽火部落》5.0 高清独立美术素材清单与 3D 模型扩展口
 * 全部采用独立高清透明 PNG 文件加载（放弃单文件离线压缩限制）
 * 预留 model3d 字段，第二阶段确认好玩后可平滑接入外部 .glb 真 3D 模型
 */

export const ASSET_MANIFEST = {
  map: {
    village_base: {
      src: '../assets/map/village_base.png',
      label: '《部落冲突》阳光绿野大地图',
      // 1920x1080 原始高精底图直接按 1:1 世界像素展开
      worldWidth: 1920,
      worldHeight: 1080,
      offsetX: 0,
      offsetY: 0,
      // 实测底图中 45° 阳光绿野菱形可建草坪的四个顶点（相对底图中心 960, 540）
      meadowCorners: {
        top: { wx: 0, wy: -348 },
        right: { wx: 668, wy: -42 },
        bottom: { wx: 0, wy: 344 },
        left: { wx: -668, wy: -42 },
      },
    },
  },
  buildings: {
    townhall_lv1: {
      src: '../assets/buildings/townhall_lv1.png',
      model3d: '../assets/models/townhall_lv1.glb',
      label: '1级 · 赛博前哨',
      tier: 1,
      footprint: 3,
      drawWidth: 205,
      anchorY: 0.80,
      shadowScaleX: 0.90,
      shadowScaleY: 0.42,
    },
    townhall_lv5: {
      src: '../assets/buildings/townhall_lv5.png',
      model3d: '../assets/models/townhall_lv5.glb',
      label: '5级 · 霓虹赛博王城',
      tier: 5,
      footprint: 3,
      drawWidth: 326,
      anchorY: 0.82,
      shadowScaleX: 1.02,
      shadowScaleY: 0.45,
    },
    cannon_lv1: {
      src: '../assets/buildings/cannon_lv1.png',
      model3d: '../assets/models/cannon_lv1.glb',
      label: '赛博加农炮',
      tier: 1,
      footprint: 2,
      drawWidth: 162,
      anchorY: 0.78,
      shadowScaleX: 0.84,
      shadowScaleY: 0.40,
    },
  },
  heroes: {
    jinx: {
      id: 'jinx',
      name: '赛博金克丝',
      role: '射手',
      roleColor: '#f43f5e',
      idleSrc: '../assets/heroes/jinx_idle.png',
      attackSrc: null,
      model3d: '../assets/models/hero_jinx.glb',
      drawHeight: 168,
      anchorY: 0.92,
      shadowRadiusX: 38,
      shadowRadiusY: 16,
      skillName: '超究极赛博飞弹',
    },
    poppy: {
      id: 'poppy',
      name: '赛博波比',
      role: '肉盾',
      roleColor: '#38bdf8',
      idleSrc: '../assets/heroes/poppy_idle.png',
      attackSrc: null,
      model3d: '../assets/models/hero_poppy.glb',
      drawHeight: 158,
      anchorY: 0.91,
      shadowRadiusX: 40,
      shadowRadiusY: 17,
      skillName: '圣钛裂地重锤',
    },
  },
};

function loadSingleImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve({ ok: true, src, img, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ ok: false, src, img: null, width: 0, height: 0 });
    img.src = src;
  });
}

export async function loadPhase1Assets() {
  const loaded = {
    map: {},
    buildings: {},
    heroes: {},
    missing: [],
  };

  const tasks = [];

  for (const [key, cfg] of Object.entries(ASSET_MANIFEST.map)) {
    tasks.push(
      loadSingleImage(cfg.src).then((res) => {
        loaded.map[key] = res;
        if (!res.ok) loaded.missing.push(`${cfg.label} (${cfg.src})`);
      }),
    );
  }

  for (const [key, cfg] of Object.entries(ASSET_MANIFEST.buildings)) {
    tasks.push(
      loadSingleImage(cfg.src).then((res) => {
        loaded.buildings[key] = res;
        if (!res.ok) loaded.missing.push(`${cfg.label} (${cfg.src})`);
      }),
    );
  }

  for (const [key, cfg] of Object.entries(ASSET_MANIFEST.heroes)) {
    loaded.heroes[key] = { idle: null, attack: null };
    tasks.push(
      loadSingleImage(cfg.idleSrc).then((res) => {
        loaded.heroes[key].idle = res;
        if (!res.ok) loaded.missing.push(`${cfg.name}待机立绘 (${cfg.idleSrc})`);
      }),
    );
    if (cfg.attackSrc) {
      tasks.push(
        loadSingleImage(cfg.attackSrc).then((res) => {
          loaded.heroes[key].attack = res.ok ? res : null;
        }),
      );
    }
  }

  await Promise.all(tasks);
  return loaded;
}
