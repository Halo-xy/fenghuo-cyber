/**
 * 《烽火部落》5.0 全套 30 份高清独立美术素材清单与 .glb 真 3D 扩展口
 * 全部以独立高清 PNG 文件按需加载（彻底告别单文件低清压图）
 */

export const MAP_ASSETS = {
  village_base: {
    src: './assets/map/village_base.webp',
    worldWidth: 1920,
    worldHeight: 1080,
    // 底图中 36×36 45° 阳光绿野菱形可建草坪四顶点（相对底图中心 960, 540；单格宽约 37.1px）
    meadowCorners: {
      top: { wx: 0, wy: -348 },
      right: { wx: 668, wy: -42 },
      bottom: { wx: 0, wy: 344 },
      left: { wx: -668, wy: -42 },
    },
    safeBottomY: 412,
  },
  enemy_base: {
    src: './assets/map/enemy_base.webp',
    worldWidth: 1920,
    worldHeight: 1080,
    // 敌方黄昏秋野高地菱形可建草坪四顶点（相对底图中心 960, 540，内收留白不压秋林）
    meadowCorners: {
      top: { wx: 0, wy: -366 },
      right: { wx: 636, wy: 20 },
      bottom: { wx: 0, wy: 400 },
      left: { wx: -640, wy: 20 },
    },
    safeBottomY: 446,
  },
};

export const SPLASH_COVER_URL = './assets/map/splash_cover.webp';

export const UI_CLOUD_URLS = {
  a: './assets/ui/cloud_bank_a.webp',
  b: './assets/ui/cloud_bank_b.webp',
};

export const TOWNHALL_TIER_URLS = {
  1: './assets/buildings/townhall_lv1.webp',
  2: './assets/buildings/townhall_lv2.webp',
  3: './assets/buildings/townhall_lv3.webp',
  4: './assets/buildings/townhall_lv4.webp',
  5: './assets/buildings/townhall_lv5.webp',
};

export const BUILDING_URLS = {
  townhall: './assets/buildings/townhall_lv1.webp',
  builderhut: './assets/buildings/builderhut.webp',
  tavern: './assets/buildings/tavern.webp',
  goldmine: './assets/buildings/goldmine.webp',
  collector: './assets/buildings/collector.webp',
  goldstorage: './assets/buildings/goldstorage.webp',
  elixirstorage: './assets/buildings/elixirstorage.webp',
  barracks: './assets/buildings/barracks.webp',
  lab: './assets/buildings/lab.webp',
  wall: './assets/buildings/wall.webp',
  cannon: './assets/buildings/cannon.webp',
  archertower: './assets/buildings/archertower.webp',
  mortar: './assets/buildings/mortar.webp',
  wizardtower: './assets/buildings/wizardtower.webp',
};

// 4 座核心防御炮台：固定光影底座 WebP + 独立四方向(SE/SW/NE/NW)旋转炮头横条（底座与阴影永不翻转！）
export const TURRET_PART_ASSETS = {
  cannon: {
    base: './assets/buildings/cannon_base.webp',
    turretDirs: './assets/buildings/cannon_turret_dirs.webp',
    pivotYRatio: 0.42,
    headScale: 0.94,
    recoilPx: 5.2,
    muzzleRadius: 0.34,
  },
  archertower: {
    base: './assets/buildings/archertower_base.webp',
    turretDirs: './assets/buildings/archertower_turret_dirs.webp',
    pivotYRatio: 0.15,
    headScale: 0.64,
    recoilPx: 3.0,
    muzzleRadius: 0.28,
  },
  mortar: {
    base: './assets/buildings/mortar_base.webp',
    turretDirs: './assets/buildings/mortar_turret_dirs.webp',
    pivotYRatio: 0.36,
    headScale: 0.76,
    recoilPx: 4.4,
    muzzleRadius: 0.26,
  },
  wizardtower: {
    base: './assets/buildings/wizardtower_base.webp',
    turretDirs: './assets/buildings/wizardtower_turret_dirs.webp',
    pivotYRatio: 0.13,
    headScale: 0.62,
    recoilPx: 2.6,
    muzzleRadius: 0.24,
    muzzleYOffsetRatio: 0.02,
  },
};

// v17 高阶真 3D 独立跨代建筑外观（全部按需懒加载，严禁塞进 Stage 1 首屏！）
export const TIERED_BUILDING_URLS = {
  wall: {
    2: './assets/buildings/wall_t2.webp',
    3: './assets/buildings/wall_t3.webp',
  },
  goldmine: {
    2: './assets/buildings/goldmine_t2.webp',
  },
  collector: {
    2: './assets/buildings/collector_t2.webp',
  },
};

// v17 4 座防御塔 tier2(Lv3~4 赛博紫晶重装) / tier3(Lv5 鎏金终极满阶) 独立底座与四向炮头横条
export const TIERED_TURRET_PART_ASSETS = {
  cannon: {
    2: { base: './assets/buildings/cannon_base_t2.webp', turretDirs: './assets/buildings/cannon_t2_turret_dirs.webp', pivotYRatio: 0.36, headScale: 0.94, recoilPx: 5.6, muzzleRadius: 0.36 },
    3: { base: './assets/buildings/cannon_base_t3.webp', turretDirs: './assets/buildings/cannon_t3_turret_dirs.webp', pivotYRatio: 0.36, headScale: 0.98, recoilPx: 6.2, muzzleRadius: 0.38 },
  },
  archertower: {
    2: { base: './assets/buildings/archertower_base_t2.webp', turretDirs: './assets/buildings/archertower_t2_turret_dirs.webp', pivotYRatio: 0.18, headScale: 0.66, recoilPx: 3.4, muzzleRadius: 0.29 },
    3: { base: './assets/buildings/archertower_base_t3.webp', turretDirs: './assets/buildings/archertower_t3_turret_dirs.webp', pivotYRatio: 0.18, headScale: 0.72, recoilPx: 3.8, muzzleRadius: 0.30 },
  },
  mortar: {
    2: { base: './assets/buildings/mortar_base_t2.webp', turretDirs: './assets/buildings/mortar_t2_turret_dirs.webp', pivotYRatio: 0.35, headScale: 0.80, recoilPx: 4.8, muzzleRadius: 0.28 },
    3: { base: './assets/buildings/mortar_base_t3.webp', turretDirs: './assets/buildings/mortar_t3_turret_dirs.webp', pivotYRatio: 0.35, headScale: 0.84, recoilPx: 5.4, muzzleRadius: 0.30 },
  },
  wizardtower: {
    2: { base: './assets/buildings/wizardtower_base_t2.webp', turretDirs: './assets/buildings/wizardtower_t2_turret_dirs.webp', pivotYRatio: 0.16, headScale: 0.68, recoilPx: 3.0, muzzleRadius: 0.26, muzzleYOffsetRatio: 0.02 },
    3: { base: './assets/buildings/wizardtower_base_t3.webp', turretDirs: './assets/buildings/wizardtower_t3_turret_dirs.webp', pivotYRatio: 0.16, headScale: 0.72, recoilPx: 3.4, muzzleRadius: 0.28, muzzleYOffsetRatio: 0.02 },
  },
};

export const HERO_URLS = {
  poppy: './assets/heroes/poppy.webp',
  seraphine: './assets/heroes/seraphine.webp',
  jax: './assets/heroes/jax.webp',
  shaco: './assets/heroes/shaco.webp',
  jinx: './assets/heroes/jinx.webp',
  vayne: './assets/heroes/vayne.webp',
  veigar: './assets/heroes/veigar.webp',
  shyvana: './assets/heroes/shyvana.webp',
  leona: './assets/heroes/leona.webp',
  zeri: './assets/heroes/zeri.webp',
  draven: './assets/heroes/draven.webp',
  elise: './assets/heroes/elise.webp',
  neeko: './assets/heroes/neeko.webp',
  sejuani: './assets/heroes/sejuani.webp',
  zed: './assets/heroes/zed.webp',
  aphelios: './assets/heroes/aphelios.webp',
  kobuko: './assets/heroes/kobuko.webp',
  garen: './assets/heroes/garen.webp',
  viego: './assets/heroes/viego.webp',
  aurora: './assets/heroes/aurora.webp',
};

// 全角色 27 人统一四方向(SE/SW/NE/NW) × 三动作(idle/walk/attack)透明动作表（永久杜绝任何单图纸片翻面）
export const UNIT_SPRITESHEETS = {
  // 20 位赛博之城英雄（1~5 费各 4 位）
  poppy: { image: './assets/heroes/poppy_sheet.webp', meta: './assets/heroes/poppy_sheet.json', category: 'heroes' },
  seraphine: { image: './assets/heroes/seraphine_sheet.webp', meta: './assets/heroes/seraphine_sheet.json', category: 'heroes' },
  jax: { image: './assets/heroes/jax_sheet.webp', meta: './assets/heroes/jax_sheet.json', category: 'heroes' },
  shaco: { image: './assets/heroes/shaco_sheet.webp', meta: './assets/heroes/shaco_sheet.json', category: 'heroes' },
  jinx: { image: './assets/heroes/jinx_sheet.webp', meta: './assets/heroes/jinx_sheet.json', category: 'heroes' },
  vayne: { image: './assets/heroes/vayne_sheet.webp', meta: './assets/heroes/vayne_sheet.json', category: 'heroes' },
  veigar: { image: './assets/heroes/veigar_sheet.webp', meta: './assets/heroes/veigar_sheet.json', category: 'heroes' },
  shyvana: { image: './assets/heroes/shyvana_sheet.webp', meta: './assets/heroes/shyvana_sheet.json', category: 'heroes' },
  leona: { image: './assets/heroes/leona_sheet.webp', meta: './assets/heroes/leona_sheet.json', category: 'heroes' },
  zeri: { image: './assets/heroes/zeri_sheet.webp', meta: './assets/heroes/zeri_sheet.json', category: 'heroes' },
  draven: { image: './assets/heroes/draven_sheet.webp', meta: './assets/heroes/draven_sheet.json', category: 'heroes' },
  elise: { image: './assets/heroes/elise_sheet.webp', meta: './assets/heroes/elise_sheet.json', category: 'heroes' },
  neeko: { image: './assets/heroes/neeko_sheet.webp', meta: './assets/heroes/neeko_sheet.json', category: 'heroes' },
  sejuani: { image: './assets/heroes/sejuani_sheet.webp', meta: './assets/heroes/sejuani_sheet.json', category: 'heroes' },
  zed: { image: './assets/heroes/zed_sheet.webp', meta: './assets/heroes/zed_sheet.json', category: 'heroes' },
  aphelios: { image: './assets/heroes/aphelios_sheet.webp', meta: './assets/heroes/aphelios_sheet.json', category: 'heroes' },
  kobuko: { image: './assets/heroes/kobuko_sheet.webp', meta: './assets/heroes/kobuko_sheet.json', category: 'heroes' },
  garen: { image: './assets/heroes/garen_sheet.webp', meta: './assets/heroes/garen_sheet.json', category: 'heroes' },
  viego: { image: './assets/heroes/viego_sheet.webp', meta: './assets/heroes/viego_sheet.json', category: 'heroes' },
  aurora: { image: './assets/heroes/aurora_sheet.webp', meta: './assets/heroes/aurora_sheet.json', category: 'heroes' },
  // 1 位迷你建筑工人（走路 + 工地挥锤施工）
  builder: { image: './assets/units/builder_sheet.webp', meta: './assets/units/builder_sheet.json', category: 'units' },
  // 3 种部落小兵
  barbarian: { image: './assets/troops/barbarian_sheet.webp', meta: './assets/troops/barbarian_sheet.json', category: 'troops' },
  archer: { image: './assets/troops/archer_sheet.webp', meta: './assets/troops/archer_sheet.json', category: 'troops' },
  wallbreaker: { image: './assets/troops/wallbreaker_sheet.webp', meta: './assets/troops/wallbreaker_sheet.json', category: 'troops' },
  // 3 种敌方怪物（侦察小怪 / 守城卫兵 / 熔核首领）
  scout: { image: './assets/monsters/scout_sheet.webp', meta: './assets/monsters/scout_sheet.json', category: 'monsters' },
  guardian: { image: './assets/monsters/guardian_sheet.webp', meta: './assets/monsters/guardian_sheet.json', category: 'monsters' },
  boss_mech: { image: './assets/monsters/boss_mech_sheet.webp', meta: './assets/monsters/boss_mech_sheet.json', category: 'monsters' },
};

// 兼容旧引用导出（全部 20 位赛博英雄动作表）
export const HERO_SPRITESHEETS = Object.fromEntries(
  Object.keys(HERO_URLS).map((hid) => [hid, UNIT_SPRITESHEETS[hid]])
);

export const TROOP_URLS = {
  barbarian: './assets/troops/barbarian.webp',
  archer: './assets/troops/archer.webp',
  wallbreaker: './assets/troops/wallbreaker.webp',
};

export const MONSTER_URLS = {
  scout: './assets/monsters/scout.webp',
  guardian: './assets/monsters/guardian.webp',
  boss_mech: './assets/monsters/boss_mech.webp',
};

export const UNIT_URLS = {
  builder: './assets/units/builder.webp',
};

export const OBSTACLE_URLS = {
  bush: './assets/obstacles/bush.webp',
  rock: './assets/obstacles/rock.webp',
  ruin: './assets/obstacles/ruin.webp',
};

// 预留外部 .glb 真 3D 模型升级接口（后续只需将 .glb 放入 assets/models/ 并开启 3D 适配层即可无缝替换）
export const MODEL3D_URLS = {
  townhall_lv1: './assets/models/townhall_lv1.glb',
  townhall_lv5: './assets/models/townhall_lv5.glb',
  cannon: './assets/models/cannon.glb',
  jinx: './assets/models/hero_jinx.glb',
  poppy: './assets/models/hero_poppy.glb',
};

// 36×36 精确格子与像素闭环比例尺（大本营 1→5 级高度严格递增 114→120→126→135→145px，常规建筑严守逻辑格！）
export const BUILDING_VISUAL_META = {
  townhall_1: { drawW: 104, anchorY: 0.79 },
  townhall_2: { drawW: 128, anchorY: 0.80 },
  townhall_3: { drawW: 134, anchorY: 0.81 },
  townhall_4: { drawW: 136, anchorY: 0.81 },
  townhall_5: { drawW: 141, anchorY: 0.82 },
  builderhut: { drawW: 64, anchorY: 0.78 },
  tavern: { drawW: 68, anchorY: 0.79 },
  goldmine: { drawW: 66, anchorY: 0.78 },
  collector: { drawW: 60, anchorY: 0.79 },
  goldstorage: { drawW: 64, anchorY: 0.78 },
  elixirstorage: { drawW: 64, anchorY: 0.79 },
  barracks: { drawW: 70, anchorY: 0.79 },
  lab: { drawW: 70, anchorY: 0.79 },
  wall: { drawW: 41, anchorY: 0.75 },
  cannon: { drawW: 74, anchorY: 0.77 },
  archertower: { drawW: 54, anchorY: 0.84 },
  mortar: { drawW: 68, anchorY: 0.78 },
  wizardtower: { drawW: 56, anchorY: 0.84 },
};

// 保持 v5-demo 兼容导出
export const ASSET_MANIFEST = {
  map: {
    village_base: {
      src: '../assets/map/village_base.png',
      label: '赛博之城阳光绿野大地图',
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
