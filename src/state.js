// 《烽火部落：赛博之城》5.0 核心游戏状态机（单主线瘦身版：1~5 级赛博建城 + 金铲铲赛博英雄养成 + 攻城打怪通关）
// 纯原生 ES Module，零外部依赖，全新 5.0 存档格式（不再兼容旧版杂乱模式存档）

import {
  LEGACY_GRID_SIZE,
  GRID_SIZE,
  TOWNHALL_TIERS,
  OBSTACLES,
  DEFAULT_VILLAGE_OBSTACLES,
  HERO_COST_META,
  BUILDINGS,
  TROOPS,
  TROOP_ORDER,
  SPELLS,
  SPELL_ORDER,
  HEROES,
  HERO_ORDER,
  QUESTS,
  CAMPAIGN_LEVELS,
  computeActiveTraits,
  getLeague,
} from './config.js';

export const STORAGE_KEY = 'fenghuo_cyber_v5';
export const BACKUP_STORAGE_KEY = 'fenghuo_cyber_v5_backup';
const SAVE_CODE_PREFIX = 'FHBL5:';
const IDB_DB_NAME = 'fenghuo_cyber_v5_idb';
const IDB_STORE_NAME = 'saves';
const IDB_RECORD_KEY = 'fenghuo_cyber_v5';
const IDB_THROTTLE_MS = 1200;
export const BENCH_MAX_SIZE = 18;
const SHOP_OFFER_COUNT = 5;
const SHOP_ROLL_GOLD_COST = 120;
const SHOP_ROLL_CHIP_COST = 15;

let _activeSaveSource = 'fresh';
let _lastSavedAt = 0;
let _idbThrottleTimer = null;
let _idbPendingRecord = null;
let _idbLastWriteMs = 0;
let _idbDbPromise = null;
let _idbQueue = Promise.resolve();

function fnv1aHash(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function safeStorageGet(key) {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // 忽略无存储权限环境
  }
  return null;
}

function safeStorageSet(key, val) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, val);
      return true;
    }
  } catch {
    // 忽略存储配额或隐私模式异常
  }
  return false;
}

function safeStorageRemove(key) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
      return true;
    }
  } catch {
    // 忽略无存储权限环境
  }
  return false;
}

function isIndexedDBSupported() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null && typeof indexedDB.open === 'function';
  } catch {
    return false;
  }
}

function openSaveIdb() {
  if (!isIndexedDBSupported()) return Promise.resolve(null);
  if (_idbDbPromise) return _idbDbPromise;
  _idbDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_DB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
            db.createObjectStore(IDB_STORE_NAME);
          }
        } catch {
          // 忽略建表异常
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          try { db.close(); } catch {}
          _idbDbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        _idbDbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        _idbDbPromise = null;
        resolve(null);
      };
    } catch {
      _idbDbPromise = null;
      resolve(null);
    }
  });
  return _idbDbPromise;
}

function enqueueIdbTask(taskFn) {
  _idbQueue = _idbQueue.then(taskFn, taskFn).catch(() => null);
  return _idbQueue;
}

function writeIdbRecord(record) {
  if (!isIndexedDBSupported()) return Promise.resolve(false);
  return enqueueIdbTask(async () => {
    const db = await openSaveIdb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IDB_STORE_NAME);
        store.put(record, IDB_RECORD_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        _idbDbPromise = null;
        resolve(false);
      }
    });
  });
}

function clearIdbRecord() {
  if (!isIndexedDBSupported()) return Promise.resolve(false);
  return enqueueIdbTask(async () => {
    const db = await openSaveIdb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IDB_STORE_NAME);
        store.delete(IDB_RECORD_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        _idbDbPromise = null;
        resolve(false);
      }
    });
  });
}

function readIdbRecord() {
  if (!isIndexedDBSupported()) return Promise.resolve(null);
  return enqueueIdbTask(async () => {
    const db = await openSaveIdb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, 'readonly');
        const store = tx.objectStore(IDB_STORE_NAME);
        const req = store.get(IDB_RECORD_KEY);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      } catch {
        _idbDbPromise = null;
        resolve(null);
      }
    });
  });
}

function isValidRawState(parsed) {
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Number(parsed.version) !== 5 ||
    !Array.isArray(parsed.buildings)
  ) {
    return false;
  }
  const thSize = BUILDINGS.townhall.size;
  return parsed.buildings.some((b) => {
    if (!b || typeof b !== 'object' || b.type !== 'townhall') return false;
    const x = Math.floor(Number(b.x));
    const y = Math.floor(Number(b.y));
    return (
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      x >= 0 &&
      y >= 0 &&
      x + thSize <= GRID_SIZE &&
      y + thSize <= GRID_SIZE
    );
  });
}

function parsePrimaryRecord(rawStr) {
  if (!rawStr || typeof rawStr !== 'string') return null;
  try {
    const parsed = JSON.parse(rawStr);
    if (!isValidRawState(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseBackupRecord(rawStr) {
  if (!rawStr || typeof rawStr !== 'string') return null;
  try {
    const wrapper = JSON.parse(rawStr);
    if (!wrapper || typeof wrapper !== 'object' || Number(wrapper.v) !== 5) return null;
    if (typeof wrapper.payload !== 'string' || typeof wrapper.hash !== 'string') return null;
    if (fnv1aHash(wrapper.payload) !== wrapper.hash) return null;
    const parsed = JSON.parse(wrapper.payload);
    if (!isValidRawState(parsed)) return null;
    return {
      savedAt: Number(wrapper.savedAt) || 0,
      hash: wrapper.hash,
      parsed,
    };
  } catch {
    return null;
  }
}

function makeBuilding(id, type, x, y, level = 1, stored = 0) {
  return {
    id,
    type,
    x,
    y,
    level,
    status: 'idle', // 'idle' | 'building' | 'upgrading'
    finishAt: 0,
    buildDurationSec: 0,
    stored,
  };
}

function getHeroGoldPrice(heroId, discountRatio = 1) {
  const cfg = HEROES[heroId];
  const cost = cfg ? cfg.cost : 1;
  const base = HERO_COST_META[cost]?.goldPrice || 100;
  return Math.max(40, Math.round((base * discountRatio) / 10) * 10);
}

function weightedPickHeroId(thLevel, highTierBoost = false) {
  const thIdx = Math.max(0, Math.min(4, Math.round(thLevel || 1) - 1));
  const pool = [];
  let totalWeight = 0;

  for (const hid of HERO_ORDER) {
    const cfg = HEROES[hid];
    let w = cfg.shopWeightByTH[thIdx] || 0;
    if (highTierBoost) {
      if (cfg.cost >= 4) w = Math.max(12, w * 2.4);
      else if (cfg.cost === 3) w = Math.max(18, w * 1.6);
      else if (cfg.cost === 1) w = Math.max(4, Math.round(w * 0.45));
    }
    if (w > 0) {
      pool.push({ hid, w });
      totalWeight += w;
    }
  }

  if (totalWeight <= 0) return HERO_ORDER[0];
  let r = Math.random() * totalWeight;
  for (const item of pool) {
    r -= item.w;
    if (r <= 0) return item.hid;
  }
  return pool[pool.length - 1].hid;
}

function buildShopOffers(thLevel, { discountRatio = 1, highTierBoost = false, hackedBonus = '' } = {}) {
  const offers = [];
  for (let i = 0; i < SHOP_OFFER_COUNT; i++) {
    const heroId = weightedPickHeroId(thLevel, highTierBoost);
    const originalCostGold = getHeroGoldPrice(heroId, 1);
    const costGold = getHeroGoldPrice(heroId, discountRatio);
    offers.push({
      index: i,
      heroId,
      costGold,
      originalCostGold,
      costChips: 0,
      purchased: false,
      hackedBonus,
    });
  }
  return offers;
}

function createInitialShop(thLevel = 1) {
  // 开局商店保证包含 金克丝(射手) + 泽丽(突袭) + 波比(肉盾)，方便新玩家招募第 2 位主力或凑合星
  const offers = buildShopOffers(thLevel);
  const starterIds = ['jinx', 'zeri', 'poppy'];
  for (let i = 0; i < starterIds.length; i++) {
    const hid = starterIds[i];
    offers[i] = {
      index: i,
      heroId: hid,
      costGold: getHeroGoldPrice(hid, 1),
      originalCostGold: getHeroGoldPrice(hid, 1),
      costChips: 0,
      purchased: false,
      hackedBonus: '',
    };
  }
  return {
    offers,
    freeRerolls: 2,
    locked: false,
  };
}

function createDefaultObstacles(buildings = []) {
  const list = [];
  for (const item of DEFAULT_VILLAGE_OBSTACLES || []) {
    const cfg = OBSTACLES[item.kind];
    if (!cfg) continue;
    if (!canPlaceBuilding(buildings, item.x, item.y, cfg.size)) continue;
    list.push({ id: item.id, kind: item.kind, x: item.x, y: item.y, size: cfg.size });
  }
  return list;
}

export function createInitialState() {
  const now = Date.now();
  const centerTh = Math.floor((GRID_SIZE - BUILDINGS.townhall.size) / 2);
  // 真正的《部落冲突》白手起家开局：草坪上只有 1 座 1 级赛博大本营 + 1 座 1 级建筑工人小屋（留 1 格呼吸通道），0 小兵、0 英雄！
  const initBuildings = [
    makeBuilding('b_1', 'townhall', centerTh, centerTh, 1, 0),
    makeBuilding('b_2', 'builderhut', centerTh + 4, centerTh + 2, 1, 0),
  ];
  return {
    version: 5,
    gridSize: GRID_SIZE,
    villageName: '烽火部落',
    gold: 900,
    elixir: 750,
    gems: 80,
    chips: 100,
    builders: 1,
    trophies: 0,
    commanderLevel: 1,
    commanderXp: 0,
    tutorialStep: 0,
    tutorialRewardClaimed: false,
    guidesSeen: {},
    nextBuildingId: 30,
    nextHeroUid: 10,
    buildings: initBuildings,
    // 草坪边缘待开荒障碍物（灌木 / 岩石 / 无底座赛博残骸，清理可获 1~3 颗宝石）
    obstacles: createDefaultObstacles(initBuildings),
    // 严格零凭空刷兵：未建起赛博兵营并亲手训练前，士兵数量为 0
    army: {
      barbarian: 0,
      archer: 0,
      wallbreaker: 0,
    },
    spells: {
      rage: 0,
      heal: 0,
    },
    troopLevels: {
      barbarian: 1,
      archer: 1,
      wallbreaker: 1,
    },
    trainingQueue: [],
    // 严格零凭空英雄：未建起英雄酒馆并亲手招募前，已拥有英雄为 0
    heroBench: [],
    heroSquad: [],
    heroCodex: {},
    shop: createInitialShop(1),
    campaignStars: {},
    defenseWins: 0,
    claimedQuests: {},
    stats: {
      resourcesCollected: 0,
      goldLooted: 0,
      elixirLooted: 0,
      troopsTrained: 0,
      spellsBrewed: 0,
      troopUpgrades: 0,
      buildingsBuilt: 0,
      buildingsUpgraded: 0,
      attacksPlayed: 0,
      attacksWon: 0,
      threeStarWins: 0,
      defensesPlayed: 0,
      defenseWins: 0,
      bestTrophies: 0,
      heroesRecruited: 0,
      heroStarUps: 0,
      maxHeroStar: 1,
      monstersKilled: 0,
      bossesKilled: 0,
      xpGained: 0,
    },
    lastTickMs: now,
  };
}

function normalizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object' || Number(raw.version) !== 5 || !Array.isArray(raw.buildings)) {
    return base;
  }

  const state = {
    ...base,
    version: 5,
    gridSize: GRID_SIZE,
    villageName:
      typeof raw.villageName === 'string' && raw.villageName.trim()
        ? raw.villageName.trim().slice(0, 16)
        : base.villageName,
    gold: Math.max(0, Math.floor(Number(raw.gold) || 0)),
    elixir: Math.max(0, Math.floor(Number(raw.elixir) || 0)),
    gems: Math.max(0, Math.floor(Number(raw.gems) || 0)),
    chips:
      typeof raw.chips === 'number' && !Number.isNaN(raw.chips)
        ? Math.max(0, Math.floor(raw.chips))
        : base.chips,
    builders: Math.max(1, Math.min(5, Math.floor(Number(raw.builders) || base.builders))),
    trophies: Math.max(0, Math.floor(Number(raw.trophies) || 0)),
    commanderLevel: Math.max(1, Math.min(50, Math.floor(Number(raw.commanderLevel) || 1))),
    commanderXp: Math.max(0, Math.floor(Number(raw.commanderXp) || 0)),
    tutorialStep: typeof raw.tutorialStep === 'number' ? raw.tutorialStep : base.tutorialStep,
    tutorialRewardClaimed: Boolean(raw.tutorialRewardClaimed),
    guidesSeen: raw.guidesSeen && typeof raw.guidesSeen === 'object' ? { ...raw.guidesSeen } : {},
    nextBuildingId: Math.max(30, Math.floor(Number(raw.nextBuildingId) || 30)),
    nextHeroUid: Math.max(10, Math.floor(Number(raw.nextHeroUid) || 10)),
    buildings: [],
    army: { ...base.army },
    spells: { ...base.spells },
    troopLevels: { ...base.troopLevels },
    trainingQueue: [],
    heroBench: [],
    heroSquad: [],
    heroCodex: raw.heroCodex && typeof raw.heroCodex === 'object' ? { ...raw.heroCodex } : {},
    shop: null,
    campaignStars: raw.campaignStars && typeof raw.campaignStars === 'object' ? { ...raw.campaignStars } : {},
    defenseWins: Math.max(0, Math.floor(Number(raw.defenseWins) || 0)),
    claimedQuests: raw.claimedQuests && typeof raw.claimedQuests === 'object' ? { ...raw.claimedQuests } : {},
    stats: { ...base.stats, ...(raw.stats && typeof raw.stats === 'object' ? raw.stats : {}) },
    lastTickMs: Number(raw.lastTickMs) > 0 ? Number(raw.lastTickMs) : Date.now(),
  };

  // 校验并清洗建筑列表（兼容 18x18 / 26x26 老存档与旧进度码：自动整体居中平移 +5 格至 36x36 大营地，零丢档零重叠）
  const rawGridSize = Math.floor(Number(raw.gridSize) || LEGACY_GRID_SIZE);
  const gridShift = rawGridSize > 0 && rawGridSize < GRID_SIZE ? Math.floor((GRID_SIZE - rawGridSize) / 2) : 0;
  const seenIds = new Set();
  for (const b of raw.buildings) {
    if (!b || typeof b !== 'object' || !BUILDINGS[b.type]) continue;
    const cfg = BUILDINGS[b.type];
    const x = Math.floor(Number(b.x)) + gridShift;
    const y = Math.floor(Number(b.y)) + gridShift;
    if (!canPlaceBuilding(state.buildings, x, y, cfg.size)) continue;
    let id = typeof b.id === 'string' && b.id ? b.id : `b_${state.nextBuildingId++}`;
    if (seenIds.has(id)) id = `b_${state.nextBuildingId++}`;
    seenIds.add(id);

    const level = Math.max(1, Math.min(cfg.levels.length, Math.floor(Number(b.level) || 1)));
    const status = b.status === 'building' || b.status === 'upgrading' ? b.status : 'idle';
    const finishAt = status === 'idle' ? 0 : Math.max(0, Number(b.finishAt) || 0);
    const buildDurationSec = status === 'idle' ? 0 : Math.max(1, Number(b.buildDurationSec) || 1);
    const stored = Math.max(0, Number(b.stored) || 0);

    state.buildings.push({ id, type: b.type, x, y, level, status, finishAt, buildDurationSec, stored });
  }

  if (!state.buildings.some((b) => b.type === 'townhall')) {
    return base;
  }

  // 清洗草坪边缘障碍物：若老存档刚从 26×26 扩图到 36×36，把原本贴旧边的障碍物自然外移到 36×36 最外圈，绝不插在新草坪正中间挡建城！
  if (Array.isArray(raw.obstacles) && gridShift === 0) {
    const cleanObs = [];
    const seenObs = new Set();
    for (const o of raw.obstacles) {
      if (!o || typeof o !== 'object' || !OBSTACLES[o.kind]) continue;
      const cfg = OBSTACLES[o.kind];
      const ox = Math.floor(Number(o.x));
      const oy = Math.floor(Number(o.y));
      if (!canPlaceBuilding(state.buildings, ox, oy, cfg.size, null, cleanObs)) continue;
      let oid = typeof o.id === 'string' && o.id ? o.id : `obs_${cleanObs.length + 1}`;
      if (seenObs.has(oid)) oid = `obs_${cleanObs.length + 1}_${ox}_${oy}`;
      seenObs.add(oid);
      cleanObs.push({ id: oid, kind: o.kind, x: ox, y: oy, size: cfg.size });
    }
    state.obstacles = cleanObs;
  } else {
    // 扩图迁移或首次补充障碍物：按 36×36 最外圈清爽排布（若原存档已清理过部分障碍物则保留对应上限，绝不塞满中庭）
    const freshOuter = createDefaultObstacles(state.buildings);
    if (Array.isArray(raw.obstacles) && raw.obstacles.length === 0) {
      state.obstacles = [];
    } else {
      state.obstacles = freshOuter;
    }
  }

  for (const tid of TROOP_ORDER) {
    state.army[tid] = Math.max(0, Math.floor(Number(raw.army?.[tid]) || 0));
    state.troopLevels[tid] = Math.max(1, Math.min(5, Math.floor(Number(raw.troopLevels?.[tid]) || 1)));
  }

  for (const sid of SPELL_ORDER) {
    state.spells[sid] = Math.max(0, Math.floor(Number(raw.spells?.[sid]) || 0));
  }

  if (Array.isArray(raw.trainingQueue)) {
    for (const item of raw.trainingQueue) {
      if (!item || !TROOPS[item.troopId]) continue;
      const dur = Math.max(1, Number(item.durationSec) || TROOPS[item.troopId].trainTimeSec);
      const rem = Math.max(0, Math.min(dur, Number(item.remainingSec) || dur));
      state.trainingQueue.push({ troopId: item.troopId, durationSec: dur, remainingSec: rem });
    }
  }

  if (Array.isArray(raw.heroBench) && raw.heroBench.length > 0) {
    const seenHeroUids = new Set();
    for (const h of raw.heroBench) {
      if (!h || !HEROES[h.heroId]) continue;
      let uid = typeof h.uid === 'string' && h.uid ? h.uid : `h_${state.nextHeroUid++}`;
      if (seenHeroUids.has(uid)) uid = `h_${state.nextHeroUid++}`;
      seenHeroUids.add(uid);
      const star = Math.max(1, Math.min(3, Math.floor(Number(h.star) || 1)));
      const item = { uid, heroId: h.heroId, star };
      if (Number.isFinite(Number(h.paidGold)) && Number(h.paidGold) >= 0) {
        item.paidGold = Math.floor(Number(h.paidGold));
      }
      state.heroBench.push(item);
    }
  }

  if (state.heroBench.length > 0) {
    const validUids = new Set(state.heroBench.map((h) => h.uid));
    const limit = getHeroSquadLimit(state);
    if (Array.isArray(raw.heroSquad)) {
      for (const uid of raw.heroSquad) {
        if (validUids.has(uid) && !state.heroSquad.includes(uid) && state.heroSquad.length < limit) {
          state.heroSquad.push(uid);
        }
      }
    }
    if (state.heroSquad.length === 0) {
      for (const h of state.heroBench.slice(0, limit)) {
        state.heroSquad.push(h.uid);
      }
    }
  }

  // 老存档保护：若草坪上缺建筑工人小屋，在不冲突的空地上平滑补 1 座，绝不删减原存档资源与进度！
  const thBuilding = state.buildings.find((b) => b.type === 'townhall');
  const thX = thBuilding ? thBuilding.x : Math.floor((GRID_SIZE - 3) / 2);
  const thY = thBuilding ? thBuilding.y : Math.floor((GRID_SIZE - 3) / 2);
  if (!state.buildings.some((b) => b.type === 'builderhut')) {
    const hutSpot = findNearestValidSpot(state.buildings, 2, thX + 4, thY + 2, state.obstacles, 1);
    if (hutSpot) {
      state.buildings.push(makeBuilding(`b_${state.nextBuildingId++}`, 'builderhut', hutSpot.x, hutSpot.y, 1, 0));
    }
  }
  const hutCount = state.buildings.filter((b) => b.type === 'builderhut' && b.status !== 'building').length;
  const isFreshUnusedSave =
    state.tutorialStep === 0 &&
    state.buildings.length <= 2 &&
    (state.trophies || 0) === 0 &&
    state.heroBench.length === 0 &&
    getTHLevel(state) === 1;
  if (isFreshUnusedSave) {
    state.builders = Math.max(1, Math.min(5, hutCount));
  } else if (hutCount > state.builders) {
    state.builders = Math.min(5, hutCount);
  }
  // 老存档若已过新手期且原本拥有英雄但草坪缺英雄酒馆，同样在空地平滑补 1 座 1 级英雄酒馆方便英雄巡逻与管理
  if (state.tutorialStep >= 99 && state.heroBench.length > 0 && !state.buildings.some((b) => b.type === 'tavern')) {
    const tavSpot = findNearestValidSpot(state.buildings, 2, thX - 3, thY + 2, state.obstacles, 1);
    if (tavSpot) {
      state.buildings.push(makeBuilding(`b_${state.nextBuildingId++}`, 'tavern', tavSpot.x, tavSpot.y, 1, 0));
    }
  }

  let maxStar = state.stats.maxHeroStar || 1;
  const cleanCodex = {};
  if (state.heroCodex && typeof state.heroCodex === 'object') {
    for (const [hid, stv] of Object.entries(state.heroCodex)) {
      if (HEROES[hid]) {
        const s = Math.max(1, Math.min(3, Math.floor(Number(stv) || 1)));
        cleanCodex[hid] = s;
      }
    }
  }
  for (const h of state.heroBench) {
    if (h.star > maxStar) maxStar = h.star;
    if (HEROES[h.heroId]) {
      cleanCodex[h.heroId] = Math.max(cleanCodex[h.heroId] || 0, h.star);
    }
  }
  state.heroCodex = cleanCodex;
  state.stats.maxHeroStar = maxStar;

  const th = getTHLevel(state);
  if (raw.shop && Array.isArray(raw.shop.offers) && raw.shop.offers.length === SHOP_OFFER_COUNT) {
    const cleanOffers = raw.shop.offers.map((o, i) => {
      const heroId = o && HEROES[o.heroId] ? o.heroId : weightedPickHeroId(th);
      const orig = getHeroGoldPrice(heroId, 1);
      return {
        index: i,
        heroId,
        costGold: Math.max(40, Math.floor(Number(o?.costGold) || orig)),
        originalCostGold: Math.max(40, Math.floor(Number(o?.originalCostGold) || orig)),
        costChips: Math.max(0, Math.floor(Number(o?.costChips) || 0)),
        purchased: !!o?.purchased,
        hackedBonus: '',
      };
    });
    state.shop = {
      offers: cleanOffers,
      freeRerolls: Math.max(0, Math.floor(Number(raw.shop.freeRerolls) || 0)),
      locked: Boolean(raw.shop.locked),
    };
  } else {
    state.shop = createInitialShop(th);
  }

  state.stats.defenseWins = Math.max(state.stats.defenseWins || 0, state.defenseWins);
  return state;
}

export function hasAnyLocalSave() {
  if (parsePrimaryRecord(safeStorageGet(STORAGE_KEY))) return true;
  if (parseBackupRecord(safeStorageGet(BACKUP_STORAGE_KEY))) return true;
  return false;
}

export function getSaveMeta() {
  const hasPrimary = Boolean(parsePrimaryRecord(safeStorageGet(STORAGE_KEY)));
  const backupRec = parseBackupRecord(safeStorageGet(BACKUP_STORAGE_KEY));
  const hasBackup = Boolean(backupRec);
  const lastSavedAt = Math.max(_lastSavedAt || 0, backupRec?.savedAt || 0);
  return {
    hasPrimary,
    hasBackup,
    lastSavedAt,
    idbSupported: isIndexedDBSupported(),
    activeSource: _activeSaveSource,
  };
}

export async function recoverStateFromIndexedDB(timeoutMs = 300) {
  if (!isIndexedDBSupported()) return null;
  const limitMs = Math.max(20, Number(timeoutMs) || 300);
  let timer = null;
  try {
    const record = await Promise.race([
      readIdbRecord(),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), limitMs);
        timer.unref?.();
      }),
    ]);
    if (!record || typeof record !== 'object') return null;

    let parsed = null;
    let savedAt = 0;
    if (typeof record.payload === 'string') {
      if (typeof record.hash === 'string' && fnv1aHash(record.payload) !== record.hash) {
        return null;
      }
      parsed = parsePrimaryRecord(record.payload);
      savedAt = Number(record.savedAt) || 0;
    } else if (isValidRawState(record)) {
      parsed = record;
    }
    if (!parsed) return null;

    const restored = normalizeState(parsed);
    if (savedAt > _lastSavedAt) _lastSavedAt = savedAt;
    _activeSaveSource = 'indexeddb';
    return restored;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function loadState() {
  const primaryParsed = parsePrimaryRecord(safeStorageGet(STORAGE_KEY));
  if (primaryParsed) {
    const normalized = normalizeState(primaryParsed);
    const backupRec = parseBackupRecord(safeStorageGet(BACKUP_STORAGE_KEY));
    if (backupRec?.savedAt && backupRec.savedAt > _lastSavedAt) {
      _lastSavedAt = backupRec.savedAt;
    }
    if (!backupRec) {
      const payload = JSON.stringify(normalized);
      const savedAt = Date.now();
      const hash = fnv1aHash(payload);
      _lastSavedAt = Math.max(_lastSavedAt, savedAt);
      safeStorageSet(BACKUP_STORAGE_KEY, JSON.stringify({ v: 5, savedAt, hash, payload }));
    }
    _activeSaveSource = 'primary';
    return normalized;
  }

  const backupRec = parseBackupRecord(safeStorageGet(BACKUP_STORAGE_KEY));
  if (backupRec) {
    const normalized = normalizeState(backupRec.parsed);
    if (backupRec.savedAt > _lastSavedAt) _lastSavedAt = backupRec.savedAt;
    safeStorageSet(STORAGE_KEY, JSON.stringify(normalized));
    _activeSaveSource = 'backup';
    return normalized;
  }

  const fresh = createInitialState();
  saveState(fresh, { skipIdb: true });
  _activeSaveSource = 'fresh';
  return fresh;
}

export function saveState(state, options = {}) {
  if (!state || state.__isDemoSandbox) return false;
  const { skipIdb = false, flushIdb = false } = options || {};
  try {
    const payload = JSON.stringify(state);
    const savedAt = Date.now();
    const hash = fnv1aHash(payload);
    _lastSavedAt = savedAt;

    const okPrimary = safeStorageSet(STORAGE_KEY, payload);
    const backupJson = JSON.stringify({ v: 5, savedAt, hash, payload });
    const okBackup = safeStorageSet(BACKUP_STORAGE_KEY, backupJson);

    if (!skipIdb && isIndexedDBSupported()) {
      const record = { v: 5, savedAt, hash, payload };
      if (flushIdb) {
        if (_idbThrottleTimer) {
          clearTimeout(_idbThrottleTimer);
          _idbThrottleTimer = null;
        }
        _idbPendingRecord = null;
        _idbLastWriteMs = savedAt;
        writeIdbRecord(record).catch(() => {});
      } else {
        const elapsed = savedAt - _idbLastWriteMs;
        if (!_idbThrottleTimer && elapsed >= IDB_THROTTLE_MS) {
          _idbLastWriteMs = savedAt;
          _idbPendingRecord = null;
          writeIdbRecord(record).catch(() => {});
        } else {
          _idbPendingRecord = record;
          if (!_idbThrottleTimer) {
            const wait = Math.max(50, IDB_THROTTLE_MS - Math.max(0, elapsed));
            _idbThrottleTimer = setTimeout(() => {
              _idbThrottleTimer = null;
              const pending = _idbPendingRecord;
              _idbPendingRecord = null;
              if (pending) {
                _idbLastWriteMs = Date.now();
                writeIdbRecord(pending).catch(() => {});
              }
            }, wait);
            _idbThrottleTimer.unref?.();
          }
        }
      }
    }

    return okPrimary || okBackup;
  } catch {
    return false;
  }
}

export function resetState() {
  if (_idbThrottleTimer) {
    clearTimeout(_idbThrottleTimer);
    _idbThrottleTimer = null;
  }
  _idbPendingRecord = null;
  safeStorageRemove(STORAGE_KEY);
  safeStorageRemove(BACKUP_STORAGE_KEY);
  clearIdbRecord().catch(() => {});
  const fresh = createInitialState();
  saveState(fresh, { flushIdb: true });
  _activeSaveSource = 'fresh';
  return fresh;
}

function utf8ToBase64(str) {
  const encoded = encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, hex) =>
    String.fromCharCode(parseInt(hex, 16))
  );
  if (typeof btoa === 'function') {
    return btoa(encoded);
  }
  return Buffer.from(str, 'utf8').toString('base64');
}

function base64ToUtf8(b64) {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    let pct = '';
    for (let i = 0; i < bin.length; i++) {
      pct += '%' + ('00' + bin.charCodeAt(i).toString(16)).slice(-2);
    }
    return decodeURIComponent(pct);
  }
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function exportSaveCode(state) {
  try {
    const json = JSON.stringify(state);
    return SAVE_CODE_PREFIX + utf8ToBase64(json);
  } catch {
    return '';
  }
}

export function importSaveCode(code) {
  if (typeof code !== 'string') {
    return { ok: false, reason: '请输入有效的存档码' };
  }
  const trimmed = code.replace(/\s+/g, '');
  if (!trimmed) {
    return { ok: false, reason: '存档码不能为空' };
  }
  try {
    const payload = trimmed.startsWith(SAVE_CODE_PREFIX)
      ? trimmed.slice(SAVE_CODE_PREFIX.length)
      : trimmed;
    const json = base64ToUtf8(payload);
    const parsed = JSON.parse(json);
    if (!isValidRawState(parsed)) {
      const msg = '存档版本不匹配或内容不完整（仅支持 v5 有效存档）';
      return { ok: false, reason: msg, message: msg };
    }
    const nextState = normalizeState(parsed);
    nextState.lastTickMs = Date.now();
    saveState(nextState, { flushIdb: true });
    _activeSaveSource = 'primary';
    return { ok: true, state: nextState };
  } catch {
    return { ok: false, reason: '存档码无效或已损坏，请核对后重试' };
  }
}

// ==================== 查询与数值计算函数 ====================

export function getTHLevel(state) {
  const th = state?.buildings?.find((b) => b.type === 'townhall');
  return th ? th.level : 1;
}

export function getMaxBuildingLevelForTH(type, thLevel) {
  const cfg = BUILDINGS[type];
  if (!cfg) return 1;
  if (type === 'townhall') return cfg.levels.length;
  return Math.min(cfg.levels.length, Math.max(1, thLevel + 1));
}

export function getBuildingMaxCount(state, type) {
  const cfg = BUILDINGS[type];
  if (!cfg) return 0;
  const thIdx = Math.max(0, Math.min(cfg.maxCountByTH.length - 1, getTHLevel(state) - 1));
  return cfg.maxCountByTH[thIdx] || 0;
}

export function getStorageCaps(state) {
  let gold = 0;
  let elixir = 0;
  for (const b of state?.buildings || []) {
    if (b.status === 'building') continue;
    const cfg = BUILDINGS[b.type];
    if (!cfg) continue;
    const lvCfg = cfg.levels[b.level - 1];
    if (!lvCfg || !lvCfg.capacity) continue;
    if (b.type === 'townhall') {
      gold += lvCfg.capacity;
      elixir += lvCfg.capacity;
    } else if (b.type === 'goldstorage') {
      gold += lvCfg.capacity;
    } else if (b.type === 'elixirstorage') {
      elixir += lvCfg.capacity;
    }
  }
  return { gold: Math.max(1000, gold), elixir: Math.max(1000, elixir) };
}

export function getArmyCapacity(state) {
  let cap = 0;
  for (const b of state?.buildings || []) {
    if (b.status === 'building') continue;
    if (b.type === 'townhall') {
      const lvCfg = BUILDINGS.townhall.levels[b.level - 1];
      if (lvCfg && lvCfg.outpostSpace) cap += lvCfg.outpostSpace;
    } else if (b.type === 'barracks') {
      const lvCfg = BUILDINGS.barracks.levels[b.level - 1];
      if (lvCfg && lvCfg.campSpace) cap += lvCfg.campSpace;
    }
  }
  return cap;
}

// ==================== 4.0 首领经验与等级成长系统（每级全军血攻 +3%） ====================

export function getCommanderXpNeeded(level = 1) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  return 100 + (lv - 1) * 80 + Math.max(0, lv - 2) * (lv - 1) * 15;
}

export function getCommanderAuraBonus(state) {
  const level = Math.max(1, Math.floor(Number(state?.commanderLevel) || 1));
  const auraPct = level * 3;
  const bonusRatio = Number((auraPct / 100).toFixed(4));
  const mult = Number((1 + bonusRatio).toFixed(4));
  return {
    level,
    auraPct,
    bonusRatio,
    hpMult: mult,
    dpsMult: mult,
  };
}

export function getCommanderXpProgress(state) {
  const level = Math.max(1, Math.floor(Number(state?.commanderLevel) || 1));
  const xp = Math.max(0, Math.floor(Number(state?.commanderXp) || 0));
  const xpForNext = getCommanderXpNeeded(level);
  const pct = Math.max(0, Math.min(100, Math.round((xp / Math.max(1, xpForNext)) * 100)));
  const aura = getCommanderAuraBonus(state);
  return {
    level,
    xp,
    xpForNext,
    remainingXp: Math.max(0, xpForNext - xp),
    pct,
    auraPct: aura.auraPct,
    hpMult: aura.hpMult,
    dpsMult: aura.dpsMult,
  };
}

export function grantCommanderXp(state, amount = 0) {
  if (!state) {
    return {
      ok: false,
      xpAdded: 0,
      oldLevel: 1,
      newLevel: 1,
      leveledUp: false,
      levelsGained: 0,
      levelUps: [],
      rewardGold: 0,
      rewardElixir: 0,
      rewardGems: 0,
      progress: getCommanderXpProgress(null),
    };
  }
  const add = Math.max(0, Math.floor(Number(amount) || 0));
  state.commanderLevel = Math.max(1, Math.floor(Number(state.commanderLevel) || 1));
  state.commanderXp = Math.max(0, Math.floor(Number(state.commanderXp) || 0));
  if (!state.stats || typeof state.stats !== 'object') state.stats = {};

  const oldLevel = state.commanderLevel;
  const levelUps = [];
  let totalGiftGold = 0;
  let totalGiftElixir = 0;
  let totalGiftGems = 0;

  if (add > 0) {
    state.commanderXp += add;
    state.stats.xpGained = (state.stats.xpGained || 0) + add;

    while (state.commanderLevel < 50) {
      const needed = getCommanderXpNeeded(state.commanderLevel);
      if (state.commanderXp < needed) break;
      state.commanderXp -= needed;
      state.commanderLevel += 1;
      const newLv = state.commanderLevel;
      const giftGold = 180 + newLv * 90;
      const giftElixir = 160 + newLv * 80;
      const giftGems = 8 + Math.min(20, newLv * 2);

      state.gold = (state.gold || 0) + giftGold;
      state.elixir = (state.elixir || 0) + giftElixir;
      state.gems = (state.gems || 0) + giftGems;

      totalGiftGold += giftGold;
      totalGiftElixir += giftElixir;
      totalGiftGems += giftGems;
      levelUps.push({
        newLevel: newLv,
        rewardGold: giftGold,
        rewardElixir: giftElixir,
        rewardGems: giftGems,
        auraPct: newLv * 3,
      });
    }
    saveState(state);
  }

  return {
    ok: true,
    xpAdded: add,
    oldLevel,
    newLevel: state.commanderLevel,
    leveledUp: state.commanderLevel > oldLevel,
    levelsGained: state.commanderLevel - oldLevel,
    levelUps,
    rewardGold: totalGiftGold,
    rewardElixir: totalGiftElixir,
    rewardGems: totalGiftGems,
    progress: getCommanderXpProgress(state),
  };
}

function calcBuildXp(type, level, wasUpgrade) {
  const lv = Math.max(1, Number(level) || 1);
  if (type === 'wall') return wasUpgrade ? lv * 6 : 4;
  if (type === 'townhall') return wasUpgrade ? lv * 70 : 30;
  return wasUpgrade ? lv * 25 : 25;
}

export function getArmyUsed(state) {
  let used = 0;
  for (const tid of TROOP_ORDER) {
    const cnt = state?.army?.[tid] || 0;
    used += cnt * TROOPS[tid].housing;
  }
  return used;
}

export function getQueuedArmyHousing(state) {
  let used = 0;
  for (const item of state?.trainingQueue || []) {
    const troop = TROOPS[item.troopId];
    if (troop) used += troop.housing;
  }
  return used;
}

export function getTotalArmyUsed(state) {
  return getArmyUsed(state) + getQueuedArmyHousing(state);
}

export function getSpellCapacity(state) {
  const th = getTHLevel(state);
  const lvCfg = BUILDINGS.townhall.levels[th - 1];
  return lvCfg?.spellCapacity || 0;
}

export function getSpellUsed(state) {
  let used = 0;
  for (const sid of SPELL_ORDER) {
    used += state?.spells?.[sid] || 0;
  }
  return used;
}

export function getBusyBuilders(state) {
  let busy = 0;
  for (const b of state?.buildings || []) {
    if (b.status === 'building' || b.status === 'upgrading') busy++;
  }
  return busy;
}

export function getBuildingCount(state, type) {
  let count = 0;
  for (const b of state?.buildings || []) {
    if (b.type === type) count++;
  }
  return count;
}

export function hasBuiltBuilding(state, type) {
  return (state?.buildings || []).some((b) => b.type === type && b.status !== 'building');
}

export function getGemCostForSeconds(sec) {
  if (!sec || sec <= 0) return 0;
  return Math.max(1, Math.ceil(sec / 15));
}

export function getNextBuildCost(type, state) {
  const cfg = BUILDINGS[type];
  if (!cfg) {
    return { costGold: 0, costElixir: 0, buildTimeSec: 0, count: 0, maxCount: 0, unlockTH: 1, canBuild: false, reason: '未知建筑类型' };
  }
  const lv1 = cfg.levels[0];
  const th = getTHLevel(state);
  const count = getBuildingCount(state, type);
  const maxCount = getBuildingMaxCount(state, type);
  const needBuilder = lv1.buildTimeSec > 0;
  const freeBuilders = (state?.builders || 1) - getBusyBuilders(state);

  let canBuild = true;
  let reason = '';

  if (th < cfg.unlockTH) {
    canBuild = false;
    const tierName = TOWNHALL_TIERS[cfg.unlockTH]?.name;
    reason = tierName
      ? `需赛博大本营 ${cfg.unlockTH} 级【${tierName}】解锁`
      : `需赛博大本营 ${cfg.unlockTH} 级解锁`;
  } else if (count >= maxCount) {
    canBuild = false;
    reason = '当前大本营等级已达建造上限';
  } else if (needBuilder && freeBuilders <= 0) {
    canBuild = false;
    reason = '没有空闲的建筑工人';
  } else if ((state?.gold || 0) < lv1.costGold) {
    canBuild = false;
    reason = '金币不足';
  } else if ((state?.elixir || 0) < lv1.costElixir) {
    canBuild = false;
    reason = '圣水不足';
  }

  return {
    costGold: lv1.costGold,
    costElixir: lv1.costElixir,
    buildTimeSec: lv1.buildTimeSec,
    count,
    maxCount,
    unlockTH: cfg.unlockTH,
    canBuild,
    reason,
  };
}

export function canPlaceBuilding(buildings, x, y, size, ignoreId = null, obstacles = null) {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (x < 0 || y < 0 || x + size > GRID_SIZE || y + size > GRID_SIZE) return false;
  for (const b of buildings || []) {
    if (ignoreId && b.id === ignoreId) continue;
    const bSize = BUILDINGS[b.type]?.size || 1;
    const overlap = x < b.x + bSize && x + size > b.x && y < b.y + bSize && y + size > b.y;
    if (overlap) return false;
  }
  for (const o of obstacles || []) {
    if (!o) continue;
    const oSize = o.size || OBSTACLES[o.kind]?.size || 1;
    const overlap = x < o.x + oSize && x + size > o.x && y < o.y + oSize && y + size > o.y;
    if (overlap) return false;
  }
  return true;
}

export function findNearestValidSpot(buildings, size, preferX = 8, preferY = 8, obstacles = null, preferPadding = 1) {
  const startX = Math.max(0, Math.min(GRID_SIZE - size, Math.round(preferX)));
  const startY = Math.max(0, Math.min(GRID_SIZE - size, Math.round(preferY)));

  const hasBreathingGap = (x, y) => {
    if (preferPadding <= 0) return true;
    for (const b of buildings || []) {
      const bSize = BUILDINGS[b.type]?.size || 1;
      const paddedOverlap =
        x < b.x + bSize + preferPadding &&
        x + size + preferPadding > b.x &&
        y < b.y + bSize + preferPadding &&
        y + size + preferPadding > b.y;
      if (paddedOverlap) return false;
    }
    return true;
  };

  // 第 1 轮优先寻找离已有建筑留有 1 格呼吸通道的优雅空地（绝不紧贴大本营背面叠穿）
  if (preferPadding > 0) {
    let bestSpaced = null;
    let bestSpacedDist = Infinity;
    for (let y = 1; y <= GRID_SIZE - size - 1; y++) {
      for (let x = 1; x <= GRID_SIZE - size - 1; x++) {
        if (!canPlaceBuilding(buildings, x, y, size, null, obstacles)) continue;
        if (!hasBreathingGap(x, y)) continue;
        const dist = (x - startX) * (x - startX) + (y - startY) * (y - startY);
        if (dist < bestSpacedDist) {
          bestSpacedDist = dist;
          bestSpaced = { x, y };
        }
      }
    }
    if (bestSpaced) return bestSpaced;
  }

  let best = null;
  let bestDist = Infinity;

  for (let y = 1; y <= GRID_SIZE - size - 1; y++) {
    for (let x = 1; x <= GRID_SIZE - size - 1; x++) {
      if (!canPlaceBuilding(buildings, x, y, size, null, obstacles)) continue;
      const dist = (x - startX) * (x - startX) + (y - startY) * (y - startY);
      if (dist < bestDist) {
        bestDist = dist;
        best = { x, y };
      }
    }
  }
  if (best) return best;

  for (let y = 0; y <= GRID_SIZE - size; y++) {
    for (let x = 0; x <= GRID_SIZE - size; x++) {
      if (canPlaceBuilding(buildings, x, y, size, null, obstacles)) return { x, y };
    }
  }
  return null;
}

export function getTotalUncollectedResources(state) {
  let gold = 0;
  let elixir = 0;
  let count = 0;
  for (const b of state?.buildings || []) {
    const amt = Math.floor(b.stored || 0);
    if (amt <= 0) continue;
    if (b.type === 'goldmine') {
      gold += amt;
      count++;
    } else if (b.type === 'collector') {
      elixir += amt;
      count++;
    }
  }
  return { gold, elixir, count };
}

// ==================== 2.0 赛博弈子酒馆、编队与升星 ====================

export function getHeroSquadLimit(state) {
  const th = getTHLevel(state);
  return Math.min(6, Math.max(2, th + 1));
}

export function getSquadHeroes(state) {
  const benchMap = new Map((state?.heroBench || []).map((h) => [h.uid, h]));
  const result = [];
  for (const uid of state?.heroSquad || []) {
    const h = benchMap.get(uid);
    if (!h || !HEROES[h.heroId]) continue;
    result.push({
      uid: h.uid,
      heroId: h.heroId,
      star: h.star,
    });
  }
  return result;
}

export function getActiveSquadTraits(state) {
  return computeActiveTraits(getSquadHeroes(state));
}

export function getShopRollCost(state) {
  const freeRerolls = Math.max(0, Math.floor(Number(state?.shop?.freeRerolls) || 0));
  return {
    freeRerolls,
    costGold: freeRerolls > 0 ? 0 : SHOP_ROLL_GOLD_COST,
    costChips: freeRerolls > 0 ? 0 : SHOP_ROLL_CHIP_COST,
  };
}

export function getHeroSellValue(hero) {
  if (!hero || !HEROES[hero.heroId]) return { gold: 0, chips: 0 };
  const baseGold = getHeroGoldPrice(hero.heroId, 1);
  const hasPaid = Number.isFinite(Number(hero.paidGold)) && Number(hero.paidGold) >= 0;
  const paidCap = hasPaid ? Math.round(Number(hero.paidGold) * 0.72) : Infinity;
  if (hero.star >= 3) {
    return { gold: Math.min(Math.round(baseGold * 6.5), paidCap), chips: 30 };
  }
  if (hero.star === 2) {
    return { gold: Math.min(Math.round(baseGold * 2.3), paidCap), chips: 10 };
  }
  return { gold: Math.min(Math.round(baseGold * 0.7), paidCap), chips: 0 };
}

export function canAnyShopOfferMerge(state) {
  const bench = state?.heroBench || [];
  const offers = state?.shop?.offers || [];
  for (const o of offers) {
    if (!o || o.purchased) continue;
    if ((state?.gold || 0) < o.costGold) continue;
    const same1 = bench.filter((h) => h.heroId === o.heroId && h.star === 1).length;
    if (same1 >= 2) return true;
  }
  return false;
}

export function toggleHeroShopLock(state) {
  if (!state.shop) state.shop = createInitialShop(getTHLevel(state));
  state.shop.locked = !state.shop.locked;
  saveState(state);
  return { ok: true, locked: Boolean(state.shop.locked) };
}

export function rollHeroShop(state, useChip = false) {
  if (!state.shop) state.shop = createInitialShop(getTHLevel(state));
  if (state.shop.locked) {
    return { ok: false, reason: '商店已锁定，请先点击解锁后再刷新卡池' };
  }
  const th = getTHLevel(state);

  let usedFree = false;
  let costGold = 0;
  let costChips = 0;

  if (state.shop.freeRerolls > 0) {
    state.shop.freeRerolls -= 1;
    usedFree = true;
  } else if (useChip) {
    if ((state.chips || 0) < SHOP_ROLL_CHIP_COST) {
      return { ok: false, reason: `赛博芯片不足（需要 ${SHOP_ROLL_CHIP_COST} 芯片）` };
    }
    state.chips -= SHOP_ROLL_CHIP_COST;
    costChips = SHOP_ROLL_CHIP_COST;
  } else {
    if ((state.gold || 0) < SHOP_ROLL_GOLD_COST) {
      return { ok: false, reason: `金币不足（需要 ${SHOP_ROLL_GOLD_COST} 金币）` };
    }
    state.gold -= SHOP_ROLL_GOLD_COST;
    costGold = SHOP_ROLL_GOLD_COST;
  }

  state.shop.offers = buildShopOffers(th);

  // 第 5 幕酒馆教学保底：首次免费刷牌时，若已有第 1 位英雄，第 1 格必刷出 1 位能凑出 2 人同羁绊的 1 费（或低费）不同名英雄！
  if (
    state.tutorialStep === 4 &&
    Array.isArray(state.heroBench) &&
    state.heroBench.length >= 1 &&
    !state.guidesSeen?.tut5_synergy_rolled
  ) {
    const firstHero = HEROES[state.heroBench[0].heroId];
    const ownedIds = new Set(state.heroBench.map((h) => h.heroId));
    if (firstHero && Array.isArray(firstHero.traits) && firstHero.traits.length > 0) {
      const candidates = HERO_ORDER.filter((hid) => {
        if (ownedIds.has(hid)) return false;
        const cfg = HEROES[hid];
        if (!cfg || !Array.isArray(cfg.traits)) return false;
        return cfg.traits.some((tr) => firstHero.traits.includes(tr));
      }).sort((a, b) => (HEROES[a].cost || 1) - (HEROES[b].cost || 1));
      if (candidates.length > 0) {
        const pickId = candidates[0];
        const alreadyHas = state.shop.offers.some((o) => o && !o.purchased && candidates.includes(o.heroId) && (HEROES[o.heroId]?.cost || 1) <= 2);
        if (!alreadyHas) {
          const pGold = getHeroGoldPrice(pickId, 1);
          state.shop.offers[0] = {
            index: 0,
            heroId: pickId,
            costGold: pGold,
            originalCostGold: pGold,
            costChips: 0,
            purchased: false,
          };
        }
      }
    }
    if (!state.guidesSeen || typeof state.guidesSeen !== 'object') state.guidesSeen = {};
    state.guidesSeen.tut5_synergy_rolled = true;
  }

  saveState(state);
  return {
    ok: true,
    shop: state.shop,
    usedFree,
    costGold,
    costChips,
  };
}

export function buyHeroOffer(state, index) {
  if (!hasBuiltBuilding(state, 'tavern') && (state?.heroBench || []).length === 0) {
    return { ok: false, reason: '请先在草坪建造「英雄酒馆」解锁英雄招募' };
  }
  if (!state.shop || !Array.isArray(state.shop.offers)) {
    return { ok: false, reason: '酒馆商店尚未初始化' };
  }
  const offer = state.shop.offers[index];
  if (!offer) return { ok: false, reason: '无效的招募栏位' };
  if (offer.purchased) return { ok: false, reason: '该弈子已被招募' };
  if (!HEROES[offer.heroId]) return { ok: false, reason: '弈子数据异常' };

  if (state.gold < offer.costGold) {
    return { ok: false, reason: `金币不足（需要 ${offer.costGold} 金币）` };
  }
  if (offer.costChips > 0 && (state.chips || 0) < offer.costChips) {
    return { ok: false, reason: `赛博芯片不足（需要 ${offer.costChips} 芯片）` };
  }

  const sameOneStarCount = state.heroBench.filter((h) => h.heroId === offer.heroId && h.star === 1).length;
  const willMergeImmediately = sameOneStarCount >= 2;
  if (state.heroBench.length >= BENCH_MAX_SIZE && !willMergeImmediately) {
    return { ok: false, reason: `备战席已满（上限 ${BENCH_MAX_SIZE} 位），请先出售多余弈子` };
  }

  state.gold -= offer.costGold;
  if (offer.costChips > 0) state.chips -= offer.costChips;
  offer.purchased = true;

  const newHero = {
    uid: `h_${state.nextHeroUid++}`,
    heroId: offer.heroId,
    star: 1,
    paidGold: Math.max(0, Math.floor(Number(offer.costGold) || 0)),
  };
  state.heroBench.push(newHero);
  state.stats.heroesRecruited = (state.stats.heroesRecruited || 0) + 1;
  if (!state.heroCodex || typeof state.heroCodex !== 'object') state.heroCodex = {};
  state.heroCodex[offer.heroId] = Math.max(state.heroCodex[offer.heroId] || 0, 1);

  // 三合一自动连锁升星（1★ → 2★ → 3★）
  const merged = [];
  let keepHero = newHero;
  let didMerge = true;
  while (didMerge) {
    didMerge = false;
    for (let star = 1; star <= 2; star++) {
      const matches = state.heroBench.filter((h) => h.heroId === offer.heroId && h.star === star);
      if (matches.length >= 3) {
        // 优先保留已在出战编队里的主体，无缝继承站位与出战状态
        matches.sort((a, b) => {
          const aIn = state.heroSquad.includes(a.uid) ? 0 : 1;
          const bIn = state.heroSquad.includes(b.uid) ? 0 : 1;
          return aIn - bIn;
        });
        const [keep, sac1, sac2] = matches;
        const unitBase = getHeroGoldPrice(keep.heroId, 1) * (star === 1 ? 1 : 3);
        const pKeep = Number.isFinite(Number(keep.paidGold)) ? Number(keep.paidGold) : unitBase;
        const p1 = Number.isFinite(Number(sac1.paidGold)) ? Number(sac1.paidGold) : unitBase;
        const p2 = Number.isFinite(Number(sac2.paidGold)) ? Number(sac2.paidGold) : unitBase;
        keep.star = star + 1;
        keep.paidGold = Math.round(pKeep + p1 + p2);
        const sacIds = new Set([sac1.uid, sac2.uid]);
        state.heroBench = state.heroBench.filter((h) => !sacIds.has(h.uid));
        state.heroSquad = state.heroSquad.filter((uid) => !sacIds.has(uid));

        keepHero = keep;
        merged.push({ heroId: keep.heroId, uid: keep.uid, newStar: keep.star });
        state.stats.heroStarUps = (state.stats.heroStarUps || 0) + 1;
        state.stats.maxHeroStar = Math.max(state.stats.maxHeroStar || 1, keep.star);
        if (!state.heroCodex || typeof state.heroCodex !== 'object') state.heroCodex = {};
        state.heroCodex[keep.heroId] = Math.max(state.heroCodex[keep.heroId] || 0, keep.star);
        didMerge = true;
        break;
      }
    }
  }

  // 若出战编队仍有空位，且小队里尚未上阵同款英雄，自动加入出战小队
  const squadLimit = getHeroSquadLimit(state);
  const squadHeroIds = new Set(getSquadHeroes(state).map((h) => h.heroId));
  if (
    state.heroSquad.length < squadLimit &&
    !state.heroSquad.includes(keepHero.uid) &&
    !squadHeroIds.has(keepHero.heroId)
  ) {
    state.heroSquad.push(keepHero.uid);
  }

  let xpGained = 0;
  let xpResult = null;
  if (merged.length > 0) {
    xpGained = merged.reduce((sum, m) => sum + m.newStar * 40, 0);
    xpResult = grantCommanderXp(state, xpGained);
  }
  saveState(state);
  return { ok: true, hero: keepHero, merged, offer, xpGained, xpResult };
}

export function sellHero(state, uid) {
  const idx = state.heroBench.findIndex((h) => h.uid === uid);
  if (idx < 0) return { ok: false, reason: '未找到该赛博英雄' };
  if (state.heroBench.length <= 1) {
    return { ok: false, reason: '至少需保留 1 名赛博英雄' };
  }

  const hero = state.heroBench[idx];
  const val = getHeroSellValue(hero);
  state.heroBench.splice(idx, 1);
  state.heroSquad = state.heroSquad.filter((id) => id !== uid);

  // 确保小队永不为空
  if (state.heroSquad.length === 0 && state.heroBench.length > 0) {
    const best = [...state.heroBench].sort((a, b) => b.star - a.star || (HEROES[b.heroId]?.cost || 1) - (HEROES[a.heroId]?.cost || 1))[0];
    state.heroSquad.push(best.uid);
  }

  const refundGold = val.gold;
  state.gold += refundGold;
  state.chips = (state.chips || 0) + val.chips;

  saveState(state);
  return { ok: true, hero, refundGold, refundChips: val.chips };
}

export function toggleHeroInSquad(state, uid) {
  const hero = state.heroBench.find((h) => h.uid === uid);
  if (!hero) return { ok: false, reason: '未找到该赛博英雄' };

  const inIdx = state.heroSquad.indexOf(uid);
  if (inIdx >= 0) {
    if (state.heroSquad.length <= 1) {
      return { ok: false, reason: '出战小队至少需要保留 1 名英雄' };
    }
    state.heroSquad.splice(inIdx, 1);
    saveState(state);
    return { ok: true, inSquad: false, hero };
  }

  const limit = getHeroSquadLimit(state);
  if (state.heroSquad.length >= limit) {
    return { ok: false, reason: `出战席位已满（上限 ${limit} 人，升级大本营可扩编）` };
  }

  state.heroSquad.push(uid);
  saveState(state);
  return { ok: true, inSquad: true, hero };
}

// ==================== 实时与离线状态推进 ====================

export function tickState(state, nowMs = Date.now()) {
  const prevMs = Number(state.lastTickMs) || nowMs;
  const rawElapsed = (nowMs - prevMs) / 1000;
  const elapsedSec = Math.max(0, Math.min(7 * 86400, rawElapsed));
  state.lastTickMs = nowMs;

  let changed = false;
  const completedBuilds = [];
  const completedTroops = [];
  let goldGained = 0;
  let elixirGained = 0;

  // 1. 结算完工建筑与升级（同步授予首领经验，记录完工时刻供矿机分段产出）
  let commanderXpGained = 0;
  const commanderLevelUps = [];
  const justCompletedMap = new Map();
  for (const b of state.buildings) {
    if ((b.status === 'building' || b.status === 'upgrading') && nowMs >= b.finishAt) {
      const oldStatus = b.status;
      const oldLevel = b.level;
      const oldFinishAt = Number(b.finishAt) || nowMs;
      const wasUpgrade = oldStatus === 'upgrading';
      if (wasUpgrade) {
        const maxLv = BUILDINGS[b.type]?.levels.length || 5;
        b.level = Math.min(maxLv, b.level + 1);
        state.stats.buildingsUpgraded = (state.stats.buildingsUpgraded || 0) + 1;
      } else {
        state.stats.buildingsBuilt = (state.stats.buildingsBuilt || 0) + 1;
      }
      b.status = 'idle';
      b.finishAt = 0;
      b.buildDurationSec = 0;
      // 第 4 幕新手建好首座金矿/圣水收集井瞬间补出少量首产气泡，方便立刻亲手点 1 次收菜！
      if (!wasUpgrade && state.tutorialStep === 3 && (b.type === 'goldmine' || b.type === 'collector')) {
        const cap = BUILDINGS[b.type]?.levels?.[b.level - 1]?.capacity || 80;
        b.stored = Math.min(cap, Math.max(b.stored || 0, 28));
      }
      justCompletedMap.set(b.id, { oldStatus, oldLevel, oldFinishAt });
      const gainXp = calcBuildXp(b.type, b.level, wasUpgrade);
      const xpRes = grantCommanderXp(state, gainXp);
      commanderXpGained += xpRes.xpAdded;
      if (xpRes.leveledUp) {
        commanderLevelUps.push(...xpRes.levelUps);
      }
      completedBuilds.push({
        id: b.id,
        type: b.type,
        name: BUILDINGS[b.type]?.name || b.type,
        action: wasUpgrade ? 'upgrade' : 'build',
        level: b.level,
        wasUpgrade,
        xpGained: xpRes.xpAdded,
      });
      changed = true;
    }
  }

  // 2. 结算矿机与能源井产出（严格钳位至 7 天上限 elapsedSec，新建/升级完工按分段速率结算）
  if (elapsedSec > 0) {
    for (const b of state.buildings) {
      if (b.status !== 'idle') continue;
      if (b.type !== 'goldmine' && b.type !== 'collector') continue;
      const cfg = BUILDINGS[b.type];
      const lvCfg = cfg?.levels[b.level - 1];
      if (!lvCfg || !lvCfg.prodPerHour || !lvCfg.capacity) continue;

      const before = b.stored || 0;
      const comp = justCompletedMap.get(b.id);
      let add = 0;
      if (!comp) {
        add = (lvCfg.prodPerHour / 3600) * elapsedSec;
      } else if (comp.oldStatus === 'building') {
        const postSec = Math.min(elapsedSec, Math.max(0, (nowMs - comp.oldFinishAt) / 1000));
        add = (lvCfg.prodPerHour / 3600) * postSec;
      } else {
        const postSec = Math.min(elapsedSec, Math.max(0, (nowMs - comp.oldFinishAt) / 1000));
        const preSec = Math.max(0, elapsedSec - postSec);
        const oldLvCfg = cfg?.levels[Math.max(0, comp.oldLevel - 1)];
        const preRate = oldLvCfg?.prodPerHour ? oldLvCfg.prodPerHour / 3600 : 0;
        const postRate = lvCfg.prodPerHour / 3600;
        add = preRate * preSec + postRate * postSec;
      }

      const after = Math.min(lvCfg.capacity, before + add);
      const delta = after - before;

      if (delta > 0) {
        b.stored = after;
        if (b.type === 'goldmine') goldGained += delta;
        else elixirGained += delta;
        if (Math.floor(after) !== Math.floor(before)) {
          changed = true;
        }
      }
    }
  }

  // 3. 推进赛博兵营训练队列
  if (elapsedSec > 0 && state.trainingQueue.length > 0) {
    let rem = elapsedSec;
    while (state.trainingQueue.length > 0 && rem > 0) {
      const head = state.trainingQueue[0];
      const troop = TROOPS[head.troopId];
      if (!troop) {
        state.trainingQueue.shift();
        continue;
      }
      if (rem >= head.remainingSec) {
        if (getArmyUsed(state) + troop.housing > getArmyCapacity(state)) {
          head.remainingSec = 0;
          break;
        }
        rem -= head.remainingSec;
        state.trainingQueue.shift();
        state.army[head.troopId] = (state.army[head.troopId] || 0) + 1;
        state.stats.troopsTrained = (state.stats.troopsTrained || 0) + 1;
        completedTroops.push({ troopId: head.troopId });
        changed = true;
      } else {
        head.remainingSec -= rem;
        rem = 0;
      }
    }
  }

  const hasResourceGain = Math.floor(goldGained) > 0 || Math.floor(elixirGained) > 0;
  const hasBuildOrTroop = completedBuilds.length > 0 || completedTroops.length > 0;
  let offlineSummary = null;
  if (
    (elapsedSec >= 60 && (hasResourceGain || hasBuildOrTroop)) ||
    (elapsedSec >= 15 && hasBuildOrTroop)
  ) {
    offlineSummary = {
      seconds: Math.floor(elapsedSec),
      goldGained: Math.floor(goldGained),
      elixirGained: Math.floor(elixirGained),
      completedBuilds: completedBuilds.map((cb) => ({
        id: cb.id,
        type: cb.type,
        name: cb.name,
        action: cb.action,
        level: cb.level,
      })),
      completedTroopsCount: completedTroops.length,
    };
  }

  if (changed) {
    saveState(state);
  }

  return { changed, offlineSummary, completedBuilds, completedTroops, commanderXpGained, commanderLevelUps };
}

// ==================== 建筑建造、升级、移动与收菜 ====================

export function startBuild(state, type, x, y, options = {}) {
  const cfg = BUILDINGS[type];
  if (!cfg) return { ok: false, reason: '未知建筑类型' };

  const info = getNextBuildCost(type, state);
  if (!info.canBuild) {
    return { ok: false, reason: info.reason || '当前无法建造该建筑' };
  }
  if (!canPlaceBuilding(state.buildings, x, y, cfg.size, null, state.obstacles)) {
    const blockedByObs = canPlaceBuilding(state.buildings, x, y, cfg.size, null, null);
    return {
      ok: false,
      reason: blockedByObs ? '此处有草坪障碍物，请先点击清理获取宝石' : '该位置无法放置，请选择空旷草坪区域',
    };
  }

  state.gold -= info.costGold;
  state.elixir -= info.costElixir;

  const now = Date.now();
  const buildSec =
    typeof options?.fastBuildSec === 'number' && options.fastBuildSec >= 0
      ? Math.min(info.buildTimeSec, options.fastBuildSec)
      : info.buildTimeSec;
  const isInstant = buildSec <= 0;
  const building = {
    id: `b_${state.nextBuildingId++}`,
    type,
    x,
    y,
    level: 1,
    status: isInstant ? 'idle' : 'building',
    finishAt: isInstant ? 0 : now + buildSec * 1000,
    buildDurationSec: isInstant ? 0 : buildSec,
    stored: 0,
  };

  state.buildings.push(building);
  if (type === 'builderhut') {
    const huts = getBuildingCount(state, 'builderhut');
    state.builders = Math.min(5, Math.max(state.builders || 1, huts));
  }
  let xpGained = 0;
  let xpResult = null;
  if (isInstant) {
    state.stats.buildingsBuilt = (state.stats.buildingsBuilt || 0) + 1;
    xpResult = grantCommanderXp(state, calcBuildXp(type, 1, false));
    xpGained = xpResult.xpAdded;
  }
  saveState(state);
  return { ok: true, building, instant: isInstant, xpGained, xpResult };
}

export function startUpgrade(state, buildingId) {
  const building = state.buildings.find((b) => b.id === buildingId);
  if (!building) return { ok: false, reason: '未找到目标建筑' };
  if (building.status !== 'idle') return { ok: false, reason: '该建筑正在施工中' };

  const cfg = BUILDINGS[building.type];
  if (!cfg) return { ok: false, reason: '建筑配置异常' };
  if (building.level >= cfg.levels.length) return { ok: false, reason: '该建筑已达最高等级' };

  const nextLevel = building.level + 1;
  const th = getTHLevel(state);
  const maxLv = getMaxBuildingLevelForTH(building.type, th);
  if (nextLevel > maxLv) {
    const reqTh = nextLevel - 1;
    const tierName = TOWNHALL_TIERS[reqTh]?.name;
    return {
      ok: false,
      reason: tierName
        ? `请先将赛博大本营升级至 ${reqTh} 级【${tierName}】`
        : `请先将赛博大本营升级至 ${reqTh} 级`,
    };
  }

  const nextCfg = cfg.levels[nextLevel - 1];
  const needBuilder = nextCfg.buildTimeSec > 0;
  if (needBuilder && getBusyBuilders(state) >= state.builders) {
    return { ok: false, reason: '建筑工人正忙，请稍候或使用宝石加速' };
  }
  if (state.gold < nextCfg.costGold) return { ok: false, reason: '金币不足' };
  if (state.elixir < nextCfg.costElixir) return { ok: false, reason: '圣水不足' };

  state.gold -= nextCfg.costGold;
  state.elixir -= nextCfg.costElixir;

  let xpGained = 0;
  let xpResult = null;
  if (nextCfg.buildTimeSec <= 0) {
    building.level = nextLevel;
    state.stats.buildingsUpgraded = (state.stats.buildingsUpgraded || 0) + 1;
    xpResult = grantCommanderXp(state, calcBuildXp(building.type, nextLevel, true));
    xpGained = xpResult.xpAdded;
  } else {
    building.status = 'upgrading';
    building.buildDurationSec = nextCfg.buildTimeSec;
    building.finishAt = Date.now() + nextCfg.buildTimeSec * 1000;
  }

  saveState(state);
  return { ok: true, building, xpGained, xpResult };
}

export function instantFinish(state, buildingId) {
  const building = state.buildings.find((b) => b.id === buildingId);
  if (!building) return { ok: false, reason: '未找到目标建筑' };
  if (building.status !== 'building' && building.status !== 'upgrading') {
    return { ok: false, reason: '该建筑当前未在施工' };
  }

  const remainSec = Math.max(0, (building.finishAt - Date.now()) / 1000);
  const gemCost = getGemCostForSeconds(remainSec);
  if (state.gems < gemCost) {
    return { ok: false, reason: `宝石不足（需要 ${gemCost} 宝石）`, gemCost };
  }

  const wasUpgrade = building.status === 'upgrading';
  state.gems -= gemCost;
  if (wasUpgrade) {
    const maxLv = BUILDINGS[building.type]?.levels.length || 5;
    building.level = Math.min(maxLv, building.level + 1);
    state.stats.buildingsUpgraded = (state.stats.buildingsUpgraded || 0) + 1;
  } else {
    state.stats.buildingsBuilt = (state.stats.buildingsBuilt || 0) + 1;
  }

  building.status = 'idle';
  building.finishAt = 0;
  building.buildDurationSec = 0;
  const xpResult = grantCommanderXp(state, calcBuildXp(building.type, building.level, wasUpgrade));
  saveState(state);
  return { ok: true, building, gemCost, wasUpgrade, xpGained: xpResult.xpAdded, xpResult };
}

export function moveBuilding(state, buildingId, x, y) {
  const building = state.buildings.find((b) => b.id === buildingId);
  if (!building) return { ok: false, reason: '未找到目标建筑' };
  const cfg = BUILDINGS[building.type];
  if (!cfg) return { ok: false, reason: '建筑配置异常' };
  if (!canPlaceBuilding(state.buildings, x, y, cfg.size, buildingId, state.obstacles)) {
    const blockedByObs = canPlaceBuilding(state.buildings, x, y, cfg.size, buildingId, null);
    return {
      ok: false,
      reason: blockedByObs ? '该处有草坪障碍物，请先清理或换个空地' : '该位置已被占用或超出草坪范围',
    };
  }
  building.x = x;
  building.y = y;
  saveState(state);
  return { ok: true, building };
}

export function clearObstacle(state, obstacleId) {
  if (!state || !Array.isArray(state.obstacles)) {
    return { ok: false, reason: '当前没有可清理的障碍物' };
  }
  const idx = state.obstacles.findIndex((o) => o.id === obstacleId);
  if (idx < 0) return { ok: false, reason: '未找到该障碍物' };
  const obs = state.obstacles[idx];
  const cfg = OBSTACLES[obs.kind];
  if (!cfg) return { ok: false, reason: '障碍物数据异常' };
  if ((state.gold || 0) < cfg.costGold) {
    return { ok: false, reason: `金币不足（清理需要 ${cfg.costGold} 金币）` };
  }

  state.gold -= cfg.costGold;
  state.obstacles.splice(idx, 1);
  const minG = Math.max(1, cfg.minGems || 1);
  const maxG = Math.max(minG, cfg.maxGems || 3);
  const gemsGained = minG + Math.floor(Math.random() * (maxG - minG + 1));
  state.gems = (state.gems || 0) + gemsGained;
  const xpResult = grantCommanderXp(state, cfg.xpReward || 10);
  saveState(state);
  return {
    ok: true,
    obstacle: obs,
    cfg,
    costGold: cfg.costGold,
    gemsGained,
    xpGained: xpResult.xpAdded,
    xpResult,
  };
}

export function setVillageName(state, rawName) {
  if (!state) return { ok: false, reason: '存档未初始化' };
  const cleaned = String(rawName ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 12);
  if (!cleaned) return { ok: false, reason: '请为你的部落输入一个响亮的名字' };
  state.villageName = cleaned;
  saveState(state);
  return { ok: true, villageName: cleaned };
}

export function removeBuildingWall(state, buildingId) {
  const idx = state.buildings.findIndex((b) => b.id === buildingId);
  if (idx < 0) return { ok: false, reason: '未找到该能量石墙' };
  const building = state.buildings[idx];
  if (building.type !== 'wall') return { ok: false, reason: '仅支持拆除能量石墙' };
  if (building.status !== 'idle') return { ok: false, reason: '施工中的城墙暂不可拆除' };

  state.buildings.splice(idx, 1);
  const caps = getStorageCaps(state);
  const refundGold = Math.round(BUILDINGS.wall.levels[0].costGold * 0.5);
  state.gold = Math.min(caps.gold, state.gold + refundGold);
  saveState(state);
  return { ok: true, refundGold };
}

export function collectResource(state, buildingId) {
  const building = state.buildings.find((b) => b.id === buildingId);
  if (!building) return { ok: false, reason: '未找到资源建筑', amount: 0 };
  if (building.type !== 'goldmine' && building.type !== 'collector') {
    return { ok: false, reason: '该建筑不产出资源', amount: 0 };
  }

  const available = Math.floor(building.stored || 0);
  if (available <= 0) {
    return { ok: false, reason: '资源正在开采中，稍后再来收取', amount: 0 };
  }

  const caps = getStorageCaps(state);
  const isGold = building.type === 'goldmine';
  const cur = isGold ? state.gold : state.elixir;
  const cap = isGold ? caps.gold : caps.elixir;
  const space = Math.max(0, cap - cur);

  if (space <= 0) {
    return {
      ok: false,
      reason: isGold ? '能源储金罐已满，请先消耗金币或升级储金罐' : '圣水储能瓶已满，请先消耗圣水或升级储能瓶',
      amount: 0,
    };
  }

  const collected = Math.min(available, space);
  if (isGold) state.gold += collected;
  else state.elixir += collected;

  building.stored = Math.max(0, (building.stored || 0) - collected);
  state.stats.resourcesCollected = (state.stats.resourcesCollected || 0) + collected;
  saveState(state);

  return {
    ok: true,
    resourceType: isGold ? 'gold' : 'elixir',
    amount: collected,
    building,
  };
}

export function collectAllResources(state) {
  let gold = 0;
  let elixir = 0;
  const collectedBuildings = [];

  for (const b of state.buildings) {
    if (b.type !== 'goldmine' && b.type !== 'collector') continue;
    if (Math.floor(b.stored || 0) <= 0) continue;
    const res = collectResource(state, b.id);
    if (res.ok && res.amount > 0) {
      if (res.resourceType === 'gold') gold += res.amount;
      else elixir += res.amount;
      collectedBuildings.push({ id: b.id, type: b.type, x: b.x, y: b.y, amount: res.amount, resourceType: res.resourceType });
    }
  }

  if (gold + elixir <= 0) {
    return { ok: false, gold: 0, elixir: 0, collectedBuildings, reason: '暂无可收取资源或仓库已满' };
  }

  return { ok: true, gold, elixir, collectedBuildings };
}

// ==================== 练兵、法术与义体科技研究 ====================

export function trainTroop(state, troopId, count = 1, options = {}) {
  const troop = TROOPS[troopId];
  if (!troop) return { ok: false, reason: '未知兵种' };

  const th = getTHLevel(state);
  if (th < troop.unlockTH) {
    return { ok: false, reason: `需赛博大本营 ${troop.unlockTH} 级解锁 ${troop.name}` };
  }

  const hasBuiltBarracks = (state.buildings || []).some((b) => b.type === 'barracks' && b.status !== 'building');
  if (!hasBuiltBarracks) {
    return { ok: false, reason: '请先建造赛博兵营' };
  }

  const cap = getArmyCapacity(state);
  if (cap <= 0) {
    return { ok: false, reason: '请先建造赛博兵营' };
  }

  const targetCount = Math.max(1, Math.floor(count || 1));
  const fastTrainSec =
    typeof options?.fastTrainSec === 'number' && options.fastTrainSec > 0
      ? Math.min(troop.trainTimeSec, options.fastTrainSec)
      : troop.trainTimeSec;
  let queuedCount = 0;
  let totalCost = 0;
  let lastReason = '';

  for (let i = 0; i < targetCount; i++) {
    if (getTotalArmyUsed(state) + troop.housing > cap) {
      lastReason = '兵营容量已满，请升级或新建赛博兵营';
      break;
    }
    if (state.elixir < troop.trainCostElixir) {
      lastReason = '圣水不足';
      break;
    }
    state.elixir -= troop.trainCostElixir;
    totalCost += troop.trainCostElixir;
    state.trainingQueue.push({
      troopId,
      durationSec: fastTrainSec,
      remainingSec: fastTrainSec,
    });
    queuedCount++;
  }

  if (queuedCount <= 0) {
    return { ok: false, reason: lastReason || '无法加入训练队列' };
  }

  saveState(state);
  return { ok: true, queuedCount, totalCost, troopId };
}

export function quickTrainPreset(state) {
  const hasBuiltBarracks = (state.buildings || []).some((b) => b.type === 'barracks' && b.status !== 'building');
  if (!hasBuiltBarracks) {
    return { ok: false, reason: '请先建造赛博兵营' };
  }
  const cap = getArmyCapacity(state);
  let freeSpace = cap - getTotalArmyUsed(state);
  if (freeSpace <= 0) {
    return { ok: false, reason: '兵营容量已满，无需补兵' };
  }

  const th = getTHLevel(state);
  const breakdown = {};
  let queuedCount = 0;
  let totalCost = 0;

  const tryAddOne = (troopId) => {
    const troop = TROOPS[troopId];
    if (!troop || th < troop.unlockTH) return false;
    if (freeSpace < troop.housing || state.elixir < troop.trainCostElixir) return false;
    state.elixir -= troop.trainCostElixir;
    state.trainingQueue.push({
      troopId,
      durationSec: troop.trainTimeSec,
      remainingSec: troop.trainTimeSec,
    });
    freeSpace -= troop.housing;
    queuedCount++;
    totalCost += troop.trainCostElixir;
    breakdown[troopId] = (breakdown[troopId] || 0) + 1;
    return true;
  };

  if (th >= 2) {
    const targetWB = Math.max(1, Math.min(4, Math.floor(freeSpace / 16)));
    for (let i = 0; i < targetWB; i++) {
      if (!tryAddOne('wallbreaker')) break;
    }
  }

  const cycle = ['barbarian', 'barbarian', 'archer', 'barbarian', 'archer'];

  let safety = 0;
  while (freeSpace > 0 && safety < 300) {
    const tid = cycle[safety % cycle.length];
    if (!tryAddOne(tid)) {
      if (!tryAddOne('barbarian')) break;
    }
    safety++;
  }

  if (queuedCount <= 0) {
    return { ok: false, reason: '圣水不足，请先收取圣水或发起掠夺' };
  }

  saveState(state);
  return { ok: true, queuedCount, totalCost, breakdown };
}

// v17.1 预估一键补满常规兵所需圣水与补兵数量（按钮直显费用，杜绝盲扣！）
export function estimateInstantFillArmyCost(state) {
  const hasBuiltBarracks = (state.buildings || []).some((b) => b.type === 'barracks' && b.status !== 'building');
  const cap = getArmyCapacity(state);
  let freeSpace = Math.max(0, cap - getArmyUsed(state));
  if (!hasBuiltBarracks || freeSpace <= 0) {
    return { canFill: false, count: 0, totalCost: 0, affordable: false };
  }
  const th = getTHLevel(state);
  let count = 0;
  let totalCost = 0;
  const trySim = (troopId) => {
    const troop = TROOPS[troopId];
    if (!troop || th < (troop.unlockTH || 1)) return false;
    if (freeSpace < troop.housing) return false;
    freeSpace -= troop.housing;
    count++;
    totalCost += troop.trainCostElixir;
    return true;
  };
  if (th >= 2) {
    const targetWB = Math.max(1, Math.min(3, Math.floor(freeSpace / 18)));
    for (let i = 0; i < targetWB; i++) {
      if (!trySim('wallbreaker')) break;
    }
  }
  const cycle = ['barbarian', 'barbarian', 'archer', 'barbarian', 'archer'];
  let safety = 0;
  while (freeSpace > 0 && safety < 300) {
    const tid = cycle[safety % cycle.length];
    if (!trySim(tid)) {
      if (!trySim('barbarian')) break;
    }
    safety++;
  }
  return {
    canFill: count > 0,
    count,
    totalCost,
    affordable: (state.elixir || 0) >= totalCost && count > 0,
  };
}

// v17 随机掠夺快捷补兵：扣除对应圣水立即直接补满常规兵力（免去回兵营点十几次）
export function instantFillArmyTroops(state) {
  const hasBuiltBarracks = (state.buildings || []).some((b) => b.type === 'barracks' && b.status !== 'building');
  if (!hasBuiltBarracks) {
    return { ok: false, reason: '请先建造赛博兵营' };
  }
  const cap = getArmyCapacity(state);
  let freeSpace = cap - getArmyUsed(state);
  if (freeSpace <= 0) {
    return { ok: false, reason: '当前兵力已满，直接开战吧！' };
  }
  const th = getTHLevel(state);
  if (!state.army) state.army = { barbarian: 0, archer: 0, wallbreaker: 0 };
  let addedCount = 0;
  let totalCost = 0;
  const breakdown = {};

  const tryAddInstant = (troopId) => {
    const troop = TROOPS[troopId];
    if (!troop || th < (troop.unlockTH || 1)) return false;
    if (freeSpace < troop.housing || (state.elixir || 0) < troop.trainCostElixir) return false;
    state.elixir -= troop.trainCostElixir;
    state.army[troopId] = (state.army[troopId] || 0) + 1;
    state.stats = state.stats || {};
    state.stats.troopsTrained = (state.stats.troopsTrained || 0) + 1;
    freeSpace -= troop.housing;
    addedCount++;
    totalCost += troop.trainCostElixir;
    breakdown[troopId] = (breakdown[troopId] || 0) + 1;
    return true;
  };

  if (th >= 2) {
    const targetWB = Math.max(1, Math.min(3, Math.floor(freeSpace / 18)));
    for (let i = 0; i < targetWB; i++) {
      if (!tryAddInstant('wallbreaker')) break;
    }
  }
  const cycle = ['barbarian', 'barbarian', 'archer', 'barbarian', 'archer'];
  let safety = 0;
  while (freeSpace > 0 && safety < 300) {
    const tid = cycle[safety % cycle.length];
    if (!tryAddInstant(tid)) {
      if (!tryAddInstant('barbarian')) break;
    }
    safety++;
  }

  if (addedCount <= 0) {
    return { ok: false, reason: '圣水不足，先收菜或打一场再补兵吧' };
  }
  saveState(state);
  return { ok: true, addedCount, totalCost, breakdown };
}

export function cancelTrain(state, index) {
  if (!Array.isArray(state.trainingQueue) || index < 0 || index >= state.trainingQueue.length) {
    return { ok: false, reason: '无效的训练队列项' };
  }
  const [removed] = state.trainingQueue.splice(index, 1);
  const troop = TROOPS[removed.troopId];
  const refundElixir = troop ? troop.trainCostElixir : 0;
  const caps = getStorageCaps(state);
  state.elixir = Math.min(caps.elixir, state.elixir + refundElixir);
  saveState(state);
  return { ok: true, refundElixir, troopId: removed.troopId };
}

export function brewSpell(state, spellId) {
  const spell = SPELLS[spellId];
  if (!spell) return { ok: false, reason: '未知法术' };

  const th = getTHLevel(state);
  if (th < spell.unlockTH) {
    return { ok: false, reason: `需部落大本营 ${spell.unlockTH} 级解锁 ${spell.name}` };
  }

  const cap = getSpellCapacity(state);
  if (getSpellUsed(state) >= cap) {
    return { ok: false, reason: `法术槽位已满（上限 ${cap} 瓶）` };
  }

  if (state.elixir < spell.costElixir) {
    return { ok: false, reason: '圣水不足' };
  }

  state.elixir -= spell.costElixir;
  state.spells[spellId] = (state.spells[spellId] || 0) + 1;
  state.stats.spellsBrewed = (state.stats.spellsBrewed || 0) + 1;
  saveState(state);
  return { ok: true, spellId, costElixir: spell.costElixir };
}

export function upgradeTroop(state, troopId) {
  const troop = TROOPS[troopId];
  if (!troop) return { ok: false, reason: '未知兵种' };

  const th = getTHLevel(state);
  if (th < troop.unlockTH) {
    return { ok: false, reason: `需部落大本营 ${troop.unlockTH} 级解锁 ${troop.name}` };
  }

  const curLevel = state.troopLevels[troopId] || 1;
  if (curLevel >= troop.levels.length) {
    return { ok: false, reason: `${troop.name} 已达最高等级` };
  }

  const nextLevel = curLevel + 1;
  const builtLab = state.buildings.find((b) => b.type === 'lab' && b.status !== 'building');
  const maxAllowedByLab = builtLab ? Math.min(5, builtLab.level + 2) : 2;
  if (nextLevel > maxAllowedByLab) {
    return {
      ok: false,
      reason: builtLab
        ? `升级至 ${nextLevel} 级需先将奥术科技所升级至 ${nextLevel - 2} 级`
        : `升级至 ${nextLevel} 级需先建造奥术科技所（3 级大本营解锁）`,
    };
  }

  const nextCfg = troop.levels[nextLevel - 1];
  if (state.elixir < nextCfg.upgradeCostElixir) {
    return { ok: false, reason: `圣水不足（需要 ${nextCfg.upgradeCostElixir} 圣水）` };
  }

  state.elixir -= nextCfg.upgradeCostElixir;
  state.troopLevels[troopId] = nextLevel;
  state.stats.troopUpgrades = (state.stats.troopUpgrades || 0) + 1;
  const xpResult = grantCommanderXp(state, nextLevel * 30);
  saveState(state);
  return { ok: true, troopId, newLevel: nextLevel, costElixir: nextCfg.upgradeCostElixir, xpGained: xpResult.xpAdded, xpResult };
}

// ==================== 战果结算与成长任务 ====================

export function applyBattleResult(state, result) {
  if (!result || typeof result !== 'object') {
    return { ok: false, reason: '战报数据为空' };
  }

  const caps = getStorageCaps(state);
  const oldLeague = getLeague(state.trophies);

  let goldAdded = 0;
  let elixirAdded = 0;
  let gemsAdded = 0;
  let chipsAdded = 0;
  let trophyDelta = 0;
  let leagueBonusGold = 0;
  let leagueBonusElixir = 0;

  const stars = Math.max(0, Math.min(3, Math.floor(Number(result.stars) || 0)));
  const victory = !!result.victory;
  const rawLootGold = Math.max(0, Math.floor(Number(result.lootedGold) || 0));
  const rawLootElixir = Math.max(0, Math.floor(Number(result.lootedElixir) || 0));

  if (result.mode === 'defense') {
    state.stats.defensesPlayed = (state.stats.defensesPlayed || 0) + 1;
    if (victory) {
      state.defenseWins = (state.defenseWins || 0) + 1;
      state.stats.defenseWins = state.defenseWins;
      goldAdded = rawLootGold;
      elixirAdded = rawLootElixir;
      gemsAdded = Math.max(0, Math.floor(Number(result.bonusGems) || 0));
      chipsAdded = Math.max(18, Math.floor(Number(result.rewardChips) || 24));
      trophyDelta = Math.max(0, Math.floor(Number(result.trophyDelta) || 8));
      state.trophies += trophyDelta;
    }
  } else {
    state.stats.attacksPlayed = (state.stats.attacksPlayed || 0) + 1;
    // 第 3 幕复仇首战使用的是向导调集的临时精锐援军，绝不扣减玩家主城原本兵营库存
    if (!result.isIntroRevenge) {
      if (result.usedArmy && typeof result.usedArmy === 'object') {
        for (const tid of TROOP_ORDER) {
          const used = Math.max(0, Math.floor(Number(result.usedArmy[tid]) || 0));
          if (used > 0) {
            state.army[tid] = Math.max(0, (state.army[tid] || 0) - used);
          }
        }
      }
      if (result.usedSpells && typeof result.usedSpells === 'object') {
        for (const sid of SPELL_ORDER) {
          const used = Math.max(0, Math.floor(Number(result.usedSpells[sid]) || 0));
          if (used > 0) {
            state.spells[sid] = Math.max(0, (state.spells[sid] || 0) - used);
          }
        }
      }
    }

    goldAdded = rawLootGold;
    elixirAdded = rawLootElixir;

    if (victory) {
      state.stats.attacksWon = (state.stats.attacksWon || 0) + 1;
      if (stars >= 3) {
        state.stats.threeStarWins = (state.stats.threeStarWins || 0) + 1;
      }
    }

    const isCampaign = result.levelId != null && result.levelId !== '';
    if (isCampaign) {
      const lvId = Number(result.levelId);
      const prevStars = state.campaignStars[lvId] || 0;
      const levelCfg = CAMPAIGN_LEVELS.find((l) => l.id === lvId);
      if (stars > prevStars) {
        state.campaignStars[lvId] = stars;
      }
      if (victory) {
        chipsAdded = prevStars === 0 ? (levelCfg?.rewardChips || 25) : Math.max(10, Math.floor((levelCfg?.rewardChips || 20) * 0.4));
      }
      if (victory && prevStars === 0) {
        gemsAdded = levelCfg ? levelCfg.rewardGems : Math.max(0, Math.floor(Number(result.bonusGems) || 0));
      }
    } else {
      if (typeof result.trophyDelta === 'number' && !Number.isNaN(result.trophyDelta)) {
        trophyDelta = Math.round(result.trophyDelta);
      } else {
        trophyDelta = victory ? 10 + stars * 8 : -Math.min(state.trophies, 10);
      }
      state.trophies = Math.max(0, state.trophies + trophyDelta);

      if (victory) {
        leagueBonusGold = oldLeague.bonusGold;
        leagueBonusElixir = oldLeague.bonusElixir;
        goldAdded += leagueBonusGold;
        elixirAdded += leagueBonusElixir;
        chipsAdded = Math.max(15, Math.floor(Number(result.rewardChips) || 18 + stars * 6));
        gemsAdded = Math.max(0, Math.floor(Number(result.bonusGems) || 0));
      }
    }
  }

  state.stats.bestTrophies = Math.max(state.stats.bestTrophies || 0, state.trophies);
  state.stats.goldLooted = (state.stats.goldLooted || 0) + rawLootGold;
  state.stats.elixirLooted = (state.stats.elixirLooted || 0) + rawLootElixir;

  const actualGoldAdded = Math.min(goldAdded, Math.max(0, caps.gold - state.gold));
  const actualElixirAdded = Math.min(elixirAdded, Math.max(0, caps.elixir - state.elixir));
  state.gold += actualGoldAdded;
  state.elixir += actualElixirAdded;
  state.chips = (state.chips || 0) + chipsAdded;
  state.gems += gemsAdded;

  const newLeague = getLeague(state.trophies);
  const promotedLeague = newLeague.minTrophies > oldLeague.minTrophies ? newLeague : null;

  // 4.0 打怪与攻城经验结算
  const monstersKilled = Math.max(0, Math.floor(Number(result.monstersKilled) || 0));
  const bossesKilled = Math.max(0, Math.floor(Number(result.bossesKilled) || 0));
  if (monstersKilled > 0) state.stats.monstersKilled = (state.stats.monstersKilled || 0) + monstersKilled;
  if (bossesKilled > 0) state.stats.bossesKilled = (state.stats.bossesKilled || 0) + bossesKilled;

  let battleXp = 0;
  if (typeof result.xpGained === 'number' && Number.isFinite(result.xpGained) && result.xpGained > 0) {
    battleXp = Math.floor(result.xpGained);
  } else if (victory) {
    const isCampaign = result.levelId != null && result.levelId !== '';
    if (isCampaign) {
      const levelCfg = CAMPAIGN_LEVELS.find((l) => l.id === Number(result.levelId));
      battleXp = levelCfg?.rewardXp || 80;
    } else if (result.mode === 'defense') {
      battleXp = 45 + getTHLevel(state) * 20;
    } else {
      battleXp = 65 + getTHLevel(state) * 35;
    }
  } else if (monstersKilled > 0) {
    battleXp = monstersKilled * 18 + bossesKilled * 45;
  }
  const xpResult = grantCommanderXp(state, battleXp);

  saveState(state, { flushIdb: true });
  return {
    ok: true,
    goldAdded: actualGoldAdded,
    elixirAdded: actualElixirAdded,
    chipsAdded,
    gemsAdded,
    trophyDelta,
    leagueBonusGold,
    leagueBonusElixir,
    promotedLeague,
    monstersKilled,
    bossesKilled,
    xpAdded: xpResult.xpAdded,
    xpResult,
    commanderLevelUp: xpResult.leveledUp ? xpResult : null,
  };
}

export function getQuestProgress(state, quest) {
  if (!quest) {
    return { current: 0, target: 1, completed: false, claimed: false, canClaim: false };
  }
  let current = 0;
  switch (quest.metric) {
    case 'resourcesCollected':
      current = state?.stats?.resourcesCollected || 0;
      break;
    case 'troopsTrained':
      current = state?.stats?.troopsTrained || 0;
      break;
    case 'attacksWon':
      current = state?.stats?.attacksWon || 0;
      break;
    case 'threeStarWins':
      current = state?.stats?.threeStarWins || 0;
      break;
    case 'wallCount':
      current = getBuildingCount(state, 'wall');
      break;
    case 'thLevel':
      current = getTHLevel(state);
      break;
    case 'defenseWins':
      current = state?.defenseWins || 0;
      break;
    case 'troopUpgrades':
      current = state?.stats?.troopUpgrades || 0;
      break;
    case 'trophies':
      current = Math.max(state?.trophies || 0, state?.stats?.bestTrophies || 0);
      break;
    case 'campaignTotalStars':
      current = Object.values(state?.campaignStars || {}).reduce((acc, v) => acc + (Number(v) || 0), 0);
      break;
    case 'heroesRecruited':
      current = state?.stats?.heroesRecruited || 0;
      break;
    case 'maxHeroStar': {
      let maxS = state?.stats?.maxHeroStar || 1;
      for (const h of state?.heroBench || []) {
        if (h.star > maxS) maxS = h.star;
      }
      current = maxS;
      break;
    }
    case 'monstersKilled':
      current = state?.stats?.monstersKilled || 0;
      break;
    case 'commanderLevel':
      current = Math.max(1, Math.floor(Number(state?.commanderLevel) || 1));
      break;
    default:
      current = 0;
  }

  const claimed = !!state?.claimedQuests?.[quest.id];
  const completed = current >= quest.target;
  return {
    current: Math.min(current, quest.target),
    rawCurrent: current,
    target: quest.target,
    completed,
    claimed,
    canClaim: completed && !claimed,
  };
}

export function getClaimableQuestCount(state) {
  let count = 0;
  for (const q of QUESTS) {
    if (getQuestProgress(state, q).canClaim) count++;
  }
  return count;
}

export function claimQuest(state, questId) {
  const quest = QUESTS.find((q) => q.id === questId);
  if (!quest) return { ok: false, reason: '未找到该成长任务' };

  const progress = getQuestProgress(state, quest);
  if (progress.claimed) return { ok: false, reason: '该任务奖励已领取' };
  if (!progress.completed) return { ok: false, reason: '任务目标尚未达成' };

  state.claimedQuests[questId] = true;
  state.gold += quest.rewardGold || 0;
  state.elixir += quest.rewardElixir || 0;
  state.chips = (state.chips || 0) + (quest.rewardChips || 0);
  state.gems += quest.rewardGems || 0;

  saveState(state);
  return {
    ok: true,
    quest,
    rewardGold: quest.rewardGold || 0,
    rewardElixir: quest.rewardElixir || 0,
    rewardChips: quest.rewardChips || 0,
    rewardGems: quest.rewardGems || 0,
  };
}

export function claimTutorialReward(state) {
  if (!state) return { ok: false, reason: '存档未初始化' };
  state.tutorialStep = 99;
  if (state.tutorialRewardClaimed) {
    saveState(state);
    return { ok: true, alreadyClaimed: true, rewardGold: 0, rewardElixir: 0, rewardGems: 0, rewardXp: 0, xpResult: null };
  }
  state.tutorialRewardClaimed = true;
  const caps = getStorageCaps(state);
  const rewardGold = 500;
  const rewardElixir = 500;
  const rewardGems = 30;
  const rewardXp = 60;
  state.gold = Math.min(caps.gold, (state.gold || 0) + rewardGold);
  state.elixir = Math.min(caps.elixir, (state.elixir || 0) + rewardElixir);
  state.gems = (state.gems || 0) + rewardGems;
  const xpResult = grantCommanderXp(state, rewardXp);
  saveState(state);
  return { ok: true, alreadyClaimed: false, rewardGold, rewardElixir, rewardGems, rewardXp, xpResult };
}

export function restartTutorial(state) {
  if (!state) return { ok: false };
  state.tutorialStep = 0;
  saveState(state);
  return { ok: true };
}

export function isGuideSeen(state, key) {
  return Boolean(state?.guidesSeen && state.guidesSeen[key]);
}

export function markGuideSeen(state, key, value = true) {
  if (!state || !key) return false;
  if (!state.guidesSeen || typeof state.guidesSeen !== 'object') state.guidesSeen = {};
  state.guidesSeen[key] = value;
  saveState(state);
  return true;
}

export function resetMilestoneGuides(state) {
  if (!state) return { ok: false };
  if (!state.guidesSeen || typeof state.guidesSeen !== 'object') state.guidesSeen = {};
  const milestoneKeys = [
    'battle_forbidden_tap',
    'first_storage_limit',
    'first_builder_limit',
    'first_campaign_map',
    'first_boss_stage',
    'th2_unlock',
    'th3_unlock',
    'th4_unlock',
    'th5_unlock',
  ];
  for (const k of milestoneKeys) {
    delete state.guidesSeen[k];
  }
  saveState(state);
  return { ok: true, resetCount: milestoneKeys.length };
}

/**
 * 动态计算主城「波比下一步建议」：永远只给出当下最值得做的 1 件具体的事
 */
export function getPoppyNextStep(state, nowMs = Date.now()) {
  if (!state) return null;
  const th = getTHLevel(state);
  const caps = getStorageCaps(state);
  const freeBuilders = Math.max(0, (state.builders || 1) - getBusyBuilders(state));

  // 1) 资源矿/圣水井可收菜（且仓库未满）
  let collectableGold = 0;
  let collectableElixir = 0;
  for (const b of state.buildings || []) {
    if (b.status !== 'idle') continue;
    const st = Math.floor(Number(b.stored) || 0);
    if (b.type === 'goldmine' && st >= 12 && (state.gold || 0) < caps.gold) collectableGold += st;
    if (b.type === 'collector' && st >= 12 && (state.elixir || 0) < caps.elixir) collectableElixir += st;
  }
  if (collectableGold + collectableElixir >= 20) {
    return {
      id: 'collect',
      tag: '收菜',
      text: '点泡泡收一波金矿和圣水！',
      action: 'collectAll',
    };
  }

  // 2) 基础核心建筑还没建齐（金矿/圣水/兵营/酒馆）
  if (!hasBuiltBuilding(state, 'goldmine') && getBuildingCount(state, 'goldmine') === 0) {
    return { id: 'build_goldmine', tag: '建家', text: '先建 1 座赛博金矿产金币', action: 'openShopResource' };
  }
  if (!hasBuiltBuilding(state, 'collector') && getBuildingCount(state, 'collector') === 0) {
    return { id: 'build_collector', tag: '建家', text: '建 1 座圣水井供练兵法术', action: 'openShopResource' };
  }
  if (!hasBuiltBuilding(state, 'barracks') && getBuildingCount(state, 'barracks') === 0) {
    return { id: 'build_barracks', tag: '军事', text: '建 1 座兵营训练部落大军', action: 'openShopArmy' };
  }
  if (!hasBuiltBuilding(state, 'tavern') && getBuildingCount(state, 'tavern') === 0) {
    return { id: 'build_tavern', tag: '招将', text: '建英雄酒馆招募赛博英雄', action: 'openShopArmy' };
  }

  // 3) 酒馆还有空上阵位，或拥有免费刷牌
  const squadLimit = getHeroSquadLimit(state);
  const squadLen = (state.heroSquad || []).length;
  const benchLen = (state.heroBench || []).length;
  const freeRolls = Math.max(0, Math.floor(Number(state.shop?.freeRerolls) || 0));
  if (hasBuiltBuilding(state, 'tavern')) {
    if (squadLen < squadLimit && (benchLen > squadLen || (state.gold || 0) >= 120)) {
      return {
        id: 'tavern_slot',
        tag: '英雄',
        text: `酒馆还能多上阵 ${squadLimit - squadLen} 位英雄`,
        action: 'openTavern',
      };
    }
    if (freeRolls > 0 && benchLen < BENCH_MAX_SIZE && (state.gold || 0) >= 120) {
      return {
        id: 'tavern_free_roll',
        tag: '酒馆',
        text: `酒馆有 ${freeRolls} 次免费刷牌！`,
        action: 'openTavern',
      };
    }
  }

  // 4) 兵营部队未满且圣水足够
  if (hasBuiltBuilding(state, 'barracks')) {
    const cap = getArmyCapacity(state);
    const used = getArmyUsed(state) + (state.trainingQueue || []).reduce((acc, q) => acc + (TROOPS[q.troopId]?.space || 1), 0);
    if (cap > 0 && used < Math.floor(cap * 0.72) && (state.elixir || 0) >= 50) {
      return {
        id: 'train_army',
        tag: '练兵',
        text: `部队未满（${used}/${cap}），去兵营补兵`,
        action: 'openArmy',
      };
    }
  }

  // 5) 2本后法术槽有空位
  if (th >= 2) {
    const spellCap = getSpellCapacity(state);
    const spellUsed = getSpellUsed(state);
    if (spellCap > 0 && spellUsed < spellCap && (state.elixir || 0) >= 90) {
      return {
        id: 'brew_spell',
        tag: '法术',
        text: '法术槽空着，去配狂暴/治疗',
        action: 'openSpells',
      };
    }
  }

  // 6) 3本后尚未建奥术科技所
  if (th >= 3 && !hasBuiltBuilding(state, 'lab') && getBuildingCount(state, 'lab') === 0) {
    return {
      id: 'build_lab',
      tag: '科技',
      text: '3本解锁科技所，建好升士兵',
      action: 'openShopArmy',
    };
  }

  // 7) 金币足够升级大本营且有空闲工人
  const thB = (state.buildings || []).find((b) => b.type === 'townhall');
  const thBusy = thB && (thB.status === 'building' || thB.status === 'upgrading') && (thB.finishAt || 0) > nowMs;
  if (thB && th < 5 && !thBusy) {
    const nextTh = BUILDINGS.townhall?.levels?.[th];
    if (nextTh && (state.gold || 0) >= (nextTh.costGold || 0) && freeBuilders > 0) {
      return {
        id: 'upgrade_th',
        tag: '升本',
        text: `金币够升 ${th + 1} 级大本营啦！`,
        action: 'focusTownhall',
      };
    }
  }

  // 8) 还有未通关或未满星的战役关卡
  const nextCamp = CAMPAIGN_LEVELS.find((lv) => (state.campaignStars?.[lv.id] || 0) < 1)
    || CAMPAIGN_LEVELS.find((lv) => (state.campaignStars?.[lv.id] || 0) < 3);
  if (nextCamp) {
    const isCleared = (state.campaignStars?.[nextCamp.id] || 0) >= 1;
    return {
      id: 'campaign_next',
      tag: '出征',
      text: isCleared
        ? `冲刺第 ${nextCamp.id} 关拿满 3★赢宝石！`
        : `去推第 ${nextCamp.id} 关抢资源升级！`,
      action: 'openCampaign',
    };
  }

  return {
    id: 'raid_endgame',
    tag: '巅峰',
    text: '12关已满星，去掠夺冲杯！',
    action: 'openRaid',
  };
}
