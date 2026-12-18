// 《烽火部落：赛博之城》4.0 核心游戏状态机、从零拓荒、首领经验等级、弈子酒馆与存档兼容模块
// 纯原生 ES Module，零外部依赖，兼容 1.0~3.0 旧存档自动平滑升级

import {
  GRID_SIZE,
  ARENA_COLS,
  ARENA_ROWS,
  TOWNHALL_TIERS,
  HERO_COST_META,
  BUILDINGS,
  TROOPS,
  TROOP_ORDER,
  SPELLS,
  SPELL_ORDER,
  HEROES,
  HERO_ORDER,
  HACK_AUGMENTS,
  QUESTS,
  CAMPAIGN_LEVELS,
  computeActiveTraits,
  generateHackWaveBase,
  getLeague,
} from './config.js';

export const STORAGE_KEY = 'clash_pocket_save_v1';
const SAVE_CODE_PREFIX = 'FHBL1:';
export const BENCH_MAX_SIZE = 18;
const SHOP_OFFER_COUNT = 5;
const SHOP_ROLL_GOLD_COST = 120;
const SHOP_ROLL_CHIP_COST = 15;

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
    isHackedShop: false,
    hackTag: '',
    freeRerolls: 2,
  };
}

function drawAugmentChoices(excludeIds = []) {
  const excluded = new Set(excludeIds);
  const pool = HACK_AUGMENTS.filter((a) => !excluded.has(a.id));
  const src = pool.length >= 3 ? [...pool] : [...HACK_AUGMENTS];
  for (let i = src.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [src[i], src[j]] = [src[j], src[i]];
  }
  return src.slice(0, 3).map((a) => ({ ...a, params: { ...(a.params || {}) } }));
}

function assignDefaultArenaPos(state, uid, heroId) {
  const cfg = HEROES[heroId];
  const isRanged = cfg ? cfg.range >= 2.5 : false;
  const preferRow = isRanged ? 3 : 2;
  const altRow = isRanged ? 2 : 3;
  const cols = [2, 3, 1, 4, 0, 5];

  const occupied = new Set();
  for (const [otherUid, pos] of Object.entries(state.arenaFormation || {})) {
    if (otherUid === uid || !state.heroSquad.includes(otherUid)) continue;
    if (pos && Number.isInteger(pos.col) && Number.isInteger(pos.row)) {
      occupied.add(`${pos.col},${pos.row}`);
    }
  }

  for (const r of [preferRow, altRow]) {
    for (const c of cols) {
      if (!occupied.has(`${c},${r}`)) {
        state.arenaFormation[uid] = { col: c, row: r };
        return state.arenaFormation[uid];
      }
    }
  }
  state.arenaFormation[uid] = { col: 0, row: preferRow };
  return state.arenaFormation[uid];
}

export function ensureArenaFormationValid(state) {
  if (!state.arenaFormation || typeof state.arenaFormation !== 'object') {
    state.arenaFormation = {};
  }
  const squadSet = new Set(state.heroSquad || []);
  const used = new Set();

  // 清除已不在编队中的旧站位并修复冲突
  for (const uid of Object.keys(state.arenaFormation)) {
    if (!squadSet.has(uid)) {
      delete state.arenaFormation[uid];
    }
  }

  for (const uid of state.heroSquad || []) {
    const hero = (state.heroBench || []).find((h) => h.uid === uid);
    if (!hero) continue;
    const pos = state.arenaFormation[uid];
    const valid =
      pos &&
      Number.isInteger(pos.col) &&
      Number.isInteger(pos.row) &&
      pos.col >= 0 &&
      pos.col < ARENA_COLS &&
      pos.row >= 2 &&
      pos.row < ARENA_ROWS &&
      !used.has(`${pos.col},${pos.row}`);

    if (valid) {
      used.add(`${pos.col},${pos.row}`);
    } else {
      const assigned = assignDefaultArenaPos(state, uid, hero.heroId);
      used.add(`${assigned.col},${assigned.row}`);
    }
  }
}

export function createInitialState() {
  const now = Date.now();
  return {
    version: 4,
    villageName: '烽火部落',
    gold: 900,
    elixir: 750,
    gems: 80,
    chips: 100,
    builders: 2,
    trophies: 0,
    commanderLevel: 1,
    commanderXp: 0,
    tutorialStep: 0,
    tutorialRewardClaimed: false,
    nextBuildingId: 30,
    nextHeroUid: 10,
    // 4.0 真正的「从零开始」拓荒开局：整片阳光绿野上只有 1 座 1 级赛博大本营（拓荒前哨）！
    buildings: [
      makeBuilding('b_1', 'townhall', 7, 7, 1, 0),
    ],
    // 开局少量侦察小队，助玩家建营招将后即可打第 1 关攻城怪拿经验升级
    army: {
      barbarian: 6,
      archer: 4,
      giant: 0,
      goblin: 0,
      wallbreaker: 0,
    },
    spells: {
      rage: 0,
      heal: 0,
    },
    troopLevels: {
      barbarian: 1,
      archer: 1,
      giant: 1,
      goblin: 1,
      wallbreaker: 1,
    },
    trainingQueue: [],
    // 4.0 拓荒开局赠送 1 位前排肉盾英雄 1★ 铁壁·波比 并自动上阵，酒馆招募第 2 位伙伴即可满编
    heroBench: [
      { uid: 'h_1', heroId: 'poppy', star: 1 },
    ],
    heroSquad: ['h_1'],
    shop: createInitialShop(1),
    hackRun: null,
    arenaStats: {
      wins: 0,
      losses: 0,
      streak: 0,
      bestStreak: 0,
      rating: 1000,
    },
    arenaFormation: {
      h_1: { col: 2, row: 2 },
    },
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
      hackRunsWon: 0,
      hackWavesCleared: 0,
      arenaWins: 0,
      monstersKilled: 0,
      bossesKilled: 0,
      xpGained: 0,
    },
    lastTickMs: now,
  };
}

function normalizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.buildings)) {
    return base;
  }

  const rawVersion = Number(raw.version) || 1;
  const isLegacyV1 = rawVersion < 2;

  let tutorialStep = typeof raw.tutorialStep === 'number' ? raw.tutorialStep : base.tutorialStep;
  if (rawVersion < 4 && tutorialStep >= 5 && tutorialStep < 99) {
    tutorialStep = raw.tutorialRewardClaimed ? 99 : 5;
  }

  const state = {
    ...base,
    version: 4,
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
    commanderLevel: 1,
    commanderXp: Math.max(0, Math.floor(Number(raw.commanderXp) || 0)),
    tutorialStep,
    tutorialRewardClaimed: Boolean(raw.tutorialRewardClaimed),
    nextBuildingId: Math.max(30, Math.floor(Number(raw.nextBuildingId) || 30)),
    nextHeroUid: Math.max(10, Math.floor(Number(raw.nextHeroUid) || 10)),
    buildings: [],
    army: { ...base.army },
    spells: { ...base.spells },
    troopLevels: { ...base.troopLevels },
    trainingQueue: [],
    heroBench: [],
    heroSquad: [],
    shop: null,
    hackRun: null,
    arenaStats: {
      ...base.arenaStats,
      ...(raw.arenaStats && typeof raw.arenaStats === 'object' ? raw.arenaStats : {}),
    },
    arenaFormation:
      raw.arenaFormation && typeof raw.arenaFormation === 'object' ? { ...raw.arenaFormation } : {},
    campaignStars: raw.campaignStars && typeof raw.campaignStars === 'object' ? { ...raw.campaignStars } : {},
    defenseWins: Math.max(0, Math.floor(Number(raw.defenseWins) || 0)),
    claimedQuests: raw.claimedQuests && typeof raw.claimedQuests === 'object' ? { ...raw.claimedQuests } : {},
    stats: { ...base.stats, ...(raw.stats && typeof raw.stats === 'object' ? raw.stats : {}) },
    lastTickMs: Number(raw.lastTickMs) > 0 ? Number(raw.lastTickMs) : Date.now(),
  };

  // 校验并清洗建筑列表
  const seenIds = new Set();
  for (const b of raw.buildings) {
    if (!b || typeof b !== 'object' || !BUILDINGS[b.type]) continue;
    const cfg = BUILDINGS[b.type];
    const x = Math.floor(Number(b.x));
    const y = Math.floor(Number(b.y));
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

  // 首领等级与经验平滑迁移（老存档自动按大本营等级补齐合理初始首领等级）
  const migratedThLevel = getTHLevel(state);
  if (raw.commanderLevel !== undefined && Number.isFinite(Number(raw.commanderLevel)) && Number(raw.commanderLevel) >= 1) {
    state.commanderLevel = Math.max(1, Math.min(50, Math.floor(Number(raw.commanderLevel))));
  } else {
    state.commanderLevel = Math.max(1, migratedThLevel);
  }
  state.commanderXp = Math.max(0, Math.floor(Number(raw.commanderXp) || 0));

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

  // 赛博弈子数据迁移与校验（1.0 古老存档若无英雄则补齐初始铁壁·波比，现有存档完整保留全部英雄）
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

  if (state.heroBench.length === 0) {
    state.heroBench = [
      { uid: 'h_1', heroId: 'poppy', star: 1 },
    ];
    state.heroSquad = ['h_1'];
  } else {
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

  // 最高弈子星级回填
  let maxStar = state.stats.maxHeroStar || 1;
  for (const h of state.heroBench) {
    if (h.star > maxStar) maxStar = h.star;
  }
  state.stats.maxHeroStar = maxStar;

  // 商店结构校验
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
        hackedBonus: typeof o?.hackedBonus === 'string' ? o.hackedBonus : '',
      };
    });
    state.shop = {
      offers: cleanOffers,
      isHackedShop: !!raw.shop.isHackedShop,
      hackTag: typeof raw.shop.hackTag === 'string' ? raw.shop.hackTag : '',
      freeRerolls: Math.max(0, Math.floor(Number(raw.shop.freeRerolls) || 0)),
    };
  } else {
    state.shop = createInitialShop(th);
  }

  // 黑客入侵进行中存档保留与校验
  if (raw.hackRun && typeof raw.hackRun === 'object' && raw.hackRun.active) {
    const waveIdx = Math.max(1, Math.min(5, Math.floor(Number(raw.hackRun.waveIndex) || 1)));
    const activeHacks = Array.isArray(raw.hackRun.activeHacks)
      ? raw.hackRun.activeHacks
          .map((a) => {
            const id = typeof a === 'string' ? a : a?.id;
            const found = HACK_AUGMENTS.find((x) => x.id === id);
            return found ? { ...found, params: { ...found.params } } : null;
          })
          .filter(Boolean)
      : [];
    const pendingChoices = Array.isArray(raw.hackRun.pendingChoices)
      ? raw.hackRun.pendingChoices
          .map((a) => {
            const id = typeof a === 'string' ? a : a?.id;
            const found = HACK_AUGMENTS.find((x) => x.id === id);
            return found ? { ...found, params: { ...found.params } } : null;
          })
          .filter(Boolean)
      : [];
    const waveBase =
      raw.hackRun.currentWaveBase && Array.isArray(raw.hackRun.currentWaveBase.buildings)
        ? raw.hackRun.currentWaveBase
        : generateHackWaveBase(waveIdx, th);

    const rawRerolls = raw.hackRun.rerollsLeft;
    const rerollsLeft =
      rawRerolls !== undefined && rawRerolls !== null && Number.isFinite(Number(rawRerolls))
        ? Math.max(0, Math.floor(Number(rawRerolls)))
        : pendingChoices.length > 0
          ? 1
          : 0;

    state.hackRun = {
      active: true,
      waveIndex: waveIdx,
      totalWaves: 5,
      pendingChoices,
      rerollsLeft,
      activeHacks,
      currentWaveBase: waveBase,
      totalLootGold: Math.max(0, Math.floor(Number(raw.hackRun.totalLootGold) || 0)),
      totalLootElixir: Math.max(0, Math.floor(Number(raw.hackRun.totalLootElixir) || 0)),
      totalLootChips: Math.max(0, Math.floor(Number(raw.hackRun.totalLootChips) || 0)),
      totalLootGems: Math.max(0, Math.floor(Number(raw.hackRun.totalLootGems) || 0)),
      completedWaves: Math.max(0, Math.floor(Number(raw.hackRun.completedWaves) || 0)),
      finished: false,
      victory: false,
    };
  }

  state.arenaStats = {
    wins: Math.max(0, Math.floor(Number(state.arenaStats.wins) || 0)),
    losses: Math.max(0, Math.floor(Number(state.arenaStats.losses) || 0)),
    streak: Math.max(0, Math.floor(Number(state.arenaStats.streak) || 0)),
    bestStreak: Math.max(0, Math.floor(Number(state.arenaStats.bestStreak) || 0)),
    rating: Math.max(800, Math.floor(Number(state.arenaStats.rating) || 1000)),
  };

  if (isLegacyV1) {
    state.stats.arenaWins = state.arenaStats.wins;
  }
  state.stats.defenseWins = Math.max(state.stats.defenseWins || 0, state.defenseWins);
  ensureArenaFormationValid(state);
  return state;
}

export function loadState() {
  const raw = safeStorageGet(STORAGE_KEY);
  if (!raw) {
    const fresh = createInitialState();
    saveState(fresh);
    return fresh;
  }
  try {
    const parsed = JSON.parse(raw);
    const normalized = normalizeState(parsed);
    if (!parsed.version || Number(parsed.version) < 4) {
      saveState(normalized);
    }
    return normalized;
  } catch {
    const fresh = createInitialState();
    saveState(fresh);
    return fresh;
  }
}

export function saveState(state) {
  if (!state) return false;
  try {
    return safeStorageSet(STORAGE_KEY, JSON.stringify(state));
  } catch {
    return false;
  }
}

export function resetState() {
  const fresh = createInitialState();
  saveState(fresh);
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
    if (!parsed || !Array.isArray(parsed.buildings) || !parsed.buildings.some((b) => b && b.type === 'townhall')) {
      return { ok: false, reason: '存档内容不完整或格式错误' };
    }
    const nextState = normalizeState(parsed);
    nextState.lastTickMs = Date.now();
    saveState(nextState);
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
  const freeBuilders = (state?.builders || 2) - getBusyBuilders(state);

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

export function canPlaceBuilding(buildings, x, y, size, ignoreId = null) {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (x < 0 || y < 0 || x + size > GRID_SIZE || y + size > GRID_SIZE) return false;
  for (const b of buildings || []) {
    if (ignoreId && b.id === ignoreId) continue;
    const bSize = BUILDINGS[b.type]?.size || 1;
    const overlap = x < b.x + bSize && x + size > b.x && y < b.y + bSize && y + size > b.y;
    if (overlap) return false;
  }
  return true;
}

export function findNearestValidSpot(buildings, size, preferX = 8, preferY = 8) {
  const startX = Math.max(0, Math.min(GRID_SIZE - size, Math.round(preferX)));
  const startY = Math.max(0, Math.min(GRID_SIZE - size, Math.round(preferY)));
  let best = null;
  let bestDist = Infinity;

  for (let y = 1; y <= GRID_SIZE - size - 1; y++) {
    for (let x = 1; x <= GRID_SIZE - size - 1; x++) {
      if (!canPlaceBuilding(buildings, x, y, size)) continue;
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
      if (canPlaceBuilding(buildings, x, y, size)) return { x, y };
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
    const pos = state?.arenaFormation?.[uid] || null;
    result.push({
      uid: h.uid,
      heroId: h.heroId,
      star: h.star,
      col: pos ? pos.col : 2,
      row: pos ? pos.row : 2,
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

export function rollHeroShop(state, useChip = false) {
  if (!state.shop) state.shop = createInitialShop(getTHLevel(state));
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

  // 22% 概率触发「黑客入侵商店」彩蛋
  const isHackedShop = Math.random() < 0.22;
  let hackTag = '';
  let discountRatio = 1;
  let highTierBoost = false;
  let hackedBonus = '';

  if (isHackedShop) {
    const modeRoll = Math.random();
    if (modeRoll < 0.38) {
      hackTag = '黑客半价漏洞 · 全场五折';
      discountRatio = 0.5;
      hackedBonus = '五折';
    } else if (modeRoll < 0.74) {
      hackTag = '暗网高费注入 · 稀缺弈子暴增';
      highTierBoost = true;
      hackedBonus = '高阶';
    } else {
      hackTag = '算力溢出彩蛋 · 附赠1次免费刷新';
      state.shop.freeRerolls += 1;
      hackedBonus = '加刷';
    }
  }

  state.shop.offers = buildShopOffers(th, { discountRatio, highTierBoost, hackedBonus });
  state.shop.isHackedShop = isHackedShop;
  state.shop.hackTag = hackTag;

  saveState(state);
  return {
    ok: true,
    shop: state.shop,
    isHackedShop,
    hackTag,
    usedFree,
    costGold,
    costChips,
  };
}

export function buyHeroOffer(state, index) {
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
        delete state.arenaFormation[sac1.uid];
        delete state.arenaFormation[sac2.uid];

        keepHero = keep;
        merged.push({ heroId: keep.heroId, uid: keep.uid, newStar: keep.star });
        state.stats.heroStarUps = (state.stats.heroStarUps || 0) + 1;
        state.stats.maxHeroStar = Math.max(state.stats.maxHeroStar || 1, keep.star);
        didMerge = true;
        break;
      }
    }
  }

  // 若出战编队仍有空位，且小队里尚未上阵同款弈子，自动加入出战小队
  const squadLimit = getHeroSquadLimit(state);
  const squadHeroIds = new Set(getSquadHeroes(state).map((h) => h.heroId));
  if (
    state.heroSquad.length < squadLimit &&
    !state.heroSquad.includes(keepHero.uid) &&
    !squadHeroIds.has(keepHero.heroId)
  ) {
    state.heroSquad.push(keepHero.uid);
    assignDefaultArenaPos(state, keepHero.uid, keepHero.heroId);
  }

  ensureArenaFormationValid(state);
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
  if (idx < 0) return { ok: false, reason: '未找到该赛博弈子' };
  if (state.heroBench.length <= 1) {
    return { ok: false, reason: '至少需保留 1 名赛博弈子' };
  }

  const hero = state.heroBench[idx];
  const val = getHeroSellValue(hero);
  state.heroBench.splice(idx, 1);
  state.heroSquad = state.heroSquad.filter((id) => id !== uid);
  delete state.arenaFormation[uid];

  // 确保小队永不为空
  if (state.heroSquad.length === 0 && state.heroBench.length > 0) {
    const best = [...state.heroBench].sort((a, b) => b.star - a.star || (HEROES[b.heroId]?.cost || 1) - (HEROES[a.heroId]?.cost || 1))[0];
    state.heroSquad.push(best.uid);
    assignDefaultArenaPos(state, best.uid, best.heroId);
  }

  // 出售弈子全额返还金币与芯片，避免满仓时意外吞没退款
  const refundGold = val.gold;
  state.gold += refundGold;
  state.chips = (state.chips || 0) + val.chips;

  ensureArenaFormationValid(state);
  saveState(state);
  return { ok: true, hero, refundGold, refundChips: val.chips };
}

export function toggleHeroInSquad(state, uid) {
  const hero = state.heroBench.find((h) => h.uid === uid);
  if (!hero) return { ok: false, reason: '未找到该赛博弈子' };

  const inIdx = state.heroSquad.indexOf(uid);
  if (inIdx >= 0) {
    if (state.heroSquad.length <= 1) {
      return { ok: false, reason: '出战小队至少需要保留 1 名弈子' };
    }
    state.heroSquad.splice(inIdx, 1);
    delete state.arenaFormation[uid];
    ensureArenaFormationValid(state);
    saveState(state);
    return { ok: true, inSquad: false, hero };
  }

  const limit = getHeroSquadLimit(state);
  if (state.heroSquad.length >= limit) {
    return { ok: false, reason: `出战席位已满（上限 ${limit} 人，升级大本营可扩编）` };
  }

  state.heroSquad.push(uid);
  assignDefaultArenaPos(state, uid, hero.heroId);
  ensureArenaFormationValid(state);
  saveState(state);
  return { ok: true, inSquad: true, hero };
}

export function setArenaHeroPos(state, uid, col, row) {
  const hero = state.heroBench.find((h) => h.uid === uid);
  if (!hero) return { ok: false, reason: '未找到该弈子' };
  if (!state.heroSquad.includes(uid)) {
    return { ok: false, reason: '请先将该弈子编入出战小队' };
  }

  const c = Math.floor(Number(col));
  const r = Math.floor(Number(row));
  if (c < 0 || c >= ARENA_COLS || r < 2 || r >= ARENA_ROWS) {
    return { ok: false, reason: '请放置在我方后两排战术格内' };
  }

  ensureArenaFormationValid(state);
  const oldPos = state.arenaFormation[uid] ? { ...state.arenaFormation[uid] } : null;

  // 若目标格已有其他友方弈子，自动互换位置
  let swappedUid = null;
  for (const otherUid of state.heroSquad) {
    if (otherUid === uid) continue;
    const pos = state.arenaFormation[otherUid];
    if (pos && pos.col === c && pos.row === r) {
      swappedUid = otherUid;
      if (oldPos) {
        state.arenaFormation[otherUid] = oldPos;
      } else {
        assignDefaultArenaPos(state, otherUid, state.heroBench.find((h) => h.uid === otherUid)?.heroId);
      }
      break;
    }
  }

  state.arenaFormation[uid] = { col: c, row: r };
  saveState(state);
  return { ok: true, uid, col: c, row: r, swappedUid };
}

// ==================== 2.0 创新模式：黑客入侵协议 & 赛博弈战竞技场 ====================

export function startHackRun(state) {
  const th = getTHLevel(state);
  const waveBase = generateHackWaveBase(1, th);
  const pendingChoices = drawAugmentChoices([]);
  state.hackRun = {
    active: true,
    waveIndex: 1,
    totalWaves: 5,
    pendingChoices,
    rerollsLeft: 1,
    activeHacks: [],
    currentWaveBase: waveBase,
    totalLootGold: 0,
    totalLootElixir: 0,
    totalLootChips: 0,
    totalLootGems: 0,
    completedWaves: 0,
    finished: false,
    victory: false,
  };
  saveState(state);
  return { ok: true, hackRun: state.hackRun };
}

export function pickHackAugment(state, augmentId) {
  const run = state.hackRun;
  if (!run || !run.active) {
    return { ok: false, reason: '当前没有进行中的黑客入侵协议' };
  }
  if (!Array.isArray(run.pendingChoices) || run.pendingChoices.length === 0) {
    return { ok: false, reason: '当前波次无需选择协议强化' };
  }
  const targetId = typeof augmentId === 'string' ? augmentId : augmentId?.id;
  const picked = run.pendingChoices.find((a) => a.id === targetId);
  if (!picked) {
    return { ok: false, reason: '未在候选中找到该强化协议' };
  }

  run.activeHacks.push({ ...picked, params: { ...(picked.params || {}) } });
  run.pendingChoices = [];
  run.rerollsLeft = 0;
  saveState(state);
  return { ok: true, augment: picked, hackRun: run };
}

export function rerollHackChoices(state) {
  const run = state.hackRun;
  if (!run || !run.active) {
    return { ok: false, reason: '当前没有进行中的黑客入侵协议' };
  }
  if (!Array.isArray(run.pendingChoices) || run.pendingChoices.length === 0) {
    return { ok: false, reason: '当前暂无可刷新的协议候选' };
  }
  if ((run.rerollsLeft ?? 0) <= 0) {
    return { ok: false, reason: '本波免费刷新次数已用完' };
  }
  const ownedIds = (run.activeHacks || []).map((a) => a.id);
  const prevIds = (run.pendingChoices || []).map((a) => a.id);
  let nextChoices = drawAugmentChoices([...ownedIds, ...prevIds]);
  if (nextChoices.length < 3) {
    nextChoices = drawAugmentChoices(ownedIds);
  }
  run.pendingChoices = nextChoices;
  run.rerollsLeft = Math.max(0, (run.rerollsLeft ?? 1) - 1);
  saveState(state);
  return { ok: true, hackRun: run };
}

export function advanceHackRun(state, battleResult) {
  const run = state.hackRun;
  if (!run || !run.active) {
    return { ok: false, reason: '当前没有活跃的黑客入侵远征' };
  }

  const caps = getStorageCaps(state);
  const th = getTHLevel(state);
  const victory = !!battleResult?.victory;
  const waveBase = run.currentWaveBase || generateHackWaveBase(run.waveIndex, th);

  const hasBountyHack = run.activeHacks.some((h) => h.id === 'hack_bounty_double');
  const bountyAug = HACK_AUGMENTS.find((h) => h.id === 'hack_bounty_double');
  const goldMult = hasBountyHack ? bountyAug.params.goldMult : 1;
  const elixirMult = hasBountyHack ? bountyAug.params.elixirMult : 1;
  const extraHackChips = hasBountyHack ? bountyAug.params.bonusChips : 0;

  const hasEngineGold = typeof battleResult?.lootedGold === 'number' && Number.isFinite(battleResult.lootedGold);
  const hasEngineElixir = typeof battleResult?.lootedElixir === 'number' && Number.isFinite(battleResult.lootedElixir);
  const rawGold = hasEngineGold
    ? Math.max(0, Math.floor(battleResult.lootedGold))
    : Math.floor((victory ? waveBase.rewardGold : 0) * goldMult);
  const rawElixir = hasEngineElixir
    ? Math.max(0, Math.floor(battleResult.lootedElixir))
    : Math.floor((victory ? waveBase.rewardElixir : 0) * elixirMult);
  let chipsAdded = victory ? (waveBase.rewardChips || 25) + extraHackChips : Math.floor((waveBase.rewardChips || 20) * 0.35);
  let gemsAdded = victory ? (waveBase.rewardGems || 0) : 0;

  let runFinished = false;
  let runVictory = false;

  if (victory) {
    run.completedWaves += 1;
    state.stats.hackWavesCleared = (state.stats.hackWavesCleared || 0) + 1;
    state.stats.attacksWon = (state.stats.attacksWon || 0) + 1;
    if ((battleResult?.stars || 0) >= 3) {
      state.stats.threeStarWins = (state.stats.threeStarWins || 0) + 1;
    }

    if (run.waveIndex >= run.totalWaves) {
      // 全部 5 波通关！发放终极奖励
      runFinished = true;
      runVictory = true;
      run.active = false;
      run.finished = true;
      run.victory = true;
      chipsAdded += 60;
      gemsAdded += 20 + th * 4;
      state.stats.hackRunsWon = (state.stats.hackRunsWon || 0) + 1;
    } else {
      run.waveIndex += 1;
      run.currentWaveBase = generateHackWaveBase(run.waveIndex, th);
      run.pendingChoices = drawAugmentChoices(run.activeHacks.map((a) => a.id));
      run.rerollsLeft = 1;
    }
  } else {
    runFinished = true;
    runVictory = false;
    run.active = false;
    run.finished = true;
    run.victory = false;
  }

  state.stats.attacksPlayed = (state.stats.attacksPlayed || 0) + 1;

  const goldAdded = Math.min(rawGold, Math.max(0, caps.gold - state.gold));
  const elixirAdded = Math.min(rawElixir, Math.max(0, caps.elixir - state.elixir));
  state.gold += goldAdded;
  state.elixir += elixirAdded;
  state.chips = (state.chips || 0) + chipsAdded;
  state.gems += gemsAdded;

  run.totalLootGold += goldAdded;
  run.totalLootElixir += elixirAdded;
  run.totalLootChips += chipsAdded;
  run.totalLootGems += gemsAdded;

  state.stats.goldLooted = (state.stats.goldLooted || 0) + rawGold;
  state.stats.elixirLooted = (state.stats.elixirLooted || 0) + rawElixir;

  const monstersKilled = Math.max(0, Math.floor(Number(battleResult?.monstersKilled) || 0));
  const bossesKilled = Math.max(0, Math.floor(Number(battleResult?.bossesKilled) || 0));
  if (monstersKilled > 0) state.stats.monstersKilled = (state.stats.monstersKilled || 0) + monstersKilled;
  if (bossesKilled > 0) state.stats.bossesKilled = (state.stats.bossesKilled || 0) + bossesKilled;

  const rawXp =
    typeof battleResult?.xpGained === 'number' && Number.isFinite(battleResult.xpGained) && battleResult.xpGained > 0
      ? Math.floor(battleResult.xpGained)
      : victory
        ? (waveBase.rewardXp || 65 + run.waveIndex * 35)
        : 15;
  const xpResult = grantCommanderXp(state, rawXp);

  saveState(state);
  return {
    ok: true,
    hackRun: run,
    victory,
    goldAdded,
    elixirAdded,
    chipsAdded,
    gemsAdded,
    monstersKilled,
    bossesKilled,
    xpAdded: xpResult.xpAdded,
    xpResult,
    commanderLevelUp: xpResult.leveledUp ? xpResult : null,
    runFinished,
    runVictory,
  };
}

export function abandonHackRun(state) {
  state.hackRun = null;
  saveState(state);
  return { ok: true };
}

export function applyArenaResult(state, result) {
  if (!result || typeof result !== 'object') {
    return { ok: false, reason: '竞技场战报为空' };
  }
  if (!state.arenaStats) {
    state.arenaStats = { wins: 0, losses: 0, streak: 0, bestStreak: 0, rating: 1000 };
  }

  const victory = !!result.victory;
  const caps = getStorageCaps(state);
  let ratingDelta = 0;
  let goldAdded = 0;
  let elixirAdded = 0;
  let chipsAdded = 0;
  let gemsAdded = 0;

  if (victory) {
    state.arenaStats.wins += 1;
    state.arenaStats.streak += 1;
    state.arenaStats.bestStreak = Math.max(state.arenaStats.bestStreak || 0, state.arenaStats.streak);
    ratingDelta =
      typeof result.ratingDelta === 'number' && !Number.isNaN(result.ratingDelta)
        ? Math.round(result.ratingDelta)
        : 24 + Math.min(20, state.arenaStats.streak * 4);
    state.arenaStats.rating += ratingDelta;
    state.stats.arenaWins = state.arenaStats.wins;

    const rawGold = Math.max(0, Math.floor(Number(result.lootedGold) || 500));
    const rawElixir = Math.max(0, Math.floor(Number(result.lootedElixir) || 400));
    const streakChipBonus = Math.min(30, (state.arenaStats.streak - 1) * 6);
    chipsAdded = Math.max(20, Math.floor(Number(result.rewardChips) || 35)) + streakChipBonus;
    gemsAdded = state.arenaStats.streak > 0 && state.arenaStats.streak % 3 === 0 ? 12 : 0;

    goldAdded = Math.min(rawGold, Math.max(0, caps.gold - state.gold));
    elixirAdded = Math.min(rawElixir, Math.max(0, caps.elixir - state.elixir));
  } else {
    state.arenaStats.losses = (state.arenaStats.losses || 0) + 1;
    state.arenaStats.streak = 0;
    ratingDelta =
      typeof result.ratingDelta === 'number' && !Number.isNaN(result.ratingDelta)
        ? Math.round(result.ratingDelta)
        : -Math.min(Math.max(0, state.arenaStats.rating - 800), 14);
    state.arenaStats.rating = Math.max(800, state.arenaStats.rating + ratingDelta);
    // 战败也给予少量实战芯片补贴，保持正反馈
    chipsAdded = 12;
  }

  state.gold += goldAdded;
  state.elixir += elixirAdded;
  state.chips = (state.chips || 0) + chipsAdded;
  state.gems += gemsAdded;

  const th = getTHLevel(state);
  const arenaXp =
    typeof result.xpGained === 'number' && Number.isFinite(result.xpGained) && result.xpGained > 0
      ? Math.floor(result.xpGained)
      : victory
        ? 45 + th * 12
        : 15;
  const xpResult = grantCommanderXp(state, arenaXp);

  saveState(state);
  return {
    ok: true,
    victory,
    ratingDelta,
    newRating: state.arenaStats.rating,
    streak: state.arenaStats.streak,
    goldAdded,
    elixirAdded,
    chipsAdded,
    gemsAdded,
    xpAdded: xpResult.xpAdded,
    xpResult,
    commanderLevelUp: xpResult.leveledUp ? xpResult : null,
  };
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

  // 1. 结算完工建筑与升级（同步授予首领经验）
  let commanderXpGained = 0;
  const commanderLevelUps = [];
  for (const b of state.buildings) {
    if ((b.status === 'building' || b.status === 'upgrading') && nowMs >= b.finishAt) {
      const wasUpgrade = b.status === 'upgrading';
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
      const gainXp = calcBuildXp(b.type, b.level, wasUpgrade);
      const xpRes = grantCommanderXp(state, gainXp);
      commanderXpGained += xpRes.xpAdded;
      if (xpRes.leveledUp) {
        commanderLevelUps.push(...xpRes.levelUps);
      }
      completedBuilds.push({ id: b.id, type: b.type, level: b.level, wasUpgrade, xpGained: xpRes.xpAdded });
      changed = true;
    }
  }

  // 2. 结算矿机与能源井产出
  if (elapsedSec > 0) {
    for (const b of state.buildings) {
      if (b.status !== 'idle') continue;
      if (b.type !== 'goldmine' && b.type !== 'collector') continue;
      const lvCfg = BUILDINGS[b.type]?.levels[b.level - 1];
      if (!lvCfg || !lvCfg.prodPerHour || !lvCfg.capacity) continue;

      const before = b.stored || 0;
      const add = (lvCfg.prodPerHour / 3600) * elapsedSec;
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

  let offlineSummary = null;
  if (elapsedSec >= 60 && (Math.floor(goldGained) > 0 || Math.floor(elixirGained) > 0)) {
    offlineSummary = {
      seconds: Math.floor(elapsedSec),
      goldGained: Math.floor(goldGained),
      elixirGained: Math.floor(elixirGained),
    };
  }

  if (changed) {
    saveState(state);
  }

  return { changed, offlineSummary, completedBuilds, completedTroops, commanderXpGained, commanderLevelUps };
}

// ==================== 建筑建造、升级、移动与收菜 ====================

export function startBuild(state, type, x, y) {
  const cfg = BUILDINGS[type];
  if (!cfg) return { ok: false, reason: '未知建筑类型' };

  const info = getNextBuildCost(type, state);
  if (!info.canBuild) {
    return { ok: false, reason: info.reason || '当前无法建造该建筑' };
  }
  if (!canPlaceBuilding(state.buildings, x, y, cfg.size)) {
    return { ok: false, reason: '该位置无法放置，请选择空旷甲板区域' };
  }

  state.gold -= info.costGold;
  state.elixir -= info.costElixir;

  const now = Date.now();
  const isInstant = info.buildTimeSec <= 0;
  const building = {
    id: `b_${state.nextBuildingId++}`,
    type,
    x,
    y,
    level: 1,
    status: isInstant ? 'idle' : 'building',
    finishAt: isInstant ? 0 : now + info.buildTimeSec * 1000,
    buildDurationSec: isInstant ? 0 : info.buildTimeSec,
    stored: 0,
  };

  state.buildings.push(building);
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
  if (!canPlaceBuilding(state.buildings, x, y, cfg.size, buildingId)) {
    return { ok: false, reason: '该位置已被占用或超出平台范围' };
  }
  building.x = x;
  building.y = y;
  saveState(state);
  return { ok: true, building };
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

export function trainTroop(state, troopId, count = 1) {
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
      durationSec: troop.trainTimeSec,
      remainingSec: troop.trainTimeSec,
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
    const targetGiants = Math.max(1, Math.min(6, Math.floor(freeSpace / 14)));
    for (let i = 0; i < targetGiants; i++) {
      if (!tryAddOne('giant')) break;
    }
    const targetWB = Math.max(1, Math.min(4, Math.floor(freeSpace / 18)));
    for (let i = 0; i < targetWB; i++) {
      if (!tryAddOne('wallbreaker')) break;
    }
  }

  const cycle = th >= 2
    ? ['barbarian', 'archer', 'barbarian', 'goblin', 'archer']
    : ['barbarian', 'barbarian', 'archer', 'barbarian', 'archer'];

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

  if (result.mode === 'arena') {
    return applyArenaResult(state, result);
  }
  if (result.mode === 'hack' && state.hackRun?.active) {
    return advanceHackRun(state, result);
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

  saveState(state);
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
    case 'arenaWins':
      current = Math.max(state?.arenaStats?.wins || 0, state?.stats?.arenaWins || 0);
      break;
    case 'hackRunsWon':
      current = state?.stats?.hackRunsWon || 0;
      break;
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
