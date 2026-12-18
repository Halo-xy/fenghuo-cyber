/**
 * 《烽火部落》5.0 全套 30 份高清独立美术素材清单与 .glb 真 3D 扩展口
 * 全部以独立高清 PNG 文件按需加载（彻底告别单文件低清压图）
 */

export const MAP_ASSETS = {
  village_base: {
    src: './assets/map/village_base.png',
    worldWidth: 1920,
    worldHeight: 1080,
    // 底图中 18×18 45° 阳光绿野菱形可建草坪四顶点（相对底图中心 960, 540）
    meadowCorners: {
      top: { wx: 0, wy: -348 },
      right: { wx: 668, wy: -42 },
      bottom: { wx: 0, wy: 344 },
      left: { wx: -668, wy: -42 },
    },
    safeBottomY: 412,
  },
};

export const TOWNHALL_TIER_URLS = {
  1: './assets/buildings/townhall_lv1.png',
  2: './assets/buildings/townhall_lv2.png',
  3: './assets/buildings/townhall_lv3.png',
  4: './assets/buildings/townhall_lv4.png',
  5: './assets/buildings/townhall_lv5.png',
};

export const BUILDING_URLS = {
  townhall: './assets/buildings/townhall_lv1.png',
  goldmine: './assets/buildings/goldmine.png',
  collector: './assets/buildings/collector.png',
  goldstorage: './assets/buildings/goldstorage.png',
  elixirstorage: './assets/buildings/elixirstorage.png',
  barracks: './assets/buildings/barracks.png',
  lab: './assets/buildings/lab.png',
  wall: './assets/buildings/wall.png',
  cannon: './assets/buildings/cannon.png',
  archertower: './assets/buildings/archertower.png',
  mortar: './assets/buildings/mortar.png',
  wizardtower: './assets/buildings/wizardtower.png',
};

export const HERO_URLS = {
  poppy: './assets/heroes/poppy.png',
  jinx: './assets/heroes/jinx.png',
  vayne: './assets/heroes/vayne.png',
  leona: './assets/heroes/leona.png',
  zeri: './assets/heroes/zeri.png',
  neeko: './assets/heroes/neeko.png',
  kobuko: './assets/heroes/kobuko.png',
  garen: './assets/heroes/garen.png',
};

export const TROOP_URLS = {
  barbarian: './assets/troops/barbarian.png',
  archer: './assets/troops/archer.png',
  wallbreaker: './assets/troops/wallbreaker.png',
};

export const MONSTER_URLS = {
  guardian: './assets/monsters/guardian.png',
  boss_mech: './assets/monsters/boss_mech.png',
};

// 预留外部 .glb 真 3D 模型升级接口（后续只需将 .glb 放入 assets/models/ 并开启 3D 适配层即可无缝替换）
export const MODEL3D_URLS = {
  townhall_lv1: './assets/models/townhall_lv1.glb',
  townhall_lv5: './assets/models/townhall_lv5.glb',
  cannon: './assets/models/cannon.glb',
  jinx: './assets/models/hero_jinx.glb',
  poppy: './assets/models/hero_poppy.glb',
};

// 建筑尺寸与底座锚点比例（严格对齐 18×18 等距草坪透视，满城疏朗零挤压）
export const BUILDING_VISUAL_META = {
  townhall_1: { drawW: 146, anchorY: 0.79 },
  townhall_2: { drawW: 160, anchorY: 0.80 },
  townhall_3: { drawW: 174, anchorY: 0.81 },
  townhall_4: { drawW: 188, anchorY: 0.81 },
  townhall_5: { drawW: 204, anchorY: 0.82 },
  goldmine: { drawW: 96, anchorY: 0.78 },
  collector: { drawW: 94, anchorY: 0.79 },
  goldstorage: { drawW: 96, anchorY: 0.78 },
  elixirstorage: { drawW: 96, anchorY: 0.79 },
  barracks: { drawW: 104, anchorY: 0.79 },
  lab: { drawW: 100, anchorY: 0.79 },
  wall: { drawW: 48, anchorY: 0.74 },
  cannon: { drawW: 94, anchorY: 0.77 },
  archertower: { drawW: 88, anchorY: 0.83 },
  mortar: { drawW: 94, anchorY: 0.78 },
  wizardtower: { drawW: 90, anchorY: 0.83 },
};

// 保持 v5-demo 兼容导出
export const ASSET_MANIFEST = {
  map: {
    village_base: {
      src: '../assets/map/village_base.png',
      label: '《部落冲突》阳光绿野大地图',
      worldWidth: 1920,
      worldHeight: 1080,
      offsetX: 0,
      offsetY: 0,
      meadowCorners: MAP_ASSETS.village_base.meadowCorners,
    },
  },
  buildings: {
    townhall_lv1: { src: '../assets/buildings/townhall_lv1.png', model3d: '../assets/models/townhall_lv1.glb', label: '1级 · 赛博前哨', tier: 1, footprint: 3, drawWidth: 205, anchorY: 0.80, shadowScaleX: 0.90, shadowScaleY: 0.42 },
    townhall_lv5: { src: '../assets/buildings/townhall_lv5.png', model3d: '../assets/models/townhall_lv5.glb', label: '5级 · 霓虹赛博王城', tier: 5, footprint: 3, drawWidth: 326, anchorY: 0.82, shadowScaleX: 1.02, shadowScaleY: 0.45 },
    cannon_lv1: { src: '../assets/buildings/cannon.png', model3d: '../assets/models/cannon_lv1.glb', label: '赛博加农炮', tier: 1, footprint: 2, drawWidth: 162, anchorY: 0.78, shadowScaleX: 0.84, shadowScaleY: 0.40 },
  },
  heroes: {
    jinx: { id: 'jinx', name: '赛博金克丝', role: '射手', roleColor: '#f43f5e', idleSrc: '../assets/heroes/jinx.png', attackSrc: null, model3d: '../assets/models/hero_jinx.glb', drawHeight: 168, anchorY: 0.92, shadowRadiusX: 38, shadowRadiusY: 16, skillName: '超究极赛博飞弹' },
    poppy: { id: 'poppy', name: '赛博波比', role: '肉盾', roleColor: '#38bdf8', idleSrc: '../assets/heroes/poppy.png', attackSrc: null, model3d: '../assets/models/hero_poppy.glb', drawHeight: 158, anchorY: 0.91, shadowRadiusX: 40, shadowRadiusY: 17, skillName: '圣钛裂地重锤' },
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
  const loaded = { map: {}, buildings: {}, heroes: {}, missing: [] };
  const tasks = [];
  for (const [key, cfg] of Object.entries(ASSET_MANIFEST.map)) {
    tasks.push(loadSingleImage(cfg.src).then((res) => { loaded.map[key] = res; if (!res.ok) loaded.missing.push(cfg.src); }));
  }
  for (const [key, cfg] of Object.entries(ASSET_MANIFEST.buildings)) {
    tasks.push(loadSingleImage(cfg.src).then((res) => { loaded.buildings[key] = res; if (!res.ok) loaded.missing.push(cfg.src); }));
  }
  for (const [key, cfg] of Object.entries(ASSET_MANIFEST.heroes)) {
    loaded.heroes[key] = { idle: null, attack: null };
    tasks.push(loadSingleImage(cfg.idleSrc).then((res) => { loaded.heroes[key].idle = res; if (!res.ok) loaded.missing.push(cfg.idleSrc); }));
  }
  await Promise.all(tasks);
  return loaded;
}
