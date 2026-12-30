import {
  GRID_SIZE,
  BUILDINGS,
  TROOPS,
  SPELLS,
  HEROES,
  TRAITS,
  MONSTERS,
  CAMPAIGN_LEVELS,
  SCOUT_DURATION_SEC,
  computeActiveTraits,
} from './config.js';

const ARENA_COLS = 6;
const ARENA_ROWS = 4;
const HACK_AUGMENTS = [];

const DEFENSE_TYPES = new Set(['cannon', 'archertower', 'mortar', 'wizardtower']);
const RESOURCE_TYPES = new Set(['goldmine', 'collector', 'goldstorage', 'elixirstorage', 'townhall']);

const GOLD_LOOT_WEIGHTS = {
  goldstorage: 4.5,
  goldmine: 2.5,
  townhall: 3.0,
};

const ELIXIR_LOOT_WEIGHTS = {
  elixirstorage: 4.5,
  collector: 2.5,
  townhall: 3.0,
};

const TROOP_RADIUS = {
  barbarian: 0.36,
  archer: 0.34,
  wallbreaker: 0.34,
};

const FIXED_DT = 0.025; // 40Hz 固定物理步长，防掉帧穿模
const MAX_FRAME_DT = 0.25;
const SQRT2 = Math.SQRT2;
const EDGE_ORDER = ['top', 'right', 'bottom', 'left'];

const DIRS_8 = [
  { dx: 1, dy: 0, cost: 1, diag: false },
  { dx: -1, dy: 0, cost: 1, diag: false },
  { dx: 0, dy: 1, cost: 1, diag: false },
  { dx: 0, dy: -1, cost: 1, diag: false },
  { dx: 1, dy: 1, cost: SQRT2, diag: true },
  { dx: 1, dy: -1, cost: SQRT2, diag: true },
  { dx: -1, dy: 1, cost: SQRT2, diag: true },
  { dx: -1, dy: -1, cost: SQRT2, diag: true },
];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function getLevelData(levels, level) {
  if (!Array.isArray(levels) || levels.length === 0) return {};
  const targetLv = Math.max(1, Number(level) || 1);
  const found = levels.find((item) => item && item.level === targetLv);
  if (found) return found;
  const idx = clamp(targetLv - 1, 0, levels.length - 1);
  return levels[idx] || levels[0] || {};
}

function getStarData(stars, star) {
  if (!Array.isArray(stars) || stars.length === 0) return {};
  const targetStar = clamp(Math.floor(Number(star) || 1), 1, 3);
  const found = stars.find((item) => item && item.star === targetStar);
  if (found) return found;
  const idx = clamp(targetStar - 1, 0, stars.length - 1);
  return stars[idx] || stars[0] || {};
}

function closestPointOnBuilding(px, py, b) {
  const pad = b.type === 'wall' ? 0.04 : 0.14;
  const minX = b.x + pad;
  const maxX = b.x + b.size - pad;
  const minY = b.y + pad;
  const maxY = b.y + b.size - pad;
  const cx = clamp(px, minX, maxX);
  const cy = clamp(py, minY, maxY);
  const dx = px - cx;
  const dy = py - cy;
  return { x: cx, y: cy, dist: Math.hypot(dx, dy) };
}

function normalizeRecord(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    const n = Math.max(0, Math.floor(Number(v) || 0));
    if (n > 0) out[k] = n;
  }
  return out;
}

function normalizeAngleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function safeComputeTraits(heroEntries) {
  if (!Array.isArray(heroEntries) || heroEntries.length === 0) return [];
  if (typeof computeActiveTraits === 'function') {
    try {
      const res = computeActiveTraits(heroEntries);
      if (Array.isArray(res)) return res;
    } catch {
      // 回退至内置羁绊计算
    }
  }
  const counts = Object.create(null);
  const seenHero = new Set();
  for (const entry of heroEntries) {
    const hid = entry && (entry.heroId || entry.id);
    if (!hid || seenHero.has(hid)) continue;
    seenHero.add(hid);
    const cfg = HEROES && HEROES[hid];
    if (!cfg || !Array.isArray(cfg.traits)) continue;
    for (const tid of cfg.traits) {
      counts[tid] = (counts[tid] || 0) + 1;
    }
  }
  const out = [];
  for (const [tid, count] of Object.entries(counts)) {
    const def = (TRAITS && TRAITS[tid]) || { id: tid, name: tid, tiers: [2], color: '#22d3ee', desc: '' };
    const thresholds = Array.isArray(def.tiers)
      ? def.tiers.map((t) => (typeof t === 'number' ? t : Number(t.count ?? t.min ?? 2)))
      : [2];
    let activeTier = 0;
    let tierIndex = -1;
    for (let i = 0; i < thresholds.length; i++) {
      if (count >= thresholds[i]) {
        activeTier = thresholds[i];
        tierIndex = i;
      }
    }
    out.push({
      id: tid,
      name: def.name || tid,
      count,
      activeTier,
      tierIndex,
      active: activeTier > 0,
      color: def.color || '#22d3ee',
      desc: def.desc || '',
    });
  }
  return out;
}

function getTraitTierLevel(traitList, traitId) {
  if (!Array.isArray(traitList)) return 0;
  const item = traitList.find((t) => t && (t.id === traitId || t.traitId === traitId));
  if (!item) return 0;
  if (typeof item.tier === 'number') return item.tier;
  if (typeof item.tierIndex === 'number' && item.tierIndex >= 0) return item.tierIndex + 1;
  if (typeof item.level === 'number' && item.level > 0) return item.level;
  if (item.activeTier && item.activeTier > 0) {
    const def = TRAITS && TRAITS[traitId];
    if (def && Array.isArray(def.tiers)) {
      const idx = def.tiers.findIndex((x) => (typeof x === 'number' ? x : x.count ?? x.min) === item.activeTier);
      if (idx >= 0) return idx + 1;
    }
    return 1;
  }
  if (item.active) return 1;
  return 0;
}

function resolveHackAugment(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') {
    const list = Array.isArray(HACK_AUGMENTS) ? HACK_AUGMENTS : Object.values(HACK_AUGMENTS || {});
    const found = list.find((h) => h && h.id === entry);
    return found || { id: entry, name: entry, tier: 'silver', desc: '' };
  }
  if (typeof entry === 'object' && entry.id) {
    const list = Array.isArray(HACK_AUGMENTS) ? HACK_AUGMENTS : Object.values(HACK_AUGMENTS || {});
    const found = list.find((h) => h && h.id === entry.id);
    return found ? { ...found, ...entry } : entry;
  }
  return null;
}

/**
 * 为赛博弈战竞技场生成双方街头恶魔签名格（支持战前布阵预览与战中一致）
 */
export function getArenaPaintedHexes(allyTraits = [], enemyTraits = [], activeHacks = []) {
  const hexes = [];
  const allyTier = getTraitTierLevel(allyTraits, 'streetdemon');
  const enemyTier = getTraitTierLevel(enemyTraits, 'streetdemon');
  const resolvedHacks = (activeHacks || []).map(resolveHackAugment).filter(Boolean);
  let extraHexCount = 0;
  let extraAtkBonus = 0;
  let extraHpBonus = 0;
  for (const h of resolvedHacks) {
    const p = h.params || h.effect || {};
    if (h.effectKey === 'extraPaintedHexes' || h.id === 'hack_neon_graffiti') {
      extraHexCount += Math.max(1, Number(p.count) || 3);
      extraAtkBonus = Math.max(extraAtkBonus, Number(p.atkBonus) || 0.25);
      extraHpBonus = Math.max(extraHpBonus, Number(p.hpBonus) || 0.2);
    }
  }

  const allySlots = [
    [1, 2],
    [4, 2],
    [2, 3],
    [3, 3],
    [0, 2],
    [5, 2],
  ];
  // 竞技场每局保底刷新 2 个公共荧光签名格；激活街头恶魔羁绊后扩容并翻倍强化
  const basePublicCount = 2;
  const allyNeed = Math.max(basePublicCount, allyTier >= 2 ? 5 : allyTier >= 1 ? 3 : basePublicCount) + extraHexCount;
  for (let i = 0; i < Math.min(allySlots.length, allyNeed); i++) {
    const [col, row] = allySlots[i];
    const isStreetBoost = allyTier >= 1 || extraHexCount > 0;
    const atkBonus = allyTier >= 2 ? 0.28 : allyTier >= 1 ? 0.18 : extraHexCount > 0 ? Math.max(0.22, extraAtkBonus) : 0.14;
    const hpBonus = allyTier >= 2 ? 0.28 : allyTier >= 1 ? 0.18 : extraHexCount > 0 ? Math.max(0.18, extraHpBonus) : 0.14;
    hexes.push({
      x: col + 0.5,
      y: row + 0.5,
      col,
      row,
      radius: 0.72,
      team: 'ally',
      color: isStreetBoost ? '#ec4899' : '#a3e635',
      bonusTier: Math.max(1, allyTier || 1),
      atkBonus,
      hpBonus,
      buffLabel: `+${Math.round(atkBonus * 100)}%攻防`,
    });
  }

  const enemySlots = [
    [1, 1],
    [4, 1],
    [2, 0],
    [3, 0],
    [0, 1],
    [5, 1],
  ];
  const enemyNeed = Math.max(basePublicCount, enemyTier >= 2 ? 5 : enemyTier >= 1 ? 3 : basePublicCount);
  for (let i = 0; i < Math.min(enemySlots.length, enemyNeed); i++) {
    const [col, row] = enemySlots[i];
    const atkBonus = enemyTier >= 2 ? 0.28 : enemyTier >= 1 ? 0.18 : 0.12;
    const hpBonus = enemyTier >= 2 ? 0.28 : enemyTier >= 1 ? 0.18 : 0.12;
    hexes.push({
      x: col + 0.5,
      y: row + 0.5,
      col,
      row,
      radius: 0.72,
      team: 'enemy',
      color: enemyTier >= 1 ? '#a855f7' : '#fb7185',
      bonusTier: Math.max(1, enemyTier || 1),
      atkBonus,
      hpBonus,
      buffLabel: `+${Math.round(atkBonus * 100)}%攻防`,
    });
  }
  return hexes;
}

/**
 * 实时攻防与赛博弈战统一战斗引擎
 * 支持 4 种模式：
 * - attack: 赛博战役 / 霓虹掠夺（含英雄弈子 + 战术兵种 + 法术）
 * - defense: 家园防线守城演练
 * - hack: 黑客入侵协议 5 波肉鸽远征（activeHacks 实时篡改战场规则）
 * - arena: 6×4 赛博弈战竞技场（我方弈子小队 vs 敌方赛博战队全自动对轰）
 */
export class BattleEngine {
  constructor(options = {}) {
    const validModes = new Set(['attack', 'defense', 'hack', 'arena']);
    this.mode = validModes.has(options.mode) ? options.mode : 'attack';
    this.isBaseAssault = this.mode === 'attack' || this.mode === 'hack';
    this.isRaid = Boolean(options.isRaid);
    this.isIntroRevenge = Boolean(options.isIntroRevenge);

    const defaultScoutSec = this.isBaseAssault ? SCOUT_DURATION_SEC : 0;
    const parsedScout = options.scoutSec !== undefined ? Number(options.scoutSec) : defaultScoutSec;
    this.scoutDurationSec = this.isBaseAssault
      ? Math.max(0, Number.isFinite(parsedScout) ? parsedScout : defaultScoutSec)
      : 0;
    this.scoutRemainingSec = this.scoutDurationSec;
    this.battleStarted = !this.isBaseAssault || this.scoutDurationSec <= 0;

    const defaultTitle =
      this.mode === 'defense'
        ? '家园防线演练'
        : this.mode === 'arena'
          ? '赛博弈战对手'
          : this.mode === 'hack'
            ? '黑客协议目标'
            : '敌方赛博据点';
    this.opponentName = options.opponentName || defaultTitle;
    this.opponentTitle = options.opponentTitle || '';
    this.levelId = options.levelId !== undefined ? options.levelId : null;
    this.waveIndex = options.waveIndex !== undefined ? options.waveIndex : null;
    this.durationSec = Math.max(
      30,
      Number(options.durationSec) || (this.mode === 'arena' ? 90 : 150)
    );
    this.elapsedSec = 0;
    this.speed = 1;

    this._nextUid = 1;
    this._accumulator = 0;
    this._layoutVersion = 1;
    this._sfxCooldowns = Object.create(null);
    this._scheduledActions = [];

    this.arenaGrid = { cols: ARENA_COLS, rows: ARENA_ROWS };

    // 黑客强化协议解析
    this.activeHacks = (Array.isArray(options.activeHacks) ? options.activeHacks : [])
      .map(resolveHackAugment)
      .filter(Boolean);
    this._hackMods = this._compileHackModifiers(this.activeHacks);

    this.totalLootGold = Math.max(
      0,
      Math.round(Number(options.lootGold ?? options.rewardGold) || 0)
    );
    this.totalLootElixir = Math.max(
      0,
      Math.round(Number(options.lootElixir ?? options.rewardElixir) || 0)
    );
    this.baseRewardChips = Math.max(
      0,
      Math.round(Number(options.rewardChips) || (this.mode === 'hack' ? 35 : this.mode === 'arena' ? 40 : 0))
    );
    this._optionsBonusGems =
      options.bonusGems !== undefined
        ? Number(options.bonusGems)
        : options.rewardGems !== undefined
          ? Number(options.rewardGems)
          : null;
    this._opponentTrophies = Number(options.opponentTrophies) || 0;
    this._opponentRating = Number(options.opponentRating ?? options.rating) || 1000;
    this._playerRating = Number(options.playerRating) || 1000;
    this._optTrophyGain =
      options.trophyGain !== undefined ? Math.max(1, Number(options.trophyGain)) : null;
    this._optTrophyLoss =
      options.trophyLoss !== undefined ? Math.max(1, Number(options.trophyLoss)) : null;

    // 兵力与法术库存（attack / hack 模式）
    this.remainingArmy = this.isBaseAssault ? normalizeRecord(options.playerArmy) : {};
    this.usedArmy = {};
    this.remainingSpells = this.isBaseAssault ? normalizeRecord(options.playerSpells) : {};
    this.usedSpells = {};
    this.troopLevels = {};

    for (const troopId of Object.keys(TROOPS)) {
      const lv = Number(options.troopLevels && options.troopLevels[troopId]) || 1;
      this.troopLevels[troopId] = Math.max(1, Math.floor(lv));
      this.usedArmy[troopId] = 0;
    }
    for (const spellId of Object.keys(SPELLS)) {
      this.usedSpells[spellId] = 0;
    }

    // 黑客协议：激光熔解病毒赠送免费脉冲爆破手 / 额外法术
    if (this.isBaseAssault && this._hackMods.bonusWallbreakers > 0) {
      this.remainingArmy.wallbreaker =
        (this.remainingArmy.wallbreaker || 0) + this._hackMods.bonusWallbreakers;
    }
    if (this.isBaseAssault && this._hackMods.bonusSpells > 0) {
      this.remainingSpells.rage = (this.remainingSpells.rage || 0) + this._hackMods.bonusSpells;
    }
    if (this.isBaseAssault && this._hackMods.bonusTroops > 0) {
      this.remainingArmy.goblin = (this.remainingArmy.goblin || 0) + this._hackMods.bonusTroops;
    }

    // 玩家出战赛博英雄弈子列表
    const rawPlayerHeroes = Array.isArray(options.playerHeroes) ? options.playerHeroes : [];
    this.remainingHeroes = this.isBaseAssault
      ? rawPlayerHeroes
          .filter((h) => h && HEROES && HEROES[h.heroId || h.id])
          .map((h, i) => ({
            uid: h.uid || `hero_slot_${i}_${h.heroId || h.id}`,
            heroId: h.heroId || h.id,
            star: clamp(Math.floor(Number(h.star) || 1), 1, 3),
          }))
      : [];
    this.usedHeroes = [];

    this._initialArmyCount = this._sumRecord(this.remainingArmy) + this.remainingHeroes.length;
    this._holoCloneTargetUid = this._pickHoloCloneTargetUid(this.remainingHeroes);
    this._holoCloneSpawned = false;

    // 建筑初始化（arena 模式下为空数组）
    this.buildings = this.mode === 'arena' ? [] : this._initBuildings(options.buildings || []);
    this._buildingById = new Map();
    for (const b of this.buildings) {
      this._buildingById.set(b.id, b);
    }

    const thBuilding = this.buildings.find((b) => b.type === 'townhall');
    this.thLevel = Math.max(1, Number(options.thLevel) || (thBuilding ? thBuilding.level : 1));

    // 4.0 首领等级永久统帅光环（每级全军血攻 +3%）
    this.commanderLevel = Math.max(1, Math.floor(Number(options.commanderLevel) || 1));
    this.commanderAuraMult =
      Number.isFinite(Number(options.commanderAuraMult)) && Number(options.commanderAuraMult) > 0
        ? Number(options.commanderAuraMult)
        : Number((1 + this.commanderLevel * 0.03).toFixed(4));

    // 4.0 攻城守城怪物与首领经验参数解析（支持自动按战役/秘境/掠夺配置补全）
    const campaignCfg =
      this.levelId != null && this.levelId !== ''
        ? CAMPAIGN_LEVELS.find((l) => l.id === Number(this.levelId))
        : null;
    const defaultGuardians = campaignCfg
      ? Number(campaignCfg.guardians) || 0
      : this.mode === 'hack'
        ? Math.min(5, Math.max(2, (Number(this.waveIndex) || 1) + 1))
        : this.mode === 'attack'
          ? Math.min(4, Math.max(2, this.thLevel + 1))
          : 0;
    const defaultHasBoss = campaignCfg
      ? Boolean(campaignCfg.hasBoss)
      : this.mode === 'hack'
        ? Number(this.waveIndex) === 3 || Number(this.waveIndex) === 5
        : this.mode === 'attack'
          ? this.thLevel >= 3
          : false;
    const defaultClearXp = campaignCfg
      ? Number(campaignCfg.rewardXp) || 80
      : this.mode === 'hack'
        ? 65 + (Number(this.waveIndex) || 1) * 35 + this.thLevel * 20
        : this.mode === 'defense'
          ? 45 + this.thLevel * 20
          : this.mode === 'arena'
            ? 45 + this.thLevel * 12
            : 70 + this.thLevel * 55;

    this._initGuardianCount =
      options.guardians !== undefined ? Math.max(0, Math.floor(Number(options.guardians) || 0)) : defaultGuardians;
    this.hasBoss = options.hasBoss !== undefined ? Boolean(options.hasBoss) : defaultHasBoss;
    this._bossName = options.bossName || campaignCfg?.bossName || '';
    this.clearRewardXp =
      options.rewardXp !== undefined ? Math.max(0, Math.floor(Number(options.rewardXp) || 0)) : defaultClearXp;
    this.monstersTotal = 0;
    this.monstersKilled = 0;
    this.bossesKilled = 0;
    this.monsterBountyGold = 0;
    this.xpGained = 0;
    this._baseUnderAttack = false;

    // 战利品分配到资源建筑和大本营
    if (this.mode !== 'arena') {
      this._distributeLoot(this.totalLootGold, this.totalLootElixir);
    }

    // 实体与视觉/音效队列
    this.troops = [];
    this.projectiles = [];
    this.spells = [];
    this.effects = [];
    this.floatingTexts = [];
    this.skillBanners = [];
    this.pendingSfx = [];
    this._deployedHeroIds = new Set();
    this._lastBannerAt = Object.create(null);

    // 赛博羁绊与彩绘签名格
    this.activeTraits = [];
    this.enemyTraits = [];
    this.paintedHexes = [];
    this._traitTimers = {
      allyExotech: 2.2,
      enemyExotech: 2.2,
      allyAnima: 3.0,
      enemyAnima: 3.0,
      allyMech: 1.8,
      enemyMech: 1.8,
      hackOrbital: this._hackMods.orbitalStrikeInterval > 0 ? Math.min(3.0, this._hackMods.orbitalStrikeInterval) : 5.5,
    };
    this._mechDroneAnnounced = false;
    this._cypherIntelCount = 0;

    // 实时战况统计（守城模式初始为 3 星满防线状态）
    this.destructionPct = 0;
    this.stars = this.mode === 'defense' ? 3 : 0;
    this.thDestroyed = false;
    this.lootedGold = 0;
    this.lootedElixir = 0;
    this.finished = false;
    this.result = null;
    this._empTriggered = false;
    this._recentDeploys = [];

    // 初始非城墙总血量
    this._initialNonWallHp = 0;
    this._totalNonWallCount = 0;
    for (const b of this.buildings) {
      if (!b.isWall) {
        this._initialNonWallHp += b.maxHp;
        this._totalNonWallCount += 1;
      }
    }

    // 空间网格与 A* 寻路复用缓冲区（18×18 战场用）
    this._gridPad = 1;
    this._gridW = GRID_SIZE + 2;
    const cellCount = this._gridW * this._gridW;
    this._wallCellMap = new Int32Array(cellCount);
    this._occCellMap = new Uint8Array(cellCount);
    this._gScore = new Float32Array(cellCount);
    this._fScore = new Float32Array(cellCount);
    this._parent = new Int32Array(cellCount);
    this._visitedStamp = new Uint32Array(cellCount);
    this._closedStamp = new Uint32Array(cellCount);
    this._goalStamp = new Uint32Array(cellCount);
    this._heap = new Int32Array(cellCount * 8);
    this._searchStamp = 1;
    this._rebuildSpatialGrid();

    // 模式专属初始化
    this._pendingSpawns = [];
    this.totalWaveTroops = 0;
    this._arenaTotalAllies = 0;
    this._arenaTotalEnemies = 0;
    this._arenaInitialAllyMaxHp = 0;
    this._arenaInitialEnemyMaxHp = 0;
    this._arenaAllyRoster = [];

    if (this.mode === 'defense') {
      // v17 家园守城重做：英雄驻防 + 3 大主动城防应急技能 + 自动兜底大招开关
      this.defenseAutoUlt = options.defenseAutoUlt !== undefined ? Boolean(options.defenseAutoUlt) : true;
      this.overclockTimer = 0;
      this.defenseSkills = {
        overclock: { cd: 0, maxCd: 18, active: 0, dur: 5 },
        emp: { cd: 0, maxCd: 22 },
        repair: { cd: 0, maxCd: 20 },
      };
      this.incomingWarnings = [];
      this._defenseHeroesInitList = Array.isArray(options.playerHeroes) ? options.playerHeroes : [];
      this._initDefenseWaves(options.enemyWave);
      this._initDefenseHeroes(this._defenseHeroesInitList);
    } else if (this.mode === 'arena') {
      this._initArenaBattle(options);
    } else {
      // attack / hack：基于出战英雄小队计算羁绊、布置街头恶魔签名格，并在敌堡周边生成守城怪物
      this.activeTraits = safeComputeTraits(this.remainingHeroes);
      this._initBasePaintedHexes();
      this._initCastleMonsters(this._initGuardianCount, this.hasBoss, this._bossName);
      // 黑客协议：开局 EMP 瘫痪敌方重型防御塔
      if (this._hackMods.openingEmpSec > 0) {
        this._scheduleAction(0.25, () => this._triggerOpeningEmp());
      }
    }

    this._recomputeProgress(false);
  }

  _compileHackModifiers(hacks) {
    const mods = {
      startManaBonus: 0,
      manaPerSec: 0,
      healPerSec: 0,
      manaRegenMult: 1,
      holoClone: false,
      holoCloneHpRatio: 0.58,
      holoCloneDpsRatio: 0.62,
      spawnOnDestroyTroop: 'goblin',
      spawnGoblinOnDestroy: 0,
      extraPaintedHexes: 0,
      paintedAtkBonus: 0,
      paintedHpBonus: 0,
      openingEmpSec: 0,
      openingEmpTargets: 3,
      openingEmpDmgPct: 0,
      goldLootMult: 1,
      elixirLootMult: 1,
      bonusChips: 0,
      heroShieldPct: 0,
      heroOmnivamp: 0,
      chainEveryHits: 0,
      chainBounces: 3,
      chainDmgPct: 0.65,
      globalSpeedBonus: 0,
      globalAtkRateBonus: 0,
      wallDamageMult: 1,
      bonusWallbreakers: 0,
      bonusSpells: 0,
      bonusTroops: 0,
      orbitalStrikeInterval: 0,
      orbitalStrikeDamage: 260,
      orbitalStrikeRadius: 2.2,
    };

    for (const h of hacks) {
      if (!h) continue;
      const key = h.effectKey || '';
      const p = h.params && typeof h.params === 'object' ? h.params : {};

      switch (key) {
        case 'startManaBoost':
          mods.startManaBonus += Number(p.bonusMana) || 35;
          break;
        case 'holoClone':
          mods.holoClone = true;
          mods.holoCloneHpRatio = Number(p.hpRatio) || 0.58;
          mods.holoCloneDpsRatio = Number(p.dpsRatio) || 0.62;
          break;
        case 'spawnOnDestroy':
          mods.spawnOnDestroyTroop = p.troopId || 'goblin';
          mods.spawnGoblinOnDestroy += Math.max(1, Number(p.count) || 2);
          break;
        case 'extraPaintedHexes':
          mods.extraPaintedHexes += Math.max(1, Number(p.count) || 3);
          mods.paintedAtkBonus = Math.max(mods.paintedAtkBonus, Number(p.atkBonus) || 0.25);
          mods.paintedHpBonus = Math.max(mods.paintedHpBonus, Number(p.hpBonus) || 0.2);
          break;
        case 'openingEmp':
          mods.openingEmpSec = Math.max(mods.openingEmpSec, Number(p.durationSec) || 7);
          mods.openingEmpTargets = Math.max(mods.openingEmpTargets, Number(p.maxTargets) || 3);
          break;
        case 'lootMultiplier':
          mods.goldLootMult *= Number(p.goldMult) || 1.75;
          mods.elixirLootMult *= Number(p.elixirMult) || 1.75;
          mods.bonusChips += Number(p.bonusChips) || 35;
          break;
        case 'heroLifestealShield':
          mods.heroOmnivamp += Number(p.lifesteal) || 0.25;
          mods.heroShieldPct += Number(p.openingShieldPct) || 0.25;
          break;
        case 'chainLightning':
          mods.chainEveryHits = mods.chainEveryHits > 0
            ? Math.min(mods.chainEveryHits, Number(p.everyHits) || 3)
            : Number(p.everyHits) || 3;
          mods.chainBounces = Math.max(mods.chainBounces, Number(p.bounces) || 3);
          mods.chainDmgPct = Math.max(mods.chainDmgPct, Number(p.dmgPct) || 0.65);
          break;
        case 'globalHaste':
          mods.globalSpeedBonus += Number(p.speedBonus) || 0.28;
          mods.globalAtkRateBonus += Number(p.atkRateBonus) || 0.28;
          break;
        case 'wallDamageMult':
          mods.wallDamageMult *= Number(p.mult) || 2.8;
          mods.bonusWallbreakers += Math.max(0, Number(p.bonusWallbreakers) || 2);
          break;
        case 'periodicOrbital':
          mods.orbitalStrikeInterval = Number(p.intervalSec) || 5.5;
          mods.orbitalStrikeDamage = Math.max(mods.orbitalStrikeDamage, Number(p.damage) || 260);
          mods.orbitalStrikeRadius = Math.max(mods.orbitalStrikeRadius, Number(p.radius) || 2.2);
          break;
        case 'manaRegenPerSec':
          mods.manaPerSec += Number(p.manaPerSec) || 8;
          mods.healPerSec += Number(p.healPerSec) || 22;
          break;
        default: {
          // 兼容自定义或旧结构黑客协议
          const id = String(h.id || '').toLowerCase();
          if (/mana_surge/.test(id)) mods.startManaBonus += 35;
          else if (/holo_clone/.test(id)) mods.holoClone = true;
          else if (/data_swarm/.test(id)) mods.spawnGoblinOnDestroy += 2;
          else if (/graffiti/.test(id)) mods.extraPaintedHexes += 3;
          else if (/emp/.test(id)) mods.openingEmpSec = Math.max(mods.openingEmpSec, 7);
          else if (/bounty/.test(id)) {
            mods.goldLootMult *= 1.75;
            mods.elixirLootMult *= 1.75;
            mods.bonusChips += 35;
          } else if (/vamp/.test(id)) {
            mods.heroOmnivamp += 0.25;
            mods.heroShieldPct += 0.25;
          } else if (/chain_arc/.test(id)) {
            mods.chainEveryHits = 3;
          } else if (/overclock/.test(id)) {
            mods.globalSpeedBonus += 0.28;
            mods.globalAtkRateBonus += 0.28;
          } else if (/wall_melter/.test(id)) {
            mods.wallDamageMult *= 2.8;
            mods.bonusWallbreakers += 2;
          } else if (/orbital/.test(id)) {
            mods.orbitalStrikeInterval = 5.5;
          } else if (/regen/.test(id)) {
            mods.manaPerSec += 8;
            mods.healPerSec += 22;
          }
          break;
        }
      }
    }

    return mods;
  }

  _pickHoloCloneTargetUid(heroList) {
    if (!this._hackMods.holoClone || !Array.isArray(heroList) || heroList.length === 0) return null;
    let bestUid = null;
    let bestScore = -1;
    for (const h of heroList) {
      if (!h) continue;
      const cfg = HEROES && HEROES[h.heroId || h.id];
      const star = Number(h.star) || 1;
      const cost = cfg ? Number(cfg.cost) || 1 : 1;
      // 优先 2★ 及以上最强弈子，若全 1★ 则选最高费核心弈子
      const score = (star >= 2 ? 100 : 0) + star * 25 + cost * 5;
      if (score > bestScore) {
        bestScore = score;
        bestUid = h.uid;
      }
    }
    return bestUid;
  }

  _scheduleAction(delaySec, fn) {
    this._scheduledActions.push({ at: this.elapsedSec + Math.max(0, delaySec), fn });
  }

  _uid(prefix) {
    return `${prefix}_${this._nextUid++}`;
  }

  _sumRecord(rec) {
    let total = 0;
    for (const v of Object.values(rec)) total += Number(v) || 0;
    return total;
  }

  _initBuildings(rawBuildings) {
    const center = GRID_SIZE / 2;
    return rawBuildings.map((raw, idx) => {
      const def = BUILDINGS[raw.type] || {};
      const size =
        Number(def.size) || (raw.type === 'townhall' ? 3 : raw.type === 'wall' ? 1 : 2);
      const level = Math.max(1, Math.floor(Number(raw.level) || 1));
      const lv = getLevelData(def.levels, level);
      const x = Number(raw.x) || 0;
      const y = Number(raw.y) || 0;
      const cx = x + size / 2;
      const cy = y + size / 2;
      const maxHp = Math.max(1, Math.round(Number(lv.hp) || 300));
      const isDefense = DEFENSE_TYPES.has(raw.type);
      const isWall = raw.type === 'wall';
      const isResource = RESOURCE_TYPES.has(raw.type) || def.category === 'resource';
      const defaultAngle = Math.atan2(cy - center, cx - center);

      return {
        id: raw.id || `b_${idx}_${raw.type}`,
        type: raw.type,
        x,
        y,
        size,
        cx,
        cy,
        level,
        hp: maxHp,
        maxHp,
        destroyed: false,
        cooldown: isDefense ? 0.15 : 0,
        angle: Number.isFinite(defaultAngle) ? defaultAngle : Math.PI * 0.25,
        recoil: 0,
        lootGold: 0,
        lootElixir: 0,
        hitFlash: 0,
        stunTimer: 0,
        // 内部战斗属性
        isDefense,
        isWall,
        isResource,
        damage: Number(lv.damage ?? lv.dps ?? 0),
        range: Number(lv.range ?? def.range ?? 0),
        minRange: Number(lv.minRange ?? def.minRange ?? 0),
        fireRate: Number(lv.fireRate ?? def.fireRate ?? 1),
        splash: Number(lv.splash ?? def.splash ?? 0),
        _initialLootGold: 0,
        _initialLootElixir: 0,
        _lootedGoldSoFar: 0,
        _lootedElixirSoFar: 0,
        _pendingGoldText: 0,
        _pendingElixirText: 0,
        _lootTextTimer: 0,
        _targetTroopId: null,
      };
    });
  }

  _distributeLoot(totalGold, totalElixir) {
    const assign = (amount, weightMap, propInitial, propCurrent) => {
      if (amount <= 0) return;
      let candidates = this.buildings.filter((b) => weightMap[b.type] > 0);
      if (candidates.length === 0) {
        candidates = this.buildings.filter((b) => !b.isWall);
      }
      if (candidates.length === 0) return;

      let totalWeight = 0;
      const weights = candidates.map((b) => {
        const w = (weightMap[b.type] || 1) * (0.7 + b.level * 0.3);
        totalWeight += w;
        return w;
      });

      let allocated = 0;
      for (let i = 0; i < candidates.length; i++) {
        const share = Math.floor((amount * weights[i]) / totalWeight);
        candidates[i][propInitial] = share;
        candidates[i][propCurrent] = share;
        allocated += share;
      }

      const remainder = amount - allocated;
      if (remainder > 0) {
        const anchor = candidates.find((b) => b.type === 'townhall') || candidates[0];
        anchor[propInitial] += remainder;
        anchor[propCurrent] += remainder;
      }
    };

    assign(totalGold, GOLD_LOOT_WEIGHTS, '_initialLootGold', 'lootGold');
    assign(totalElixir, ELIXIR_LOOT_WEIGHTS, '_initialLootElixir', 'lootElixir');
  }

  _initBasePaintedHexes() {
    const sdTier = getTraitTierLevel(this.activeTraits, 'streetdemon');
    const totalHexes = (sdTier >= 2 ? 6 : sdTier >= 1 ? 3 : 0) + this._hackMods.extraPaintedHexes;
    if (totalHexes <= 0) return;

    const atkBonus = Math.max(
      sdTier >= 2 ? 0.32 : sdTier >= 1 ? 0.16 : 0,
      this._hackMods.paintedAtkBonus || 0
    );
    const hpBonus = Math.max(
      sdTier >= 2 ? 0.32 : sdTier >= 1 ? 0.16 : 0,
      this._hackMods.paintedHpBonus || 0
    );

    const spots = [
      [4.5, 13.5],
      [13.5, 13.5],
      [9.0, 14.5],
      [4.5, 4.5],
      [13.5, 4.5],
      [9.0, 3.5],
      [3.5, 9.0],
      [14.5, 9.0],
    ];
    const count = Math.min(spots.length, totalHexes);
    for (let i = 0; i < count; i++) {
      const [x, y] = spots[i];
      this.paintedHexes.push({
        x,
        y,
        col: Math.floor(x),
        row: Math.floor(y),
        radius: 2.2,
        team: 'ally',
        color: i % 2 === 0 ? '#ec4899' : '#a3e635',
        bonusTier: Math.max(1, sdTier || 1),
        atkBonus: atkBonus || 0.25,
        hpBonus: hpBonus || 0.2,
      });
    }
  }

  // ==================== 4.0 敌方城堡守城怪物与首领 BOSS 生成 ====================

  _isPointInsideSolidBuilding(px, py, pad = 0.28) {
    for (const b of this.buildings) {
      if (b.destroyed || b.isWall) continue;
      if (px >= b.x - pad && px <= b.x + b.size + pad && py >= b.y - pad && py <= b.y + b.size + pad) {
        return true;
      }
    }
    return false;
  }

  _findMonsterSpawnPoint(anchorX, anchorY, baseAngle, baseRadius) {
    const radii = [baseRadius, baseRadius + 0.9, baseRadius + 1.8, baseRadius + 2.6, baseRadius - 0.5];
    const angleOffsets = [0, 0.35, -0.35, 0.75, -0.75, 1.25, -1.25, Math.PI];
    for (const r of radii) {
      if (r < 1.4) continue;
      for (const ao of angleOffsets) {
        const ang = baseAngle + ao;
        const px = clamp(anchorX + Math.cos(ang) * r, 0.8, GRID_SIZE - 0.8);
        const py = clamp(anchorY + Math.sin(ang) * r, 0.8, GRID_SIZE - 0.8);
        if (!this._isPointInsideWall(px, py) && !this._isPointInsideSolidBuilding(px, py, 0.32)) {
          return { x: px, y: py };
        }
      }
    }
    return {
      x: clamp(anchorX + Math.cos(baseAngle) * baseRadius, 0.8, GRID_SIZE - 0.8),
      y: clamp(anchorY + Math.sin(baseAngle) * baseRadius, 0.8, GRID_SIZE - 0.8),
    };
  }

  _initCastleMonsters(guardianCount = 0, hasBoss = false, bossName = '') {
    if (!this.isBaseAssault) return;
    if (guardianCount <= 0 && !hasBoss) return;

    const th = this.buildings.find((b) => b.type === 'townhall');
    const anchorX = th ? th.cx : GRID_SIZE * 0.5;
    const anchorY = th ? th.cy : GRID_SIZE * 0.5;

    if (hasBoss) {
      const bossSpot = this._findMonsterSpawnPoint(anchorX, anchorY, Math.PI * 0.5, 2.25);
      this._spawnMonsterEntity('boss_mech', bossSpot.x, bossSpot.y, Math.PI * 0.5, bossName);
    }

    for (let i = 0; i < guardianCount; i++) {
      const angle = (i / Math.max(1, guardianCount)) * Math.PI * 2 + Math.PI * 0.2;
      const dist = 2.55 + (i % 2) * 0.55;
      const pt = this._findMonsterSpawnPoint(anchorX, anchorY, angle, dist);
      this._spawnMonsterEntity(this.isIntroRevenge ? 'scout' : 'guardian', pt.x, pt.y, angle, '');
    }

    this.monstersTotal = this.troops.filter((u) => u.isMonster && u.team === 'enemy').length;
  }

  _spawnMonsterEntity(monsterId, gx, gy, patrolAngle = 0, customName = '') {
    const cfg = (MONSTERS && MONSTERS[monsterId]) || MONSTERS.guardian;
    const th = clamp(Math.floor(Number(this.thLevel) || 1), 1, 5);
    const isFirstStageRookie = Number(this.levelId) === 1 && !cfg.isBoss;
    const hpScale = isFirstStageRookie ? 0.85 : [0, 1.0, 1.45, 2.05, 2.85, 3.8][th];
    const dpsScale = isFirstStageRookie ? 0.78 : [0, 1.0, 1.32, 1.72, 2.25, 2.9][th];
    const rewardScale = [0, 1.0, 1.4, 2.0, 2.8, 3.8][th];

    // v17.1 显著拉高第 3/6/9/12 关首领 BOSS 坦度（3关~1800 / 6关~2800 / 9关~4000 / 12关终极机甲王~5400 HP），彻底告别 3 秒秒融！
    const bossHpTable = [0, 1100, 1800, 2800, 4000, 5400];
    const maxHp = cfg.isBoss
      ? Math.max(900, bossHpTable[th] || Math.round((Number(cfg.hp) || 460) * hpScale * 2.8))
      : Math.max(40, Math.round((Number(cfg.hp) || 130) * hpScale));
    const dps = Math.max(6, Number(cfg.dps || 14) * dpsScale);
    const attackRate = Math.max(0.35, Number(cfg.attackRate) || 0.85);
    const bountyGold = Math.max(10, Math.round((Number(cfg.bountyGold) || 45) * rewardScale));
    const rewardXp = Math.max(5, Math.round((Number(cfg.rewardXp) || 18) * rewardScale));

    const monster = {
      id: this._uid('mn'),
      troopId: cfg.id,
      monsterId: cfg.id,
      isMonster: true,
      isBoss: Boolean(cfg.isBoss),
      isHero: false,
      isClone: false,
      heroId: null,
      star: cfg.isBoss ? 3 : 1,
      name: customName || cfg.name,
      shortName: cfg.shortName || cfg.name,
      title: cfg.title || '',
      color: cfg.color || '#ef4444',
      accent: cfg.accent || '#fbbf24',
      team: 'enemy',
      x: clamp(gx, 0.4, GRID_SIZE - 0.4),
      y: clamp(gy, 0.4, GRID_SIZE - 0.4),
      col: Math.floor(gx),
      row: Math.floor(gy),
      homeX: clamp(gx, 0.4, GRID_SIZE - 0.4),
      homeY: clamp(gy, 0.4, GRID_SIZE - 0.4),
      patrolAngle,
      alerted: false,
      aggroRange: Number(cfg.aggroRange) || (cfg.isBoss ? 7.2 : 5.8),
      hp: maxHp,
      maxHp,
      shield: 0,
      maxShield: 0,
      mana: 0,
      maxMana: 0,
      level: th,
      radius: Number(cfg.radius) || (cfg.isBoss ? 0.44 : 0.30),
      state: 'idle',
      targetId: null,
      facing: Math.PI * 0.5,
      attackAnim: 0,
      attackTimer: 0.2,
      rageTimer: 0,
      healFlash: 0,
      walkPhase: (this._nextUid * 0.7) % (Math.PI * 2),
      spawnAge: 0.32,
      spawnDur: 0.32,
      isCyberBossFinal: false,
      stunTimer: 0,
      skillCastFlash: 0,
      overchargeTimer: 0,
      inPaintedHex: false,
      rapidfireStacks: 0,
      damageReduction: 0,
      omnivamp: 0,
      bountyGold,
      rewardXp,
      _bountyAwarded: false,
      _speed: Math.max(0.6, Number(cfg.speed) || 1.6),
      _range: Math.max(0.6, Number(cfg.range) || 0.85),
      _attackRate: attackRate,
      _attackInterval: 1 / attackRate,
      _dps: dps,
      _damagePerHit: dps / attackRate,
      _splash: Number(cfg.splash) || 0,
      _baseAsMult: 1,
      _preferredTarget: 'ally',
      _wallMultiplier: 1,
      _resourceMultiplier: 1,
      _paintedHpApplied: false,
      _attackCount: 0,
      _primaryTargetId: null,
      _wallTargetId: null,
      _path: null,
      _pathIdx: 0,
      _pathVersion: -1,
      _repathTimer: 0,
      _vx: 0,
      _vy: 0,
    };

    this.troops.push(monster);
    return monster;
  }

  _triggerOpeningEmp() {
    if (this._empTriggered || this.finished) return;
    this._empTriggered = true;
    const dur = this._hackMods.openingEmpSec;
    if (dur <= 0) return;

    const defenses = this.buildings
      .filter((b) => !b.destroyed && b.isDefense)
      .sort((a, b) => {
        const prio = (t) => (t === 'mortar' ? 4 : t === 'wizardtower' ? 3 : t === 'cannon' ? 2 : 1);
        return prio(b.type) - prio(a.type);
      });

    const maxTargets = Math.max(1, this._hackMods.openingEmpTargets || 3);
    const targets = defenses.slice(0, Math.min(maxTargets, defenses.length));
    for (const b of targets) {
      b.stunTimer = Math.max(b.stunTimer, dur);
      if (this._hackMods.openingEmpDmgPct > 0) {
        this._damageBuilding(b, b.maxHp * this._hackMods.openingEmpDmgPct);
      }
      this._addEffect('empBlast', b.cx, b.cy, '#22d3ee', 0.75, 1.8);
      this._addFloatingText(b.cx, b.cy - 0.5, `EMP瘫痪 ${dur.toFixed(0)}秒`, '#22d3ee', 1.25);
    }
    if (targets.length > 0) {
      this._pushSfx('hackGlitch', 0);
      this._pushSfx('lightning', 0.05);
    }
  }

  _initDefenseWaves(enemyWave) {
    const rawList = Array.isArray(enemyWave)
      ? enemyWave
      : enemyWave && Array.isArray(enemyWave.enemyWave)
        ? enemyWave.enemyWave
        : enemyWave && Array.isArray(enemyWave.waves)
          ? enemyWave.waves
          : [];

    const events = [];
    rawList.forEach((wave, wIdx) => {
      if (!wave || !wave.troopId || !TROOPS[wave.troopId]) return;
      const count = Math.max(0, Math.floor(Number(wave.count) || 0));
      if (count <= 0) return;
      const baseDelay = Math.max(0.4, Number(wave.delaySec) || 0.8);
      const level = Math.max(1, Math.floor(Number(wave.level) || 1));
      const edge =
        wave.edge && EDGE_ORDER.includes(wave.edge)
          ? wave.edge
          : EDGE_ORDER[wIdx % EDGE_ORDER.length];

      const stagger = wave.troopId === 'giant' ? 0.38 : 0.24;
      const anchor = 3.2 + ((wIdx * 4.7 + 2.3) % (GRID_SIZE - 6.4));

      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * 0.72;
        const along = clamp(anchor + offset, 1.4, GRID_SIZE - 1.4);
        let gx = along;
        let gy = -0.52;
        if (edge === 'top') {
          gx = along;
          gy = -0.52;
        } else if (edge === 'bottom') {
          gx = along;
          gy = GRID_SIZE + 0.52;
        } else if (edge === 'left') {
          gx = -0.52;
          gy = along;
        } else {
          gx = GRID_SIZE + 0.52;
          gy = along;
        }
        events.push({
          spawnAt: baseDelay + i * stagger,
          troopId: wave.troopId,
          level,
          edge,
          gx,
          gy,
        });
      }
    });

    events.sort((a, b) => a.spawnAt - b.spawnAt);
    this._pendingSpawns = events;
    this.totalWaveTroops = events.length;
    this._refreshIncomingWarnings();
  }

  _initDefenseHeroes(heroList = []) {
    const valid = heroList
      .filter((h) => h && HEROES && HEROES[h.heroId || h.id])
      .slice(0, 6);
    if (valid.length === 0) return;

    this.activeTraits = safeComputeTraits(valid);
    const th = this.buildings.find((b) => b.type === 'townhall') || { cx: GRID_SIZE * 0.5, cy: GRID_SIZE * 0.5 };
    const count = valid.length;
    valid.forEach((slot, idx) => {
      const hid = slot.heroId || slot.id;
      const ang = (idx / count) * Math.PI * 2 + Math.PI * 0.25;
      const r = 2.6 + (idx % 2) * 0.7;
      const gx = clamp(th.cx + Math.cos(ang) * r, 1.5, GRID_SIZE - 1.5);
      const gy = clamp(th.cy + Math.sin(ang) * r, 1.5, GRID_SIZE - 1.5);
      const h = this._spawnHeroEntity({
        uid: slot.uid || `def_h_${idx}`,
        heroId: hid,
        star: clamp(Math.floor(Number(slot.star) || 1), 1, 3),
        gx,
        gy,
        team: 'ally',
        traitsList: this.activeTraits,
      });
      h.isDefenderHero = true;
      h.homeX = gx;
      h.homeY = gy;
      h._fullManaTimer = 0;
      h.patrolAngle = ang;
    });
  }

  _refreshIncomingWarnings() {
    if (this.mode !== 'defense') {
      this.incomingWarnings = [];
      return;
    }
    // v17.1 同时采集 2.6s 内即将刷出的强预警（imminent:true）+ 9.5s 内下一波待进攻方向虚线预览（imminent:false）
    const imminentHorizon = this.elapsedSec + 2.6;
    const nextHorizon = this.elapsedSec + 9.5;
    const byEdge = new Map();
    for (const ev of this._pendingSpawns) {
      if (ev.spawnAt > nextHorizon) break;
      const edge = ev.edge || 'top';
      const inSec = Math.max(0, ev.spawnAt - this.elapsedSec);
      const isImm = ev.spawnAt <= imminentHorizon;
      const prev = byEdge.get(edge);
      if (!prev) {
        byEdge.set(edge, {
          edge,
          gx: ev.gx,
          gy: ev.gy,
          count: 1,
          inSec,
          imminent: isImm,
        });
      } else {
        prev.count += 1;
        prev.inSec = Math.min(prev.inSec, inSec);
        if (isImm) prev.imminent = true;
      }
    }
    this.incomingWarnings = Array.from(byEdge.values());
  }

  // v17 守城主动应急技能（零消耗、每波带 CD）
  castDefenseSkill(skillId, gx = null, gy = null) {
    if (this.mode !== 'defense' || this.finished || !this.defenseSkills?.[skillId]) {
      return { ok: false, reason: '当前无法使用城防技能' };
    }
    const sk = this.defenseSkills[skillId];
    if (sk.cd > 0.05) {
      return { ok: false, reason: `冷却中（${Math.ceil(sk.cd)}秒）` };
    }

    if (skillId === 'overclock') {
      sk.cd = sk.maxCd;
      sk.active = sk.dur;
      this.overclockTimer = sk.dur;
      for (const b of this.buildings) {
        if (!b.destroyed && b.isDefense) {
          this._addEffect('emp', b.cx, b.cy, '#38bdf8', 0.45, 1.3);
        }
      }
      this._addFloatingText(GRID_SIZE * 0.5, GRID_SIZE * 0.5 - 1.8, '⚡ 全塔超频！攻速 +55%', '#38bdf8', 1.45);
      this._pushSfx('overclock', 0);
      return { ok: true, skillId };
    }

    if (skillId === 'emp') {
      let tx = gx;
      let ty = gy;
      const enemies = this.troops.filter((u) => u.team === 'enemy' && u.state !== 'dead' && u.hp > 0);
      if (tx === null || ty === null || !Number.isFinite(tx) || !Number.isFinite(ty)) {
        if (enemies.length > 0) {
          // 自动锁定敌军最密集位置
          let best = enemies[0];
          let bestCnt = -1;
          for (const e of enemies) {
            let c = 0;
            for (const o of enemies) {
              if ((o.x - e.x) ** 2 + (o.y - e.y) ** 2 <= 16) c++;
            }
            if (c > bestCnt) { bestCnt = c; best = e; }
          }
          tx = best.x;
          ty = best.y;
        } else {
          tx = GRID_SIZE * 0.5;
          ty = GRID_SIZE * 0.5;
        }
      }
      sk.cd = sk.maxCd;
      const radius = 4.4;
      const rSq = radius * radius;
      let hitCount = 0;
      for (const e of enemies) {
        if ((e.x - tx) ** 2 + (e.y - ty) ** 2 <= rSq) {
          e.stunTimer = Math.max(e.stunTimer || 0, 2.2);
          e.slowTimer = Math.max(e.slowTimer || 0, 3.8);
          this._damageTroop(e, 32 + this.thLevel * 12, null);
          hitCount++;
        }
      }
      this._addEffect('emp', tx, ty, '#22d3ee', 0.85, radius);
      this._addFloatingText(tx, ty - 0.8, hitCount > 0 ? `EMP 电磁震慑 ×${hitCount}` : 'EMP 电磁脉冲！', '#22d3ee', 1.35);
      this._pushSfx('empBlast', 0);
      return { ok: true, skillId, x: tx, y: ty, hitCount };
    }

    if (skillId === 'repair') {
      sk.cd = sk.maxCd;
      let repaired = 0;
      for (const b of this.buildings) {
        if (b.destroyed) continue;
        const healAmt = Math.round(b.maxHp * 0.18);
        if (b.hp < b.maxHp) {
          b.hp = Math.min(b.maxHp, b.hp + healAmt);
          repaired++;
        }
        b.shield = Math.max(b.shield || 0, Math.round(b.maxHp * 0.16));
        b.shieldTimer = Math.max(b.shieldTimer || 0, 4.0);
        this._addEffect('heal', b.cx, b.cy, '#4ade80', 0.55, b.size * 0.72);
      }
      this._addFloatingText(
        GRID_SIZE * 0.5,
        GRID_SIZE * 0.5 - 1.5,
        repaired > 0 ? `🛡 纳米急修 (${repaired}座) + 能量护盾！` : '🛡 全城能量护盾已激活！',
        '#4ade80',
        1.4
      );
      this._pushSfx('nanoRepair', 0);
      return { ok: true, skillId, repaired };
    }

    return { ok: false, reason: '未知城防技能' };
  }

  triggerDefenseHeroUlt(uid) {
    if (this.mode !== 'defense' || this.finished) return { ok: false, reason: '非守城模式' };
    const h = this.troops.find((u) => u.isDefenderHero && u.uid === uid && u.state !== 'dead' && u.hp > 0);
    if (!h) return { ok: false, reason: '英雄未上阵或已退场' };
    if ((h.mana || 0) < (h.maxMana || 1)) return { ok: false, reason: '怒气尚未蓄满' };
    const enemies = this.troops.filter((u) => u.team === 'enemy' && u.state !== 'dead' && u.hp > 0);
    let target = null;
    let bestD = Infinity;
    for (const e of enemies) {
      const d = Math.hypot(e.x - h.x, e.y - h.y);
      if (d < bestD) { bestD = d; target = e; }
    }
    if (!target) return { ok: false, reason: '暂无来袭敌军' };
    h._fullManaTimer = 0;
    const { dmgMult } = this._getUnitCombatMultipliers(h);
    this._castHeroUltimate(h, target, null, dmgMult);
    return { ok: true, uid, heroId: h.heroId };
  }

  toggleDefenseAutoUlt() {
    this.defenseAutoUlt = !this.defenseAutoUlt;
    return this.defenseAutoUlt;
  }

  _initArenaBattle(options) {
    let allyList = Array.isArray(options.allyFormation) ? options.allyFormation : [];
    if (allyList.length === 0 && Array.isArray(options.playerHeroes)) {
      // 自动为未传站位的我方英雄分配合理的 6×4 前后排落位
      const frontCols = [2, 3, 1, 4, 0, 5];
      const backCols = [1, 4, 2, 3, 0, 5];
      let fi = 0;
      let bi = 0;
      allyList = options.playerHeroes
        .filter((h) => h && HEROES && HEROES[h.heroId || h.id])
        .map((h, idx) => {
          const hid = h.heroId || h.id;
          const cfg = HEROES[hid];
          const isFront = (cfg.range || 1) < 1.8;
          const col = isFront ? frontCols[fi++ % frontCols.length] : backCols[bi++ % backCols.length];
          const row = isFront ? 2 : 3;
          return {
            uid: h.uid || `ally_${idx}`,
            heroId: hid,
            star: clamp(Math.floor(Number(h.star) || 1), 1, 3),
            col,
            row,
          };
        });
    }

    const enemyList = Array.isArray(options.enemyFormation) ? options.enemyFormation : [];

    const normAllyList = allyList.map((slot, idx) => ({
      ...slot,
      uid: slot.uid || `ally_h_${idx}`,
    }));
    const normEnemyList = enemyList.map((slot, idx) => ({
      ...slot,
      uid: slot.uid || `enemy_h_${idx}`,
    }));

    this.activeTraits = safeComputeTraits(normAllyList);
    this.enemyTraits = safeComputeTraits(normEnemyList);

    this.paintedHexes = Array.isArray(options.paintedHexes) && options.paintedHexes.length > 0
      ? options.paintedHexes.map((h) => ({ ...h }))
      : getArenaPaintedHexes(this.activeTraits, this.enemyTraits, this.activeHacks);

    const allyBossUid = this._pickCyberBossChampionUid(normAllyList, this.activeTraits);
    const enemyBossUid = this._pickCyberBossChampionUid(normEnemyList, this.enemyTraits);

    normAllyList.forEach((slot, idx) => {
      const hid = slot.heroId || slot.id;
      if (!HEROES || !HEROES[hid]) return;
      const rawCol = Number(slot.col);
      const rawRow = Number(slot.row);
      const col = clamp(Math.floor(Number.isFinite(rawCol) ? rawCol : idx % ARENA_COLS), 0, ARENA_COLS - 1);
      const row = clamp(Math.floor(Number.isFinite(rawRow) ? rawRow : 2), 2, ARENA_ROWS - 1);
      const uid = slot.uid;
      const isBoss = allyBossUid !== null && uid === allyBossUid;
      this._spawnHeroEntity({
        uid,
        heroId: hid,
        star: clamp(Math.floor(Number(slot.star) || 1), 1, 3),
        gx: col + 0.5,
        gy: row + 0.5,
        team: 'ally',
        traitsList: this.activeTraits,
        isCyberBossFinal: isBoss,
        isClone: false,
      });
    });

    normEnemyList.forEach((slot, idx) => {
      const hid = slot.heroId || slot.id;
      if (!HEROES || !HEROES[hid]) return;
      const rawCol = Number(slot.col);
      const rawRow = Number(slot.row);
      const col = clamp(Math.floor(Number.isFinite(rawCol) ? rawCol : idx % ARENA_COLS), 0, ARENA_COLS - 1);
      const row = clamp(Math.floor(Number.isFinite(rawRow) ? rawRow : 1), 0, 1);
      const uid = slot.uid;
      const isBoss = enemyBossUid !== null && uid === enemyBossUid;
      this._spawnHeroEntity({
        uid,
        heroId: hid,
        star: clamp(Math.floor(Number(slot.star) || 1), 1, 3),
        gx: col + 0.5,
        gy: row + 0.5,
        team: 'enemy',
        traitsList: this.enemyTraits,
        isCyberBossFinal: isBoss,
        isClone: false,
      });
    });

    const allySpawned = this.troops.filter((u) => u.team === 'ally');
    const enemySpawned = this.troops.filter((u) => u.team === 'enemy');
    this._arenaTotalAllies = allySpawned.length;
    this._arenaTotalEnemies = enemySpawned.length;
    this._arenaInitialAllyMaxHp = Math.max(1, allySpawned.reduce((s, u) => s + Math.max(1, u.maxHp || 1), 0));
    this._arenaInitialEnemyMaxHp = Math.max(1, enemySpawned.reduce((s, u) => s + Math.max(1, u.maxHp || 1), 0));
    this._arenaAllyRoster = allySpawned.map((u) => ({
      uid: u.uid,
      heroId: u.heroId,
      name: u.name,
      star: u.star,
      maxHp: u.maxHp,
      maxMana: u.maxMana || 100,
    }));
  }

  _pickCyberBossChampionUid(heroList, traitsList) {
    if (getTraitTierLevel(traitsList, 'cyberboss') <= 0) return null;
    let best = null;
    let bestScore = -1;
    heroList.forEach((slot, idx) => {
      const hid = slot.heroId || slot.id;
      const cfg = HEROES && HEROES[hid];
      if (!cfg || !Array.isArray(cfg.traits) || !cfg.traits.includes('cyberboss')) return;
      const star = Number(slot.star) || 1;
      const cost = Number(cfg.cost) || 1;
      const score = cost * 10 + star * 4 + (hid === 'kobuko' ? 5 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = slot.uid || `hero_${idx}`;
      }
    });
    return best;
  }

  _pickSyndicateKingpinUid(heroList, traitsList) {
    if (getTraitTierLevel(traitsList, 'syndicate') <= 0) return null;
    let best = null;
    let bestScore = -1;
    heroList.forEach((slot, idx) => {
      const hid = slot.heroId || slot.id;
      const cfg = HEROES && HEROES[hid];
      if (!cfg || !Array.isArray(cfg.traits) || !cfg.traits.includes('syndicate')) return;
      const star = Number(slot.star) || 1;
      const cost = Number(cfg.cost) || 1;
      const score = cost * 10 + star * 4;
      if (score > bestScore) {
        bestScore = score;
        best = slot.uid || `hero_${idx}`;
      }
    });
    return best;
  }

  _rebuildSpatialGrid() {
    this._wallCellMap.fill(-1);
    this._occCellMap.fill(0);
    if (this.mode === 'arena') return;

    const W = this._gridW;
    const pad = this._gridPad;
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.destroyed) continue;
      for (let dy = 0; dy < b.size; dy++) {
        for (let dx = 0; dx < b.size; dx++) {
          const ix = Math.floor(b.x) + dx + pad;
          const iy = Math.floor(b.y) + dy + pad;
          if (ix < 0 || ix >= W || iy < 0 || iy >= W) continue;
          const cell = iy * W + ix;
          if (b.isWall) {
            this._wallCellMap[cell] = i;
          } else {
            this._occCellMap[cell] = 1;
          }
        }
      }
    }
    this._layoutVersion += 1;
  }

  _pushSfx(name, minGapSec = 0) {
    if (!name) return;
    if (minGapSec > 0) {
      const last = this._sfxCooldowns[name];
      if (last !== undefined && this.elapsedSec - last < minGapSec) return;
      this._sfxCooldowns[name] = this.elapsedSec;
    }
    this.pendingSfx.push(name);
  }

  consumeSfx() {
    if (this.pendingSfx.length === 0) return [];
    const copy = this.pendingSfx.slice();
    this.pendingSfx.length = 0;
    return copy;
  }

  _addEffect(kind, x, y, color, maxAge, radius, extra = null) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (this.effects.length >= 180) {
      this.effects.shift();
    }
    const eff = {
      id: this._uid('fx'),
      kind,
      x,
      y,
      color,
      age: 0,
      maxAge: Number.isFinite(maxAge) && maxAge > 0 ? maxAge : 0.5,
    };
    if (Number.isFinite(radius) && radius > 0) eff.radius = radius;
    if (extra && typeof extra === 'object') {
      Object.assign(eff, extra);
    }
    this.effects.push(eff);
  }

  _addFloatingText(x, y, text, color, maxAge = 0.90) {
    const str = String(text || '').trim();
    if (!str) return;
    // 重大战报（首星/二星/三星/摧毁大本营/首领击破/英雄大招/护盾/轨道技能）与普通资源伤害小字彻底分轨
    const isMajor = /【|★|摧毁|大本营|首领|首星|二星|三星|护盾|轨道|分身|狂暴|EMP/.test(str);

    if (isMajor) {
      // 重大战报走屏幕中上方专属队列：去重同文并严格限制最多同时显示 2 条
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const prev = this.floatingTexts[i];
        if (prev.isMajor && prev.text === str && prev.age < 0.65) {
          prev.age = 0;
          return;
        }
      }
      const majors = this.floatingTexts.filter((f) => f.isMajor);
      if (majors.length >= 2) {
        const oldestMajorIdx = this.floatingTexts.findIndex((f) => f.isMajor);
        if (oldestMajorIdx >= 0) this.floatingTexts.splice(oldestMajorIdx, 1);
      }
      this.floatingTexts.push({
        id: this._uid('ft'),
        x,
        y,
        stackOffsetPx: 0,
        text: str,
        color,
        isMajor: true,
        age: 0,
        maxAge: Math.max(1.15, Math.min(1.55, maxAge)),
      });
      return;
    }

    // 普通资源/经验/伤害小跳字：合并同位置短时间连续小额数字，并扩大错位偏移
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const prev = this.floatingTexts[i];
      if (!prev.isMajor && prev.age < 0.42 && Math.hypot(prev.x - x, prev.y - y) < 2.6) {
        const mPrev = prev.text.match(/^\+(\d+)(.*)$/);
        const mCur = str.match(/^\+(\d+)(.*)$/);
        if (mPrev && mCur && mPrev[2] === mCur[2]) {
          prev.text = `+${Number(mPrev[1]) + Number(mCur[1])}${mCur[2]}`;
          prev.age = Math.min(prev.age, 0.10);
          return;
        }
        return;
      }
    }
    const minors = this.floatingTexts.filter((f) => !f.isMajor);
    if (minors.length >= 5) {
      const oldestMinorIdx = this.floatingTexts.findIndex((f) => !f.isMajor);
      if (oldestMinorIdx >= 0) this.floatingTexts.splice(oldestMinorIdx, 1);
    }
    let stackCount = 0;
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const prev = this.floatingTexts[i];
      if (!prev.isMajor && prev.age < 0.72 && Math.hypot(prev.x - x, prev.y - y) < 3.4) {
        stackCount += 1;
      }
    }
    const spreadDir = stackCount % 2 === 0 ? 1 : -1;
    const spreadX = stackCount > 0 ? spreadDir * Math.min(1.85, 0.72 * stackCount) : 0;
    this.floatingTexts.push({
      id: this._uid('ft'),
      x: x + spreadX,
      y,
      stackOffsetPx: Math.min(84, stackCount * 28),
      text: str,
      color,
      isMajor: false,
      age: 0,
      maxAge: Math.min(0.84, maxAge),
    });
  }

  _pushSkillBanner(hero, skillName) {
    // 残影放技能不刷右上角大横幅，改由轻量战场飘字提示；同时同技能 1.5 秒内防重
    if (hero?.isClone) return;
    const nowT = Number(this.elapsed) || 0;
    const dedupeKey = `${hero.team || 'ally'}:${hero.heroId}:${hero.name}:${skillName}`;
    const prevT = this._lastBannerAt?.[dedupeKey];
    if (prevT !== undefined && nowT - prevT < 1.5) return;
    if (this._lastBannerAt) this._lastBannerAt[dedupeKey] = nowT;
    if (this.skillBanners.length >= 4) {
      this.skillBanners.shift();
    }
    this.skillBanners.push({
      id: this._uid('sb'),
      heroId: hero.heroId,
      heroName: hero.name,
      heroTitle: hero.title,
      skillName,
      color: hero.color || '#22d3ee',
      accent: hero.accent || '#fbbf24',
      star: hero.star,
      team: hero.team,
      age: 0,
      maxAge: 2.2,
    });
  }

  /**
   * 判断坐标 (gx, gy) 是否属于禁放区（attack / hack 模式）
   */
  isForbiddenTile(gx, gy) {
    if (this.mode === 'arena') return true;
    if (!Number.isFinite(gx) || !Number.isFinite(gy)) return true;
    if (gx < -0.8 || gx > GRID_SIZE + 0.8 || gy < -0.8 || gy > GRID_SIZE + 0.8) {
      return true;
    }
    if (gx < 0 || gx >= GRID_SIZE || gy < 0 || gy >= GRID_SIZE) {
      return false;
    }
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.destroyed) continue;
      if (gx >= b.x - 1 && gx < b.x + b.size + 1 && gy >= b.y - 1 && gy < b.y + b.size + 1) {
        return true;
      }
    }
    return false;
  }

  _resolveDeployPoint(gx, gy) {
    const outerSnapMargin = 3.8;
    if (
      !Number.isFinite(gx) ||
      !Number.isFinite(gy) ||
      gx < -outerSnapMargin ||
      gx > GRID_SIZE + outerSnapMargin ||
      gy < -outerSnapMargin ||
      gy > GRID_SIZE + outerSnapMargin
    ) {
      return { ok: false, reason: '请点击战场范围内下兵' };
    }

    let tx = gx;
    let ty = gy;
    let snapped = false;
    if (gx < -0.8 || gx > GRID_SIZE + 0.8 || gy < -0.8 || gy > GRID_SIZE + 0.8) {
      tx = clamp(gx, -0.55, GRID_SIZE + 0.55);
      ty = clamp(gy, -0.55, GRID_SIZE + 0.55);
      snapped = true;
    }

    if (this.isForbiddenTile(tx, ty)) {
      return { ok: false, reason: '红色禁放区内不能下兵，请点外圈边缘' };
    }

    let sx = tx;
    let sy = ty;
    const nowT = this.elapsed || 0;
    this._recentDeploys = (this._recentDeploys || []).filter((d) => nowT - d.t <= 1.8);

    const isCrowded = (px, py, minGap = 0.62) => {
      for (let i = 0; i < this._recentDeploys.length; i++) {
        const d = this._recentDeploys[i];
        if (Math.hypot(px - d.x, py - d.y) < minGap) return true;
      }
      for (let i = 0; i < this.troops.length; i++) {
        const u = this.troops[i];
        if (u.state === 'dead' || u.hp <= 0 || u.team !== 'ally') continue;
        if (Math.hypot(px - u.x, py - u.y) < minGap * 0.92) return true;
      }
      return false;
    };

    if (isCrowded(tx, ty, 0.64)) {
      // 连续点击或长按连放：沿外圈切线与黄金角自动错开半步，绝不叠成一摞
      const center = GRID_SIZE * 0.5;
      const tangentBase = Math.atan2(ty - center, tx - center) + Math.PI * 0.5;
      let found = false;
      for (let ring = 0; ring < 4 && !found; ring++) {
        const rad = 0.58 + ring * 0.34;
        for (let step = 0; step < 8; step++) {
          const sign = step % 2 === 0 ? 1 : -1;
          const idx = Math.floor(step / 2);
          const ang = tangentBase + sign * (idx * 0.52 + ((this._nextUid * 0.73) % 0.45));
          const cx = clamp(tx + Math.cos(ang) * rad, -0.72, GRID_SIZE + 0.72);
          const cy = clamp(ty + Math.sin(ang) * rad, -0.72, GRID_SIZE + 0.72);
          if (!this.isForbiddenTile(cx, cy) && !isCrowded(cx, cy, 0.54)) {
            sx = cx;
            sy = cy;
            found = true;
            break;
          }
        }
      }
      if (!found) {
        const fallbackAng = ((this._nextUid * 137.508) % 360) * (Math.PI / 180);
        const fx = clamp(tx + Math.cos(fallbackAng) * 0.55, -0.72, GRID_SIZE + 0.72);
        const fy = clamp(ty + Math.sin(fallbackAng) * 0.55, -0.72, GRID_SIZE + 0.72);
        if (!this.isForbiddenTile(fx, fy)) {
          sx = fx;
          sy = fy;
        }
      }
    } else {
      // 单点精准落一兵，仅保留极轻微自然偏差
      const jitterAngle = ((this._nextUid * 137.508) % 360) * (Math.PI / 180);
      const jx = tx + Math.cos(jitterAngle) * 0.05;
      const jy = ty + Math.sin(jitterAngle) * 0.05;
      if (!this.isForbiddenTile(jx, jy)) {
        sx = jx;
        sy = jy;
      }
    }
    this._recentDeploys.push({ x: sx, y: sy, t: nowT });
    return { ok: true, x: sx, y: sy, snapped };
  }

  deployHero(uidOrHeroId, gx, gy) {
    if (this.finished) {
      return { ok: false, reason: '战斗已结束' };
    }
    if (!this.isBaseAssault) {
      return { ok: false, reason: '当前模式无法手动部署英雄弈子' };
    }
    const idx = this.remainingHeroes.findIndex(
      (h) => h.uid === uidOrHeroId || h.heroId === uidOrHeroId
    );
    if (idx < 0) {
      return { ok: false, reason: '该英雄已出战或未编入小队' };
    }

    const pt = this._resolveDeployPoint(gx, gy);
    if (!pt.ok) return pt;

    const slot = this.remainingHeroes.splice(idx, 1)[0];
    this.usedHeroes.push(slot);

    // 赛博老大终极形态判定（2人最强老大进化，3人全员赛博老大同步巨化进化！）
    const allSquad = [...this.usedHeroes, ...this.remainingHeroes];
    const cbTier = getTraitTierLevel(this.activeTraits, 'cyberboss');
    const bossUid = this._pickCyberBossChampionUid(allSquad, this.activeTraits);
    const slotCfg = HEROES?.[slot.heroId];
    const isCyberBossFinal =
      (cbTier >= 2 && Boolean(slotCfg?.traits?.includes('cyberboss'))) ||
      (bossUid !== null && slot.uid === bossUid);
    const kingpinUid = this._pickSyndicateKingpinUid(allSquad, this.activeTraits);
    const isSyndicateKingpin = kingpinUid !== null && slot.uid === kingpinUid;

    const hero = this._spawnHeroEntity({
      uid: slot.uid,
      heroId: slot.heroId,
      star: slot.star,
      gx: pt.x,
      gy: pt.y,
      team: 'ally',
      traitsList: this.activeTraits,
      isCyberBossFinal,
      isSyndicateKingpin,
      isClone: false,
    });

    this._addEffect('heroDeploy', pt.x, pt.y, hero.color, 0.65, 1.35);
    this._addFloatingText(
      pt.x,
      pt.y - 0.55,
      `${'★'.repeat(hero.star)} ${hero.name} 登场！`,
      hero.color,
      1.15
    );
    this._pushSfx('deploy', 0.05);

    // 黑客协议：全息镜像 —— 最强弈子登场召唤全息分身！
    if (
      this._hackMods.holoClone &&
      !this._holoCloneSpawned &&
      slot.uid === this._holoCloneTargetUid
    ) {
      this._holoCloneSpawned = true;
      const cx = clamp(pt.x + 0.55, -0.75, GRID_SIZE + 0.75);
      const cy = clamp(pt.y + 0.35, -0.75, GRID_SIZE + 0.75);
      const clone = this._spawnHeroEntity({
        uid: `${slot.uid}_clone`,
        heroId: slot.heroId,
        star: slot.star,
        gx: cx,
        gy: cy,
        team: 'ally',
        traitsList: this.activeTraits,
        isCyberBossFinal: false,
        isClone: true,
      });
      this._addEffect('deploy', clone.x, clone.y, '#22d3ee', 0.55, 1.0);
      this._addFloatingText(clone.x, clone.y - 0.4, '全息分身！', '#22d3ee', 1.0);
      this._pushSfx('hackGlitch', 0.1);
    }

    if (!this.battleStarted) {
      this.battleStarted = true;
      this.scoutRemainingSec = 0;
    }

    return {
      ok: true,
      id: hero.id,
      uid: slot.uid,
      heroId: slot.heroId,
      star: slot.star,
      x: pt.x,
      y: pt.y,
      snapped: pt.snapped,
    };
  }

  deployTroop(troopId, gx, gy) {
    if (this.finished) {
      return { ok: false, reason: '战斗已结束' };
    }
    if (!this.isBaseAssault) {
      return { ok: false, reason: '当前模式无法手动部署部队' };
    }

    // 兼容统一部署入口：若传入英雄 uid 或 heroId，自动委派给 deployHero
    if (!TROOPS[troopId]) {
      const matchHero = this.remainingHeroes.find(
        (h) => h.uid === troopId || h.heroId === troopId
      );
      if (matchHero) {
        return this.deployHero(matchHero.uid, gx, gy);
      }
      return { ok: false, reason: '未知兵种' };
    }

    const left = this.remainingArmy[troopId] || 0;
    if (left <= 0) {
      return { ok: false, reason: '该兵种已全部派出' };
    }

    const pt = this._resolveDeployPoint(gx, gy);
    if (!pt.ok) return pt;

    this.remainingArmy[troopId] = left - 1;
    this.usedArmy[troopId] = (this.usedArmy[troopId] || 0) + 1;

    const level = this.troopLevels[troopId] || 1;
    const troop = this._spawnTroopEntity(troopId, pt.x, pt.y, level, 'ally');

    this._addEffect('deploy', pt.x, pt.y, '#22d3ee', 0.42, 0.75);
    this._pushSfx('deploy', 0.06);

    if (!this.battleStarted) {
      this.battleStarted = true;
      this.scoutRemainingSec = 0;
    }

    return { ok: true, id: troop.id, troopId, x: pt.x, y: pt.y, snapped: pt.snapped };
  }

  _spawnTroopEntity(troopId, gx, gy, level = 1, team = 'ally') {
    const def = TROOPS[troopId] || {};
    const lv = getLevelData(def.levels, level);
    const mods = team === 'ally' && this.isBaseAssault ? this._hackMods : null;
    const spdMult = mods ? 1 + mods.globalSpeedBonus : 1;
    const teamBastionTier = team === 'ally' ? getTraitTierLevel(this.activeTraits, 'bastion') : 0;
    const teamGodOfNet = team === 'ally' && getTraitTierLevel(this.activeTraits, 'godofnet') > 0;
    const teamCypher = team === 'ally' && getTraitTierLevel(this.activeTraits, 'cypher') > 0;
    const baseAsMult =
      (teamGodOfNet ? 1.18 : 1.0) * (mods ? 1 + mods.globalAtkRateBonus : 1.0);

    const auraMult = (team === 'ally' ? (this.commanderAuraMult || 1) : 1) * (teamCypher ? 1.18 : 1.0);
    const bastionDr = teamBastionTier >= 3 ? 0.40 : teamBastionTier === 2 ? 0.28 : teamBastionTier === 1 ? 0.16 : 0;
    const maxHp = Math.max(1, Math.round((Number(lv.hp) || 50) * auraMult));
    const dps = Math.max(1, Number(lv.dps ?? lv.damage ?? 10) * auraMult);
    const attackRate = Math.max(0.15, Number(def.attackRate ?? def.fireRate ?? 1));
    const speed = Math.max(0.4, (Number(def.speed) || 1.6) * spdMult);
    const range = Math.max(0.35, Number(def.range) || 0.5);

    const center = GRID_SIZE / 2;
    const troop = {
      id: this._uid('tr'),
      troopId,
      isHero: false,
      isClone: false,
      heroId: null,
      star: 0,
      team,
      x: clamp(gx, -0.8, GRID_SIZE + 0.8),
      y: clamp(gy, -0.8, GRID_SIZE + 0.8),
      col: Math.floor(gx),
      row: Math.floor(gy),
      hp: maxHp,
      maxHp,
      shield: 0,
      maxShield: 0,
      mana: 0,
      maxMana: 0,
      level: Math.max(1, Math.floor(level)),
      radius: TROOP_RADIUS[troopId] || 0.25,
      state: 'move',
      targetId: null,
      facing: Math.atan2(center - gy, center - gx),
      attackAnim: 0,
      attackTimer: 0.08,
      rageTimer: 0,
      healFlash: 0,
      walkPhase: (this._nextUid * 0.7) % (Math.PI * 2),
      spawnAge: 0,
      spawnDur: 0.24,
      isCyberBossFinal: false,
      stunTimer: 0,
      skillCastFlash: 0,
      overchargeTimer: 0,
      inPaintedHex: false,
      rapidfireStacks: 0,
      damageReduction: bastionDr,
      omnivamp: 0,
      // 内部战斗参数与 AI 状态
      _speed: speed,
      _range: range,
      _attackRate: attackRate,
      _attackInterval: 1 / attackRate,
      _dps: dps,
      _damagePerHit: dps / attackRate,
      _baseAsMult: baseAsMult,
      _preferredTarget: def.preferredTarget || 'any',
      _splash: Number(def.splash) || (troopId === 'wallbreaker' ? 1.5 : 0),
      _wallMultiplier:
        (Number(def.wallMultiplier) || (troopId === 'wallbreaker' ? 14 : 1)) *
        (mods ? mods.wallDamageMult : 1),
      _resourceMultiplier: Number(def.resourceMultiplier) || (troopId === 'goblin' ? 2 : 1),
      _paintedHpApplied: false,
      _attackCount: 0,
      _primaryTargetId: null,
      _wallTargetId: null,
      _path: null,
      _pathIdx: 0,
      _pathVersion: -1,
      _repathTimer: 0,
      _vx: 0,
      _vy: 0,
    };

    this.troops.push(troop);
    return troop;
  }

  _spawnHeroEntity({
    uid,
    heroId,
    star = 1,
    gx,
    gy,
    team = 'ally',
    traitsList = [],
    isCyberBossFinal = false,
    isSyndicateKingpin = false,
    isClone = false,
    cloneScale = null,
  }) {
    if (team === 'ally' && !isClone && heroId) {
      this._deployedHeroIds?.add(heroId);
    }
    const def = (HEROES && HEROES[heroId]) || {};
    const st = getStarData(def.stars, star);
    const heroTraits = Array.isArray(def.traits) ? def.traits : [];

    const isArena = this.mode === 'arena';
    const cloneHpScale = isClone ? (cloneScale ?? this._hackMods.holoCloneHpRatio ?? 0.58) : 1.0;
    const cloneDpsScale = isClone ? (cloneScale ?? this._hackMods.holoCloneDpsRatio ?? 0.62) : 1.0;
    const cbTier = getTraitTierLevel(traitsList, 'cyberboss');
    const bossHpMult = isCyberBossFinal ? (cbTier >= 2 ? 1.55 : 1.40) : 1.0;
    const mods = team === 'ally' && !isArena ? this._hackMods : null;

    // 12 大赛博羁绊阶梯属性加成（100% 对齐 config.js TRAITS 描述）
    const exoTier = getTraitTierLevel(traitsList, 'exotech');
    const bastionTier = getTraitTierLevel(traitsList, 'bastion');
    const rapidTier = getTraitTierLevel(traitsList, 'rapidfire');
    const techieTier = getTraitTierLevel(traitsList, 'techie');
    const syndicateTier = getTraitTierLevel(traitsList, 'syndicate');
    const cypherTier = getTraitTierLevel(traitsList, 'cypher');
    const teamGodOfNet = getTraitTierLevel(traitsList, 'godofnet') > 0;

    const hasExotech = heroTraits.includes('exotech') && exoTier > 0;
    const hasBastion = heroTraits.includes('bastion') && bastionTier > 0;
    const hasRapidfire = heroTraits.includes('rapidfire') && rapidTier > 0;
    const hasSyndicate = heroTraits.includes('syndicate') && syndicateTier > 0;

    const auraMult = team === 'ally' ? (this.commanderAuraMult || 1) : 1;
    const cypherAtkMult = cypherTier > 0 ? 1.18 : 1.0;
    const techieSkillMult = techieTier >= 2 ? 1.55 : techieTier === 1 ? 1.25 : 1.0;
    const kingpinPowerMult = isSyndicateKingpin && syndicateTier >= 2 ? 1.35 : 1.0;

    let maxHp = Math.max(80, Math.round((Number(st.hp) || 520) * cloneHpScale * bossHpMult * auraMult));
    let dps = Math.max(15, Number(st.dps) || 55) * cloneDpsScale * auraMult * cypherAtkMult;
    let skillPower = Math.max(40, Number(st.skillPower) || dps * 2.8) * cloneDpsScale * (isCyberBossFinal ? 1.32 : 1) * auraMult * techieSkillMult * kingpinPowerMult;
    const attackRate = Math.max(0.35, Number(def.attackRate) || 0.9);
    const baseSpeed = Math.max(0.8, Number(def.speed) || 1.75) * (mods ? 1 + mods.globalSpeedBonus : 1);
    const range = Math.max(0.75, Number(def.range) || 1.0);
    const maxMana = Math.max(30, Number(def.maxMana) || 70);
    let startMana = Math.max(0, Number(def.startMana) || 20) + (mods ? mods.startManaBonus : 0);

    let startShield = 0;
    if (hasBastion) {
      const shieldPct = bastionTier >= 3 ? 0.52 : bastionTier === 2 ? 0.36 : 0.22;
      startShield += Math.round(maxHp * shieldPct);
    }
    if (mods && mods.heroShieldPct > 0) startShield += Math.round(maxHp * mods.heroShieldPct);

    let damageReduction = bastionTier >= 3 ? 0.40 : bastionTier === 2 ? 0.28 : bastionTier === 1 ? 0.16 : 0;
    const exoAsMult = hasExotech ? (exoTier >= 2 ? 1.60 : 1.32) : 1.0;
    const baseAsMult =
      exoAsMult *
      (teamGodOfNet ? 1.18 : 1.0) *
      (mods ? 1 + mods.globalAtkRateBonus : 1.0);
    const manaGenMult = (teamGodOfNet ? 1.25 : 1.0) * (mods ? mods.manaRegenMult : 1.0);

    // 辛迪加暗城王冠暴击与全能吸血
    let critChance = 0;
    let omnivamp = mods ? mods.heroOmnivamp : 0;
    if (isSyndicateKingpin && syndicateTier >= 1) {
      critChance = syndicateTier >= 2 ? 0.45 : 0.35;
      omnivamp += syndicateTier >= 2 ? 0.32 : 0.24;
    } else if (hasSyndicate && syndicateTier >= 2) {
      critChance = 0.45;
      omnivamp += 0.32;
    }

    const cx = isArena ? clamp(gx, 0.3, ARENA_COLS - 0.3) : clamp(gx, -0.8, GRID_SIZE + 0.8);
    const cy = isArena ? clamp(gy, 0.3, ARENA_ROWS - 0.3) : clamp(gy, -0.8, GRID_SIZE + 0.8);
    const defaultFacing = isArena ? (team === 'ally' ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(GRID_SIZE / 2 - cy, GRID_SIZE / 2 - cx);

    const hero = {
      id: this._uid('hr'),
      uid,
      troopId: heroId,
      heroId,
      name: def.name || heroId,
      title: def.title || '',
      cost: Number(def.cost) || 1,
      color: def.color || '#22d3ee',
      accent: def.accent || '#fbbf24',
      traits: heroTraits.slice(),
      role: def.role || (range >= 2.0 ? 'marksman' : 'vanguard'),
      skillName: def.skillName || '赛博超频',
      isHero: true,
      isClone,
      isSyndicateKingpin,
      star,
      level: star,
      team,
      x: cx,
      y: cy,
      col: Math.floor(cx),
      row: Math.floor(cy),
      hp: maxHp,
      maxHp,
      shield: startShield,
      maxShield: startShield,
      mana: clamp(startMana, 0, maxMana - 2),
      maxMana,
      radius: isCyberBossFinal ? 0.50 : range >= 2.0 ? 0.40 : 0.44,
      state: 'move',
      targetId: null,
      facing: defaultFacing,
      attackAnim: 0,
      attackTimer: 0.10,
      rageTimer: 0,
      healFlash: 0,
      walkPhase: (this._nextUid * 0.7) % (Math.PI * 2),
      spawnAge: 0,
      spawnDur: 0.28,
      isCyberBossFinal,
      stunTimer: 0,
      skillCastFlash: 0,
      overchargeTimer: 0,
      inPaintedHex: false,
      rapidfireStacks: 0,
      damageReduction,
      omnivamp,
      critChance,
      // 内部战斗属性
      _speed: isArena ? baseSpeed * 0.82 : baseSpeed,
      _range: isArena ? (range >= 2.0 ? Math.min(4.2, range) : 1.05) : range,
      _attackRate: attackRate,
      _attackInterval: 1 / attackRate,
      _dps: dps,
      _damagePerHit: dps / attackRate,
      _skillPower: skillPower,
      _baseShieldStat: Number(st.shield) || Math.round(skillPower * 1.15),
      _baseAsMult: baseAsMult,
      _manaGenMult: manaGenMult,
      _hasRapidfire: hasRapidfire,
      _rapidfireMaxStacks: rapidTier >= 2 ? 12 : 8,
      _rapidfireSplash: hasRapidfire && rapidTier >= 2,
      _hasBastion: hasBastion,
      _hasStreetDemon: heroTraits.includes('streetdemon'),
      _techieTier: techieTier,
      _skillRadiusMult: (isCyberBossFinal ? (cbTier >= 2 ? 1.65 : 1.45) : 1.0) * (isSyndicateKingpin && syndicateTier >= 2 ? 1.35 : 1.0),
      _kobukoPassiveUsed: false,
      _leonaDrTimer: 0,
      _jaxCounterTimer: 0,
      _auroraPhaseTimer: 0,
      _preferredTarget: ['poppy', 'jax', 'shyvana', 'leona', 'sejuani', 'kobuko', 'shaco', 'zed'].includes(heroId) ? 'defense' : 'any',
      _splash: 0,
      _wallMultiplier: 1.5 * (mods ? mods.wallDamageMult : 1),
      _resourceMultiplier: 1,
      _paintedHpApplied: false,
      _attackCount: 0,
      _primaryTargetId: null,
      _wallTargetId: null,
      _path: null,
      _pathIdx: 0,
      _pathVersion: -1,
      _repathTimer: 0,
      _vx: 0,
      _vy: 0,
    };

    this.troops.push(hero);
    return hero;
  }

  castSpell(spellId, gx, gy) {
    if (this.finished) {
      return { ok: false, reason: '战斗已结束' };
    }
    if (!this.isBaseAssault) {
      return { ok: false, reason: '当前模式无法释放协议法术' };
    }
    const def = SPELLS[spellId];
    if (!def) {
      return { ok: false, reason: '未知协议法术' };
    }
    const left = this.remainingSpells[spellId] || 0;
    if (left <= 0) {
      return { ok: false, reason: '该协议法术已用完' };
    }
    const outerSnapMargin = 2.6;
    if (
      !Number.isFinite(gx) ||
      !Number.isFinite(gy) ||
      gx < -outerSnapMargin ||
      gx > GRID_SIZE + outerSnapMargin ||
      gy < -outerSnapMargin ||
      gy > GRID_SIZE + outerSnapMargin
    ) {
      return { ok: false, reason: '目标超出战场范围' };
    }

    this.remainingSpells[spellId] = left - 1;
    this.usedSpells[spellId] = (this.usedSpells[spellId] || 0) + 1;

    const duration = Math.max(1, Number(def.durationSec ?? def.duration ?? 10));
    const radius = Math.max(1.5, Number(def.radius) || 3.6);
    const sx = clamp(gx, -0.4, GRID_SIZE + 0.4);
    const sy = clamp(gy, -0.4, GRID_SIZE + 0.4);

    const spell = {
      id: this._uid('sp'),
      spellId,
      x: sx,
      y: sy,
      radius,
      remaining: duration,
      duration,
      _power: Number(def.healPerSec ?? def.power) || (spellId === 'heal' ? 68 : 1.55),
      _speedBoost: Number(def.speedBoost ?? 0.55),
      _attackRateBoost: Number(def.attackRateBoost ?? 0.65),
      _damageBoost: Number(def.damageBoost ?? 0.35),
    };

    this.spells.push(spell);
    const color = spellId === 'rage' ? '#c855ff' : '#4ade80';
    this._addEffect('deploy', sx, sy, color, 0.55, radius);
    this._addFloatingText(
      sx,
      sy - 0.4,
      spellId === 'rage' ? '超频协议启动！' : '纳米修复展开！',
      color,
      0.95
    );
    this._pushSfx('spell', 0.08);

    if (!this.battleStarted) {
      this.battleStarted = true;
      this.scoutRemainingSec = 0;
    }

    return { ok: true, id: spell.id, spellId };
  }

  hasDeployedAny() {
    return (
      this.usedHeroes.length > 0 ||
      this._sumRecord(this.usedArmy) > 0 ||
      this._sumRecord(this.usedSpells) > 0
    );
  }

  setSpeed(mult) {
    this.speed = mult >= 2 ? 2 : 1;
    return this.speed;
  }

  surrender() {
    if (this.finished) return this.result;
    this._finishBattle(true);
    return this.result;
  }

  update(dtSec) {
    if (this.finished) return;
    if (!Number.isFinite(dtSec) || dtSec <= 0) return;

    let remainingDt = dtSec;
    if (!this.battleStarted) {
      const scoutSlice = Math.min(remainingDt, this.scoutRemainingSec, 60);
      remainingDt = Math.max(0, remainingDt - scoutSlice);
      let acc = scoutSlice;
      while (acc >= FIXED_DT && !this.finished && !this.battleStarted) {
        this._step(FIXED_DT);
        acc -= FIXED_DT;
      }
      if (!this.finished && !this.battleStarted && acc > 1e-6) {
        this._step(acc);
      }
      if (this.finished || !this.battleStarted || remainingDt <= 1e-6) {
        return;
      }
    }

    const scaledDt = Math.min(remainingDt, MAX_FRAME_DT) * this.speed;
    this._accumulator += scaledDt;

    let substeps = 0;
    const maxSubsteps = 24;
    while (this._accumulator >= FIXED_DT && substeps < maxSubsteps && !this.finished) {
      this._step(FIXED_DT);
      this._accumulator -= FIXED_DT;
      substeps += 1;
    }

    if (!this.finished && this._accumulator > 1e-4 && substeps === 0) {
      const dt = this._accumulator;
      this._accumulator = 0;
      this._step(dt);
    }
  }

  _step(dt) {
    if (!this.battleStarted) {
      this.scoutRemainingSec = Math.max(0, this.scoutRemainingSec - dt);
      this._updateBuildingsVisuals(dt);
      this._updateEffectsAndTexts(dt);
      for (let i = 0; i < this.troops.length; i++) {
        const t = this.troops[i];
        if (t.state === 'dead' || t.hp <= 0) continue;
        if (this.isBaseAssault && t.team === 'enemy' && t.isMonster) {
          this._updateMonsterUnit(t, dt);
        }
      }
      if (this.scoutRemainingSec <= 1e-6) {
        this.scoutRemainingSec = 0;
        this.battleStarted = true;
      }
      return;
    }

    this.elapsedSec += dt;

    // 0. 推进延迟动作（多段技能波次、开局 EMP 等）
    if (this._scheduledActions.length > 0) {
      for (let i = this._scheduledActions.length - 1; i >= 0; i--) {
        if (this._scheduledActions[i].at <= this.elapsedSec) {
          const act = this._scheduledActions.splice(i, 1)[0];
          act.fn();
        }
      }
    }

    if (this.mode === 'arena') {
      this._stepArena(dt);
      return;
    }

    // 0. v17.1 BOSS 击杀后 1.8s 鎏金凯旋条计时推进
    if (this._bossDefeatedBanner && this._bossDefeatedBanner.timer > 0) {
      this._bossDefeatedBanner.timer = Math.max(0, this._bossDefeatedBanner.timer - dt);
      if (this._bossDefeatedBanner.timer <= 0) this._bossDefeatedBanner = null;
    }

    // 1. 防守模式：推进城防技能冷却、超频计时、边缘预警、刷出敌军波次
    if (this.mode === 'defense') {
      if (this.overclockTimer > 0) this.overclockTimer = Math.max(0, this.overclockTimer - dt);
      if (this.defenseSkills) {
        for (const sk of Object.values(this.defenseSkills)) {
          if (sk.cd > 0) sk.cd = Math.max(0, sk.cd - dt);
          if (sk.active > 0) sk.active = Math.max(0, sk.active - dt);
        }
      }
      if (this._pendingSpawns.length > 0) {
        this._updateDefenseSpawns();
      }
      this._refreshIncomingWarnings();
    }

    // 2. 更新建筑视觉衰减与眩晕计时
    this._updateBuildingsVisuals(dt);

    // 3. 更新法术圈与彩绘格增益
    this._updateSpells(dt);
    this._updatePaintedHexBuffs(dt);

    // 4. 更新赛博羁绊周期触发（源计划脉冲、幻灵轨道空袭、黑客卫星支援）
    if (this.isBaseAssault) {
      this._updateBaseTraitTriggers(dt);
    }

    // 5. 更新部队与英雄 AI、寻路、移动、大招与攻击
    this._updateTroops(dt);

    // 6. 更新防御塔索敌与开火
    this._updateDefenses(dt);

    // 7. 更新弹道飞行与落地结算
    this._updateProjectiles(dt);

    // 8. 清理死亡单位
    this._pruneDeadTroops();

    // 9. 更新视觉特效、飘字与大招横幅
    this._updateEffectsAndTexts(dt);

    // 10. 重算摧毁率、星数并检查结束条件
    this._recomputeProgress(true);
    this._checkEndCondition();
  }

  _stepArena(dt) {
    // 1. 彩绘签名格增益检测
    this._updatePaintedHexBuffs(dt);

    // 2. 双方赛博羁绊周期触发（源计划电击、幻灵轨道轰炸）
    this._updateArenaTraitTriggers(dt);

    // 3. 双方弈子走位、索敌、普攻、回蓝、大招对轰
    this._updateArenaUnits(dt);

    // 4. 弹道飞行与结算
    this._updateProjectiles(dt);

    // 5. 清理阵亡弈子
    this._pruneDeadTroops();

    // 6. 特效、飘字、大招横幅
    this._updateEffectsAndTexts(dt);

    // 7. 检查胜负
    this._checkEndCondition();
  }

  _updatePaintedHexBuffs(dt) {
    if (this.paintedHexes.length === 0) return;
    for (let i = 0; i < this.troops.length; i++) {
      const u = this.troops[i];
      if (u.state === 'dead' || u.hp <= 0) continue;
      let matchedHex = null;
      for (let h = 0; h < this.paintedHexes.length; h++) {
        const hex = this.paintedHexes[h];
        if (hex.team !== 'both' && hex.team !== u.team) continue;
        const r = hex.radius || 0.72;
        const dx = u.x - hex.x;
        const dy = u.y - hex.y;
        if (dx * dx + dy * dy <= r * r) {
          matchedHex = hex;
          break;
        }
      }
      if (matchedHex) {
        u.inPaintedHex = true;
        u._paintedTier = matchedHex.bonusTier || 1;
        u._paintedAtkBonus = Number(matchedHex.atkBonus) || (u._paintedTier >= 2 ? 0.28 : 0.16);
        // 首次踏入涂鸦签名格立即赋予生命上限提升（街头恶魔翻倍），并持续微弱回血
        if (!u._paintedHpApplied) {
          u._paintedHpApplied = true;
          const baseHpBonus = Number(matchedHex.hpBonus) || (u._paintedTier >= 2 ? 0.28 : 0.16);
          const hpBoost = u._hasStreetDemon ? baseHpBonus * 2 : baseHpBonus;
          const addHp = Math.round(u.maxHp * hpBoost);
          u.maxHp += addHp;
          u.hp += addHp;
          u.healFlash = 0.4;
        }
        if (u.hp < u.maxHp) {
          const regen = u.maxHp * (u._hasStreetDemon ? 0.035 : 0.018) * dt;
          u.hp = Math.min(u.maxHp, u.hp + regen);
        }
      } else {
        u.inPaintedHex = false;
        u._paintedTier = 0;
        u._paintedAtkBonus = 0;
      }
    }
  }

  _updateBaseTraitTriggers(dt) {
    const aliveAllies = this.troops.filter((u) => u.team === 'ally' && u.state !== 'dead' && u.hp > 0);
    if (aliveAllies.length === 0) return;

    // 源计划：每 3 秒由源计划弈子向周围释放赛博线圈电击（4 人范围与伤害直接翻倍！）
    const exoTier = getTraitTierLevel(this.activeTraits, 'exotech');
    if (exoTier > 0) {
      this._traitTimers.allyExotech -= dt;
      if (this._traitTimers.allyExotech <= 0) {
        this._traitTimers.allyExotech = 3.0;
        const exoHeroes = aliveAllies.filter(
          (u) => u.isHero && Array.isArray(u.traits) && u.traits.includes('exotech')
        );
        for (const h of exoHeroes) {
          const r = exoTier >= 2 ? 5.2 : 3.2;
          let hitAny = false;
          const shockDmg = (52 + h.star * 32) * (exoTier >= 2 ? 2.0 : 1.0);
          for (const b of this.buildings) {
            if (b.destroyed) continue;
            if (closestPointOnBuilding(h.x, h.y, b).dist <= r) {
              this._damageBuilding(b, shockDmg, h);
              hitAny = true;
            }
          }
          for (const m of this.troops) {
            if (m.team !== 'enemy' || !m.isMonster || m.state === 'dead' || m.hp <= 0) continue;
            if (Math.hypot(m.x - h.x, m.y - h.y) <= r) {
              this._damageTroop(m, shockDmg, h);
              hitAny = true;
            }
          }
          if (hitAny) {
            this._addEffect('exotechPulse', h.x, h.y, '#22d3ee', 0.45, r);
            this._pushSfx('lightning', 0.12);
          }
        }
      }
    }

    // 幻灵战队：2 人每 4 秒 / 4 人每 2.5 秒召唤幻灵轨道光束精准轰炸敌方高威胁防御塔
    const animaTier = getTraitTierLevel(this.activeTraits, 'animasquad');
    if (animaTier > 0) {
      this._traitTimers.allyAnima -= dt;
      if (this._traitTimers.allyAnima <= 0) {
        this._traitTimers.allyAnima = animaTier >= 2 ? 2.5 : 4.0;
        const animaHeroes = aliveAllies.filter(
          (u) => u.isHero && Array.isArray(u.traits) && u.traits.includes('animasquad')
        );
        if (animaHeroes.length > 0) {
          const totalStars = Math.max(2, animaHeroes.reduce((s, h) => s + (h.star || 1), 0));
          const bossTarget = this.troops.find((u) => u.team === 'enemy' && u.isMonster && u.isBoss && u.alerted && u.hp > 0);
          const target =
            bossTarget ||
            this.buildings.find((b) => !b.destroyed && b.isDefense) ||
            this.buildings.find((b) => !b.destroyed && !b.isWall);
          if (target) {
            const strikeDmg = (95 + totalStars * 48) * (animaTier >= 2 ? 1.65 : 1.0);
            const tx = target.cx !== undefined ? target.cx : target.x;
            const ty = target.cy !== undefined ? target.cy : target.y;
            if (target.isMonster) {
              this._damageTroop(target, strikeDmg, animaHeroes[0]);
            } else {
              this._damageBuilding(target, strikeDmg, animaHeroes[0]);
            }
            if (animaTier >= 2) {
              for (const b of this.buildings) {
                if (b.destroyed || b === target) continue;
                if (closestPointOnBuilding(tx, ty, b).dist <= 2.4) {
                  this._damageBuilding(b, strikeDmg * 0.55, animaHeroes[0]);
                }
              }
            }
            this._addEffect('animaStrike', tx, ty, '#38bdf8', 0.6, animaTier >= 2 ? 2.4 : 1.7);
            this._addFloatingText(tx, ty - 0.5, animaTier >= 2 ? '幻灵超载轰炸！' : '幻灵轨道轰击！', '#38bdf8', 1.0);
            this._pushSfx('laser', 0.1);
          }
        }
      }
    }

    // 魔装机神（2/3）：开战自动部署悬浮「R-080T 机神支援无人机」随军发射激光（3人升级重型熔核光束机甲炮台！）
    const mechTier = getTraitTierLevel(this.activeTraits, 'mech');
    if (mechTier > 0) {
      const mechAnchor =
        aliveAllies.find((u) => u.isHero && Array.isArray(u.traits) && u.traits.includes('mech')) ||
        aliveAllies[0];
      if (!this._mechDroneAnnounced && mechAnchor) {
        this._mechDroneAnnounced = true;
        this._addEffect('heroDeploy', mechAnchor.x, mechAnchor.y - 0.8, '#f97316', 0.65, 1.5);
        this._addFloatingText(
          mechAnchor.x,
          mechAnchor.y - 0.9,
          mechTier >= 2 ? '重型熔核机甲炮台就位！' : 'R-080T 机神无人机上线！',
          '#fb923c',
          1.1
        );
        this._pushSfx('deploy', 0.08);
      }
      this._traitTimers.allyMech -= dt;
      if (this._traitTimers.allyMech <= 0 && mechAnchor) {
        this._traitTimers.allyMech = mechTier >= 2 ? 2.2 : 2.6;
        const target =
          this.troops.find((u) => u.team === 'enemy' && u.isMonster && u.alerted && u.hp > 0) ||
          this.buildings.find((b) => !b.destroyed && b.isDefense) ||
          this.buildings.find((b) => !b.destroyed && !b.isWall);
        if (target) {
          const totalStars = Math.max(
            2,
            aliveAllies
              .filter((u) => u.isHero && Array.isArray(u.traits) && u.traits.includes('mech'))
              .reduce((s, h) => s + (h.star || 1), 0)
          );
          const ox = mechAnchor.x;
          const oy = mechAnchor.y - 0.65;
          const tx = target.cx !== undefined ? target.cx : target.x;
          const ty = target.cy !== undefined ? target.cy : target.y;
          const dmg = (mechTier >= 2 ? 155 : 88) + totalStars * (mechTier >= 2 ? 42 : 24);
          if (target.isMonster) {
            this._damageTroop(target, dmg, mechAnchor);
          } else {
            this._damageBuilding(target, dmg, mechAnchor);
          }
          if (mechTier >= 2) {
            for (const b of this.buildings) {
              if (b.destroyed || b === target) continue;
              if (closestPointOnBuilding(tx, ty, b).dist <= 2.3) {
                this._damageBuilding(b, dmg * 0.62, mechAnchor);
              }
            }
            this._addEffect('orbitalBeam', tx, ty, '#f97316', 0.55, 2.2);
          }
          this._addEffect('silverLaser', tx, ty, mechTier >= 2 ? '#f97316' : '#38bdf8', 0.36, 0.55, {
            startX: ox,
            startY: oy,
            targetX: tx,
            targetY: ty,
          });
          this._pushSfx('laser', 0.08);
        }
      }
    }

    // 黑客协议：轨道支援权限（按 intervalSec/damage/radius 周期轰炸防御塔及周围建筑与守城怪）
    if (this._hackMods.orbitalStrikeInterval > 0) {
      this._traitTimers.hackOrbital -= dt;
      if (this._traitTimers.hackOrbital <= 0) {
        this._traitTimers.hackOrbital = this._hackMods.orbitalStrikeInterval;
        const target =
          this.buildings.find((b) => !b.destroyed && b.isDefense) ||
          this.buildings.find((b) => !b.destroyed && !b.isWall);
        if (target) {
          const r = this._hackMods.orbitalStrikeRadius || 2.2;
          const dmg = this._hackMods.orbitalStrikeDamage || 260;
          for (const b of this.buildings) {
            if (b.destroyed) continue;
            if (closestPointOnBuilding(target.cx, target.cy, b).dist <= r) {
              this._damageBuilding(b, dmg);
            }
          }
          for (const m of this.troops) {
            if (m.team !== 'enemy' || !m.isMonster || m.state === 'dead' || m.hp <= 0) continue;
            if (Math.hypot(m.x - target.cx, m.y - target.cy) <= r) {
              this._damageTroop(m, dmg);
            }
          }
          this._addEffect('orbitalBeam', target.cx, target.cy, '#c084fc', 0.68, r);
          this._addFloatingText(target.cx, target.cy - 0.5, '轨道离子光柱！', '#c084fc', 1.0);
          this._pushSfx('laser', 0.1);
        }
      }
    }
  }

  _updateArenaTraitTriggers(dt) {
    const runTeamTraits = (team, traitsList, exoKey, animaKey) => {
      const friends = this.troops.filter((u) => u.team === team && u.state !== 'dead' && u.hp > 0);
      const foes = this.troops.filter((u) => u.team !== team && u.state !== 'dead' && u.hp > 0);
      if (friends.length === 0 || foes.length === 0) return;

      // 源计划电击脉冲
      if (getTraitTierLevel(traitsList, 'exotech') > 0) {
        this._traitTimers[exoKey] -= dt;
        if (this._traitTimers[exoKey] <= 0) {
          this._traitTimers[exoKey] = 3.0;
          const exoUnits = friends.filter((u) => Array.isArray(u.traits) && u.traits.includes('exotech'));
          for (const u of exoUnits) {
            const r = 2.1;
            let hit = false;
            for (const f of foes) {
              if (Math.hypot(f.x - u.x, f.y - u.y) <= r) {
                this._damageTroop(f, 55 + u.star * 35, u);
                hit = true;
              }
            }
            if (hit) {
              this._addEffect('exotechPulse', u.x, u.y, '#22d3ee', 0.45, r);
              this._pushSfx('lightning', 0.12);
            }
          }
        }
      }

      // 幻灵战队轨道打击
      if (getTraitTierLevel(traitsList, 'animasquad') > 0) {
        this._traitTimers[animaKey] -= dt;
        if (this._traitTimers[animaKey] <= 0) {
          this._traitTimers[animaKey] = 4.0;
          const animaUnits = friends.filter((u) => Array.isArray(u.traits) && u.traits.includes('animasquad'));
          if (animaUnits.length > 0) {
            const totalStars = Math.max(2, animaUnits.reduce((s, h) => s + (h.star || 1), 0));
            // 锁定血量最高/威胁最大敌方英雄
            const target = foes.slice().sort((a, b) => b.hp - a.hp)[0];
            if (target) {
              const dmg = 85 + totalStars * 40;
              this._damageTroop(target, dmg, animaUnits[0] || null);
              this._addEffect('animaStrike', target.x, target.y, '#38bdf8', 0.55, 1.25);
              this._addFloatingText(target.x, target.y - 0.45, '幻灵轨道炮！', '#38bdf8', 0.95);
              this._pushSfx('laser', 0.1);
            }
          }
        }
      }
    };

    runTeamTraits('ally', this.activeTraits, 'allyExotech', 'allyAnima');
    runTeamTraits('enemy', this.enemyTraits, 'enemyExotech', 'enemyAnima');
  }

  _updateArenaUnits(dt) {
    const units = this.troops;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u.state === 'dead' || u.hp <= 0) continue;

      this._tickUnitTimers(u, dt);
      if (u.stunTimer > 0) {
        u.state = 'move';
        u._vx = 0;
        u._vy = 0;
        continue;
      }

      // 寻找最近存活敌方弈子
      let target = null;
      let bestDist = Infinity;
      for (let j = 0; j < units.length; j++) {
        const cand = units[j];
        if (cand.team === u.team || cand.state === 'dead' || cand.hp <= 0) continue;
        const d = Math.hypot(cand.x - u.x, cand.y - u.y);
        if (d < bestDist) {
          bestDist = d;
          target = cand;
        }
      }
      if (!target) {
        u.targetId = null;
        u._vx = 0;
        u._vy = 0;
        continue;
      }

      u.targetId = target.id;
      u.facing = Math.atan2(target.y - u.y, target.x - u.x);

      const { speedMult, atkSpeedMult, dmgMult } = this._getUnitCombatMultipliers(u);
      if (u.attackTimer > 0) {
        u.attackTimer = Math.max(0, u.attackTimer - dt * atkSpeedMult);
      }

      // 战斗自然少量回蓝，防僵持
      if (u.isHero && u.maxMana > 0) {
        this._gainMana(u, 2.8 * dt);
      }

      // 满蓝释放大招（近战需先贴近目标，防止半场原地空大）
      const castRange = Math.max(u._range + 1.25, 2.25);
      if (u.isHero && u.maxMana > 0 && u.mana >= u.maxMana && bestDist <= castRange) {
        this._castHeroUltimate(u, target, null, dmgMult);
        continue;
      }

      // 在射程内 -> 普攻对轰
      if (bestDist <= u._range + target.radius * 0.45) {
        u.state = 'attack';
        u._vx = 0;
        u._vy = 0;
        if (u.attackTimer <= 0) {
          this._performArenaBasicAttack(u, target, dmgMult);
        }
      } else {
        // 朝目标移动
        u.state = 'move';
        const dx = target.x - u.x;
        const dy = target.y - u.y;
        const effSpeed = u._speed * speedMult;
        const step = Math.min(bestDist - u._range * 0.7, effSpeed * dt);
        if (step > 0 && bestDist > 1e-4) {
          const ux = dx / bestDist;
          const uy = dy / bestDist;
          u._vx = ux * effSpeed;
          u._vy = uy * effSpeed;
          u.x += ux * step;
          u.y += uy * step;
          u.walkPhase += dt * effSpeed * 4.2;
        }
      }
    }

    // 竞技场分离推力与 6×4 边界钳制
    for (let i = 0; i < units.length; i++) {
      const a = units[i];
      if (a.state === 'dead' || a.hp <= 0) continue;
      for (let j = i + 1; j < units.length; j++) {
        const b = units[j];
        if (b.state === 'dead' || b.hp <= 0) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const minDist = (a.radius + b.radius) * 1.25;
        const dSq = dx * dx + dy * dy;
        if (dSq >= minDist * minDist) continue;
        const d = dSq > 1e-6 ? Math.sqrt(dSq) : 0.01;
        const nx = dSq > 1e-6 ? dx / d : Math.cos((i * 53 + j * 19) * 0.2);
        const ny = dSq > 1e-6 ? dy / d : Math.sin((i * 53 + j * 19) * 0.2);
        const push = Math.min((minDist - d) * 2.4 * dt, 0.08);
        a.x += nx * push;
        a.y += ny * push;
        b.x -= nx * push;
        b.y -= ny * push;
      }
      a.x = clamp(a.x, 0.28, ARENA_COLS - 0.28);
      a.y = clamp(a.y, 0.28, ARENA_ROWS - 0.28);
      a.col = clamp(Math.floor(a.x), 0, ARENA_COLS - 1);
      a.row = clamp(Math.floor(a.y), 0, ARENA_ROWS - 1);
    }
  }

  _performArenaBasicAttack(attacker, target, dmgMult) {
    attacker.attackTimer = attacker._attackInterval;
    attacker.attackAnim = 1.0;

    if (attacker._hasRapidfire && attacker.rapidfireStacks < 8) {
      attacker.rapidfireStacks += 1;
    }

    const dmg = attacker._damagePerHit * dmgMult;
    this._gainMana(attacker, 13);

    const isRanged = attacker._range >= 1.8;
    if (isRanged) {
      const dist = Math.hypot(target.x - attacker.x, target.y - attacker.y);
      const kind =
        attacker.heroId === 'vayne'
          ? 'laser'
          : attacker.heroId === 'zeri'
            ? 'wizard'
            : attacker.heroId === 'jinx'
              ? 'cannon'
              : 'arrow';
      this.projectiles.push({
        id: this._uid('pr'),
        kind,
        x: attacker.x,
        y: attacker.y,
        startX: attacker.x,
        startY: attacker.y,
        targetX: target.x,
        targetY: target.y,
        progress: 0,
        duration: clamp(dist / 9.2, 0.16, 0.44),
        arcHeight: kind === 'laser' ? 0.1 : 0.35,
        splash: 0,
        damage: dmg,
        targetId: target.id,
        color: attacker.color,
        _fromTroop: false,
        _isArenaHeroShot: true,
        _attackerId: attacker.id,
        _attackerTeam: attacker.team,
        _chainLightning: attacker.heroId === 'zeri' && attacker.overchargeTimer > 0,
      });
      this._pushSfx(kind === 'laser' ? 'laser' : kind === 'wizard' ? 'lightning' : 'arrow', 0.09);
    } else {
      this._damageTroop(target, dmg, attacker);
      this._addEffect('hit', target.x, target.y, attacker.color || '#ffe38a', 0.24, 0.38);
      if (attacker.heroId === 'zeri' && attacker.overchargeTimer > 0) {
        this._chainArenaLightning(attacker, target, dmg * 0.48, 2);
      }
    }
  }

  _tickUnitTimers(u, dt) {
    if ((u.spawnAge || 0) < (u.spawnDur || 0) + 0.1) {
      u.spawnAge = (u.spawnAge || 0) + dt;
    }
    if (u.rageTimer > 0) u.rageTimer = Math.max(0, u.rageTimer - dt);
    if (u.healFlash > 0) u.healFlash = Math.max(0, u.healFlash - dt);
    if (u.attackAnim > 0) u.attackAnim = Math.max(0, u.attackAnim - dt * 3.85);
    if (u.stunTimer > 0) u.stunTimer = Math.max(0, u.stunTimer - dt);
    if (u.skillCastFlash > 0) u.skillCastFlash = Math.max(0, u.skillCastFlash - dt * 1.4);
    if (u.overchargeTimer > 0) u.overchargeTimer = Math.max(0, u.overchargeTimer - dt);
    if (u._leonaDrTimer > 0) u._leonaDrTimer = Math.max(0, u._leonaDrTimer - dt);
    if (u._jaxCounterTimer > 0) u._jaxCounterTimer = Math.max(0, u._jaxCounterTimer - dt);
    if (u._auroraPhaseTimer > 0) u._auroraPhaseTimer = Math.max(0, u._auroraPhaseTimer - dt);
  }

  _getUnitCombatMultipliers(u) {
    const isRaged = u.rageTimer > 0;
    let speedMult = isRaged ? (u._rageSpeedMult || 1.55) : 1.0;
    let atkSpeedMult = (u._baseAsMult || 1.0) * (isRaged ? (u._rageAtkMult || 1.65) : 1.0);
    let dmgMult = isRaged ? (u._rageDmgMult || 1.35) : 1.0;

    if (u.overchargeTimer > 0) {
      atkSpeedMult *= u.heroId === 'zeri' ? 1.55 : 1.25;
      speedMult *= u.heroId === 'zeri' ? 1.3 : 1.12;
    }

    if (u.rapidfireStacks > 0) {
      atkSpeedMult *= 1 + u.rapidfireStacks * 0.08;
    }

    if (u.inPaintedHex) {
      const baseAtk = u._paintedAtkBonus || (u._paintedTier >= 2 ? 0.28 : 0.16);
      const mult = u._hasStreetDemon ? baseAtk * 2 : baseAtk;
      dmgMult *= 1 + mult;
      atkSpeedMult *= 1 + mult * 0.6;
    }

    return { speedMult, atkSpeedMult, dmgMult };
  }

  _gainMana(hero, amount) {
    if (!hero || !hero.isHero || hero.maxMana <= 0 || hero.state === 'dead' || hero.hp <= 0) return;
    const mult = hero._manaGenMult || 1;
    hero.mana = Math.min(hero.maxMana, hero.mana + amount * mult);
  }

  _grantShield(unit, amount) {
    if (!unit || amount <= 0 || unit.state === 'dead' || unit.hp <= 0) return;
    const add = Math.round(amount);
    unit.shield = Math.min(unit.maxHp * 1.2, (unit.shield || 0) + add);
    unit.maxShield = Math.max(unit.maxShield || 0, unit.shield);
    this._addEffect('shieldBurst', unit.x, unit.y, unit.color || '#38bdf8', 0.45, unit.radius * 2.4);
  }

  /**
   * 8 大赛博英雄专属大招（统一支持 18×18 拆塔战场 与 6×4 赛博弈战竞技场）
   */
  _castHeroUltimate(hero, enemyUnit, targetBuilding, dmgMult) {
    hero.mana = 0;
    hero.skillCastFlash = 1.0;
    hero.attackAnim = 1.0;
    hero.attackTimer = Math.max(hero.attackTimer, 0.28);

    const isArena = this.mode === 'arena';
    const isDefense = this.mode === 'defense';
    const unitOnlyTarget = isArena || isDefense;
    const power = hero._skillPower * dmgMult;
    const rMult = hero._skillRadiusMult || 1.0;
    const face = Number.isFinite(hero.facing) ? hero.facing : 0;
    const tx = enemyUnit ? enemyUnit.x : targetBuilding ? (targetBuilding.cx ?? targetBuilding.x) : hero.x + Math.cos(face) * 2;
    const ty = enemyUnit ? enemyUnit.y : targetBuilding ? (targetBuilding.cy ?? targetBuilding.y) : hero.y + Math.sin(face) * 2;

    if (hero.isClone) {
      this._addFloatingText(hero.x, hero.y - 0.52, `残影·${hero.skillName}`, '#22d3ee', 0.85);
    } else {
      this._pushSkillBanner(hero, hero.skillName);
    }
    this._pushSfx('skillCast', 0.08);
    // 英雄大招统一走右上角专属技能播报队列，不在屏幕正中重复刷同一大招名

    const applyHitAt = (unitOrBld, dmg, { trueDamage = false, stunSec = 0, slowSec = 0, shredSec = 0 } = {}) => {
      if (!unitOrBld) return;
      const isUnitTarget = unitOnlyTarget || Boolean(unitOrBld.isMonster || unitOrBld.team === 'enemy');
      if (isUnitTarget) {
        this._damageTroop(unitOrBld, dmg, hero, trueDamage);
        if (stunSec > 0 && unitOrBld.hp > 0) {
          unitOrBld.stunTimer = Math.max(unitOrBld.stunTimer, stunSec);
        }
      } else {
        this._damageBuilding(unitOrBld, dmg, hero);
        if (!unitOrBld.destroyed && unitOrBld.isDefense) {
          if (stunSec > 0) unitOrBld.stunTimer = Math.max(unitOrBld.stunTimer, stunSec);
          if (slowSec > 0) unitOrBld.slowTimer = Math.max(unitOrBld.slowTimer || 0, slowSec);
          if (shredSec > 0) unitOrBld.armorShredTimer = Math.max(unitOrBld.armorShredTimer || 0, shredSec);
          // 科技术士（2/4）羁绊：大招命中防御塔时令该塔攻速降低 30% 持续 4 秒（4 人附带破甲易伤）
          if (hero._techieTier > 0) {
            unitOrBld.slowTimer = Math.max(unitOrBld.slowTimer || 0, 4.0);
            if (hero._techieTier >= 2) {
              unitOrBld.armorShredTimer = Math.max(unitOrBld.armorShredTimer || 0, 4.0);
            }
          }
        }
      }
    };

    const getTargetsInRadius = (cx, cy, radius) => {
      if (unitOnlyTarget) {
        return this.troops.filter(
          (u) => u.team !== hero.team && u.state !== 'dead' && u.hp > 0 && Math.hypot(u.x - cx, u.y - cy) <= radius
        );
      }
      const bHits = this.buildings.filter(
        (b) => !b.destroyed && closestPointOnBuilding(cx, cy, b).dist <= radius
      );
      const mHits = this.troops.filter(
        (u) => u.team !== hero.team && u.isMonster && u.state !== 'dead' && u.hp > 0 && Math.hypot(u.x - cx, u.y - cy) <= radius
      );
      return [...mHits, ...bHits];
    };

    switch (hero.heroId) {
      case 'poppy': {
        // 【霓虹盾投】：厚护盾 + 高伤回旋霓虹盾弹道（2★或终极老大弹射额外目标）
        this._grantShield(hero, hero._baseShieldStat * (hero.isCyberBossFinal ? 1.35 : 1.0));
        const dist = Math.hypot(tx - hero.x, ty - hero.y);
        this.projectiles.push({
          id: this._uid('pr'),
          kind: 'neonShield',
          x: hero.x,
          y: hero.y,
          startX: hero.x,
          startY: hero.y,
          targetX: tx,
          targetY: ty,
          progress: 0,
          duration: clamp(dist / 10.5, 0.16, 0.45),
          arcHeight: 0.45,
          splash: (isArena ? 1.1 : 1.5) * rMult,
          damage: power * 1.35,
          targetId: enemyUnit ? enemyUnit.id : targetBuilding ? targetBuilding.id : null,
          color: '#f43f5e',
          _fromTroop: !isArena,
          _targetIsUnit: Boolean(enemyUnit && !isArena),
          _isArenaHeroShot: isArena,
          _attackerId: hero.id,
          _attackerTeam: hero.team,
          _stunSec: 1.3,
          _fxKind: 'shieldBurst',
        });
        break;
      }

      case 'jinx': {
        // 【霓虹爆弹】：超炫荧光涂鸦超级火箭 + 大范围溅射 + 地面涂鸦光斑
        const dist = Math.hypot(tx - hero.x, ty - hero.y);
        const splash = (isArena ? 1.85 : 2.65) * rMult;
        this.projectiles.push({
          id: this._uid('pr'),
          kind: 'graffitiRocket',
          x: hero.x,
          y: hero.y,
          startX: hero.x,
          startY: hero.y,
          targetX: tx,
          targetY: ty,
          progress: 0,
          duration: clamp(dist / 9.5, 0.18, 0.55),
          arcHeight: 1.15,
          splash,
          damage: power * 1.48,
          targetId: enemyUnit ? enemyUnit.id : targetBuilding ? targetBuilding.id : null,
          color: '#ec4899',
          _fromTroop: !isArena,
          _targetIsUnit: Boolean(enemyUnit && !isArena),
          _isArenaHeroShot: isArena,
          _attackerId: hero.id,
          _attackerTeam: hero.team,
          _fxKind: 'graffitiSplash',
        });
        this._pushSfx('mortar', 0.08);
        break;
      }

      case 'vayne': {
        // 【圣银激光弩】：战术侧闪 + 三连穿透圣银激光真伤
        const perp = face + (this._nextUid % 2 === 0 ? Math.PI / 2 : -Math.PI / 2);
        const dashDist = isArena ? 0.55 : 0.72;
        const nx = hero.x + Math.cos(perp) * dashDist;
        const ny = hero.y + Math.sin(perp) * dashDist;
        if (isArena) {
          hero.x = clamp(nx, 0.35, ARENA_COLS - 0.35);
          hero.y = clamp(ny, 0.35, ARENA_ROWS - 0.35);
        } else if (!this._isPointInsideWall(nx, ny)) {
          hero.x = clamp(nx, -0.75, GRID_SIZE + 0.75);
          hero.y = clamp(ny, -0.75, GRID_SIZE + 0.75);
        }

        const boltDmg = power * 0.55;
        for (let bIdx = 0; bIdx < 3; bIdx++) {
          this._scheduleAction(bIdx * 0.11, () => {
            if (hero.state === 'dead' || hero.hp <= 0 || this.finished) return;
            const curTarget = unitOnlyTarget
              ? this._findAliveTroop(enemyUnit ? enemyUnit.id : '') ||
                this.troops.find((u) => u.team !== hero.team && u.state !== 'dead' && u.hp > 0)
              : (enemyUnit ? this._findAliveTroop(enemyUnit.id) : null) ||
                (targetBuilding && !targetBuilding.destroyed ? targetBuilding : this._selectPrimaryTarget(hero));
            if (!curTarget) return;
            const ex = curTarget.cx !== undefined ? curTarget.cx : curTarget.x;
            const ey = curTarget.cy !== undefined ? curTarget.cy : curTarget.y;
            const bonusTrue = (curTarget.maxHp || 300) * (unitOnlyTarget || curTarget.isMonster ? 0.06 : 0.045);
            applyHitAt(curTarget, boltDmg + bonusTrue, { trueDamage: true });
            this._addEffect('silverLaser', ex, ey, '#38bdf8', 0.32, 0.4, {
              startX: hero.x,
              startY: hero.y,
              targetX: ex,
              targetY: ey,
            });
            this._pushSfx('laser', 0.05);
          });
        }
        break;
      }

      case 'leona': {
        // 【日炎轨道炮】：天降炽金轨道光柱 + 大范围眩晕 + 自身厚盾减伤
        this._grantShield(hero, hero._baseShieldStat * 1.15);
        hero._leonaDrTimer = 4.2;
        const radius = (isArena ? 1.75 : 2.5) * rMult;
        const hits = getTargetsInRadius(tx, ty, radius);
        for (const hObj of hits) {
          applyHitAt(hObj, power * 1.18, { stunSec: 2.2 });
        }
        this._addEffect('orbitalBeam', tx, ty, '#fbbf24', 0.75, radius);
        this._addEffect('mortarWave', tx, ty, '#f59e0b', 0.6, radius);
        this._pushSfx('explosion', 0.06);
        break;
      }

      case 'zeri': {
        // 【超载连锁电弧】：进入超频状态 + 立即弹射 3~4 目标青绿闪电链
        hero.overchargeTimer = 5.8;
        const jumps = hero.star >= 3 ? 4 : 3;
        const chainDmg = power * 0.85;
        if (unitOnlyTarget) {
          this._chainArenaLightning(hero, enemyUnit, chainDmg, jumps);
        } else {
          this._chainBuildingLightning(hero, enemyUnit || targetBuilding, chainDmg, jumps);
        }
        this._pushSfx('lightning', 0.05);
        break;
      }

      case 'neeko': {
        // 【全息涂鸦怒放】：护盾 + 三段扩散霓虹涂鸦波 + 终段群体眩晕
        this._grantShield(hero, hero._baseShieldStat * 1.25);
        const radius = (isArena ? 2.1 : 2.9) * rMult;
        const colors = ['#e879f9', '#22d3ee', '#a3e635'];
        for (let wave = 0; wave < 3; wave++) {
          this._scheduleAction(wave * 0.22, () => {
            if (hero.state === 'dead' || hero.hp <= 0 || this.finished) return;
            const hits = getTargetsInRadius(hero.x, hero.y, radius * (0.72 + wave * 0.16));
            const isFinal = wave === 2;
            for (const hObj of hits) {
              applyHitAt(hObj, power * (isFinal ? 0.62 : 0.42), { stunSec: isFinal ? 1.85 : 0 });
            }
            this._addEffect('neekoBloom', hero.x, hero.y, colors[wave], 0.48, radius * (0.72 + wave * 0.16));
            this._pushSfx(isFinal ? 'wizard' : 'spell', 0.06);
          });
        }
        break;
      }

      case 'kobuko': {
        // 【终极BOSS重拳】：跃击重砸巨型像素冲击波 + 震晕击退
        const dist = Math.hypot(tx - hero.x, ty - hero.y);
        if (dist > 0.35) {
          const leap = Math.min(dist * 0.55, isArena ? 1.1 : 1.8);
          const lx = hero.x + ((tx - hero.x) / dist) * leap;
          const ly = hero.y + ((ty - hero.y) / dist) * leap;
          if (isArena) {
            hero.x = clamp(lx, 0.32, ARENA_COLS - 0.32);
            hero.y = clamp(ly, 0.32, ARENA_ROWS - 0.32);
          } else if (!this._isPointInsideWall(lx, ly)) {
            hero.x = clamp(lx, -0.75, GRID_SIZE + 0.75);
            hero.y = clamp(ly, -0.75, GRID_SIZE + 0.75);
          }
        }
        this._grantShield(hero, hero._baseShieldStat * 0.9);
        const radius = (isArena ? 2.0 : 2.9) * rMult;
        const hits = getTargetsInRadius(tx, ty, radius);
        for (const hObj of hits) {
          applyHitAt(hObj, power * 1.52, { stunSec: 1.6 });
          if (isArena && hObj.hp > 0) {
            const dx = hObj.x - tx;
            const dy = hObj.y - ty;
            const d = Math.hypot(dx, dy) || 1;
            hObj.x = clamp(hObj.x + (dx / d) * 0.45, 0.3, ARENA_COLS - 0.3);
            hObj.y = clamp(hObj.y + (dy / d) * 0.45, 0.3, ARENA_ROWS - 0.3);
          }
        }
        this._addEffect('pixelSlam', tx, ty, '#fbbf24', 0.65, radius);
        this._addEffect('explosion', tx, ty, '#f43f5e', 0.55, radius * 0.85);
        this._pushSfx('explosion', 0.05);
        break;
      }

      case 'garen': {
        // 【封禁数据浪潮】：大扇区金色数据风暴真伤 + 护盾 + 全队超频回蓝
        this._grantShield(hero, hero._baseShieldStat * 1.15);
        const angle = Math.atan2(ty - hero.y, tx - hero.x);
        const coneRadius = (isArena ? 3.4 : 4.8) * rMult;
        const coneHalfAngle = Math.PI * 0.34;
        const candidates = getTargetsInRadius(hero.x, hero.y, coneRadius);
        for (const c of candidates) {
          const cx = c.cx !== undefined ? c.cx : c.x;
          const cy = c.cy !== undefined ? c.cy : c.y;
          const aTo = Math.atan2(cy - hero.y, cx - hero.x);
          if (normalizeAngleDiff(aTo, angle) <= coneHalfAngle || Math.hypot(cx - hero.x, cy - hero.y) <= 1.2) {
            applyHitAt(c, power * 1.42, { trueDamage: true });
          }
        }
        // 全队回蓝与超频攻速
        for (const ally of this.troops) {
          if (ally.team !== hero.team || ally.state === 'dead' || ally.hp <= 0) continue;
          ally.overchargeTimer = Math.max(ally.overchargeTimer, 4.5);
          if (ally.isHero && ally.id !== hero.id) {
            this._gainMana(ally, 18);
          }
        }
        this._addEffect('dataWave', hero.x, hero.y, '#fbbf24', 0.65, coneRadius, { angle });
        this._pushSfx('laser', 0.05);
        break;
      }

      case 'seraphine': {
        // 【全息音波炮】：穿透直线轰击敌方建筑/怪物，并治疗沿途友军！
        const ang = Math.atan2(ty - hero.y, tx - hero.x);
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        const beamLen = (isArena ? 5.2 : 7.8) * rMult;
        const halfW = 1.45 * rMult;
        const ex = hero.x + ux * beamLen;
        const ey = hero.y + uy * beamLen;
        const pointOnBeam = (px, py) => {
          const dx = px - hero.x;
          const dy = py - hero.y;
          const proj = dx * ux + dy * uy;
          if (proj < -0.5 || proj > beamLen + 0.5) return false;
          const perp = Math.abs(-dx * uy + dy * ux);
          return perp <= halfW;
        };
        const cands = getTargetsInRadius(hero.x + ux * (beamLen * 0.5), hero.y + uy * (beamLen * 0.5), beamLen * 0.62 + halfW);
        for (const c of cands) {
          const cx = c.cx !== undefined ? c.cx : c.x;
          const cy = c.cy !== undefined ? c.cy : c.y;
          if (pointOnBeam(cx, cy)) applyHitAt(c, power * 1.28);
        }
        const healAmt = Math.round(power * 0.72);
        for (const ally of this.troops) {
          if (ally.team !== hero.team || ally.state === 'dead' || ally.hp <= 0) continue;
          if (pointOnBeam(ally.x, ally.y) || Math.hypot(ally.x - hero.x, ally.y - hero.y) <= 2.4) {
            ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
            ally.healFlash = 0.55;
          }
        }
        this._addEffect('silverLaser', ex, ey, '#ec4899', 0.52, 0.9, { startX: hero.x, startY: hero.y, targetX: ex, targetY: ey });
        this._addEffect('neekoBloom', tx, ty, '#38bdf8', 0.55, 2.2 * rMult);
        this._pushSfx('spell', 0.05);
        break;
      }

      case 'jax': {
        // 【全息反击风暴】：高额反伤电盾 + 震晕周围防御塔与守军
        this._grantShield(hero, hero._baseShieldStat * 1.3);
        hero._jaxCounterTimer = 4.2;
        const radius = (isArena ? 2.0 : 3.0) * rMult;
        const hits = getTargetsInRadius(hero.x, hero.y, radius);
        for (const hObj of hits) {
          applyHitAt(hObj, power * 1.22, { stunSec: 1.8 });
        }
        this._addEffect('exotechPulse', hero.x, hero.y, '#14b8a6', 0.62, radius);
        this._addEffect('shieldBurst', hero.x, hero.y, '#fbbf24', 0.5, radius * 0.8);
        this._pushSfx('lightning', 0.05);
        break;
      }

      case 'shaco': {
        // 【故障背刺】：跃墙闪现至最近防御炮台（或主目标）背后爆发高额暴击！
        const defTarget =
          (!unitOnlyTarget && this.buildings
            .filter((b) => !b.destroyed && b.isDefense)
            .sort((a, b) => Math.hypot(a.cx - hero.x, a.cy - hero.y) - Math.hypot(b.cx - hero.x, b.cy - hero.y))[0]) ||
          enemyUnit ||
          targetBuilding;
        const bx = defTarget ? (defTarget.cx ?? defTarget.x) : tx;
        const by = defTarget ? (defTarget.cy ?? defTarget.y) : ty;
        const ang = Math.atan2(by - hero.y, bx - hero.x);
        const offset = defTarget?.size ? defTarget.size * 0.62 + 0.35 : 0.72;
        const nx = clamp(bx + Math.cos(ang) * offset, isArena ? 0.35 : 0.4, isArena ? ARENA_COLS - 0.35 : GRID_SIZE - 0.4);
        const ny = clamp(by + Math.sin(ang) * offset, isArena ? 0.35 : 0.4, isArena ? ARENA_ROWS - 0.35 : GRID_SIZE - 0.4);
        this._addEffect('heroDeploy', hero.x, hero.y, '#a855f7', 0.38, 0.9);
        if (isArena || !this._isPointInsideSolidBuilding(nx, ny, 0.1)) {
          hero.x = nx;
          hero.y = ny;
          hero._path = null;
        }
        hero.facing = Math.atan2(by - hero.y, bx - hero.x);
        if (defTarget) {
          applyHitAt(defTarget, power * 1.88, { trueDamage: true });
        }
        this._addEffect('explosion', bx, by, '#e11d48', 0.45, 1.45 * rMult);
        this._pushSfx('skillCast', 0.05);
        break;
      }

      case 'veigar': {
        // 【超频暗黑流星】：锁定高血量防塔/目标连降 3 枚像素流星（对防塔额外 35% 真伤！）
        const highTarget =
          (!unitOnlyTarget && this.buildings
            .filter((b) => !b.destroyed && b.isDefense)
            .sort((a, b) => b.hp - a.hp)[0]) ||
          enemyUnit ||
          targetBuilding;
        const mx = highTarget ? (highTarget.cx ?? highTarget.x) : tx;
        const my = highTarget ? (highTarget.cy ?? highTarget.y) : ty;
        const rad = (isArena ? 1.5 : 2.3) * rMult;
        for (let k = 0; k < 3; k++) {
          this._scheduleAction(k * 0.16, () => {
            if (hero.state === 'dead' || hero.hp <= 0 || this.finished) return;
            const ox = mx + (k - 1) * 0.45;
            const oy = my + (k === 1 ? -0.35 : 0.25);
            const hits = getTargetsInRadius(ox, oy, rad);
            for (const hObj of hits) {
              const vsDefBonus = !unitOnlyTarget && hObj.isDefense ? 1.35 : 1.0;
              applyHitAt(hObj, power * 0.62 * vsDefBonus, { trueDamage: Boolean(hObj.isDefense) });
            }
            this._addEffect('pixelSlam', ox, oy, '#8b5cf6', 0.55, rad);
            this._pushSfx('wizard', 0.05);
          });
        }
        break;
      }

      case 'shyvana': {
        // 【炽焰机甲形态】：扇形炽焰喷火灼烧建筑 + 高额生命回复与龙甲护盾
        hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.24));
        hero.healFlash = 0.65;
        hero.overchargeTimer = Math.max(hero.overchargeTimer, 5.0);
        this._grantShield(hero, hero._baseShieldStat * 1.15);
        const angle = Math.atan2(ty - hero.y, tx - hero.x);
        const coneRadius = (isArena ? 3.0 : 4.3) * rMult;
        const coneHalfAngle = Math.PI * 0.36;
        const candidates = getTargetsInRadius(hero.x, hero.y, coneRadius);
        for (const c of candidates) {
          const cx = c.cx !== undefined ? c.cx : c.x;
          const cy = c.cy !== undefined ? c.cy : c.y;
          const aTo = Math.atan2(cy - hero.y, cx - hero.x);
          if (normalizeAngleDiff(aTo, angle) <= coneHalfAngle || Math.hypot(cx - hero.x, cy - hero.y) <= 1.2) {
            applyHitAt(c, power * 1.38);
          }
        }
        this._addEffect('dataWave', hero.x, hero.y, '#f97316', 0.68, coneRadius, { angle });
        this._addEffect('explosion', tx, ty, '#ef4444', 0.52, 1.9 * rMult);
        this._pushSfx('explosion', 0.05);
        break;
      }

      case 'draven': {
        // 【双旋赛博飞斧】：往返两段穿透霓虹双斧，摧毁目标额外掉落赏金金币！
        const ang = Math.atan2(ty - hero.y, tx - hero.x);
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        const len = (isArena ? 4.8 : 7.2) * rMult;
        const ex = hero.x + ux * len;
        const ey = hero.y + uy * len;
        const sweepAxes = (isReturn) => {
          if (hero.state === 'dead' || hero.hp <= 0 || this.finished) return;
          const cands = getTargetsInRadius(hero.x + ux * (len * 0.5), hero.y + uy * (len * 0.5), len * 0.6 + 1.4);
          let bountyDrops = 0;
          for (const c of cands) {
            const cx = c.cx !== undefined ? c.cx : c.x;
            const cy = c.cy !== undefined ? c.cy : c.y;
            const dx = cx - hero.x;
            const dy = cy - hero.y;
            const proj = dx * ux + dy * uy;
            const perp = Math.abs(-dx * uy + dy * ux);
            if (proj >= -0.4 && proj <= len + 0.6 && perp <= 1.55 * rMult) {
              const wasAlive = c.isMonster || unitOnlyTarget ? c.hp > 0 : !c.destroyed;
              applyHitAt(c, power * (isReturn ? 0.88 : 0.96));
              const nowDead = c.isMonster || unitOnlyTarget ? c.hp <= 0 : c.destroyed;
              if (wasAlive && nowDead) bountyDrops += 1;
            }
          }
          if (bountyDrops > 0 && this.isBaseAssault) {
            const bonusGold = bountyDrops * (45 + hero.star * 30);
            this.lootedGold += bonusGold;
            this._addFloatingText(hero.x, hero.y - 0.65, `飞斧赏金 +${bonusGold}金`, '#fbbf24', 1.05);
          }
          this._addEffect('silverLaser', isReturn ? hero.x : ex, isReturn ? hero.y : ey, '#f59e0b', 0.34, 0.7, {
            startX: isReturn ? ex : hero.x,
            startY: isReturn ? ey : hero.y,
            targetX: isReturn ? hero.x : ex,
            targetY: isReturn ? hero.y : ey,
          });
          this._pushSfx('arrow', 0.05);
        };
        sweepAxes(false);
        this._scheduleAction(0.32, () => sweepAxes(true));
        break;
      }

      case 'elise': {
        // 【脉冲蛛网激光】：电光蛛网爆发，大幅降低命中防御塔攻速 (-45%) 并削甲易伤 (+32%) 持续 5 秒！
        const rad = (isArena ? 1.9 : 2.8) * rMult;
        const hits = getTargetsInRadius(tx, ty, rad);
        for (const hObj of hits) {
          applyHitAt(hObj, power * 1.24, { slowSec: 5.0, shredSec: 5.0 });
        }
        this._addEffect('silverLaser', tx, ty, '#c084fc', 0.44, 0.75, { startX: hero.x, startY: hero.y, targetX: tx, targetY: ty });
        this._addEffect('wizardZap', tx, ty, '#22d3ee', 0.62, rad);
        this._pushSfx('wizard', 0.05);
        break;
      }

      case 'sejuani': {
        // 【绝对零度电磁爆】：冰核炸弹大范围冻结敌方防御炮台与守军 2.8 秒！
        this._grantShield(hero, hero._baseShieldStat * 1.15);
        const rad = (isArena ? 2.3 : 3.4) * rMult;
        const hits = getTargetsInRadius(tx, ty, rad);
        for (const hObj of hits) {
          applyHitAt(hObj, power * 1.26, { stunSec: 2.8, slowSec: 4.5 });
        }
        this._addEffect('mortarWave', tx, ty, '#38bdf8', 0.72, rad);
        this._addEffect('exotechPulse', tx, ty, '#e0f2fe', 0.65, rad * 0.9);
        this._pushSfx('explosion', 0.05);
        break;
      }

      case 'zed': {
        // 【全息瞬影斩】：全息影分身切入敌方核心防塔双段十字爆斩并高额吸血！
        const coreTarget =
          (!unitOnlyTarget && this.buildings
            .filter((b) => !b.destroyed && b.isDefense)
            .sort((a, b) => Math.hypot(a.cx - hero.x, a.cy - hero.y) - Math.hypot(b.cx - hero.x, b.cy - hero.y))[0]) ||
          enemyUnit ||
          targetBuilding;
        const zx = coreTarget ? (coreTarget.cx ?? coreTarget.x) : tx;
        const zy = coreTarget ? (coreTarget.cy ?? coreTarget.y) : ty;
        const rad = (isArena ? 1.85 : 2.55) * rMult;
        const doSlash = (mult) => {
          if (hero.state === 'dead' || hero.hp <= 0 || this.finished) return;
          const hits = getTargetsInRadius(zx, zy, rad);
          let totalDealt = 0;
          for (const hObj of hits) {
            const d = power * mult;
            applyHitAt(hObj, d, { trueDamage: mult > 0.85 });
            totalDealt += d;
          }
          if (totalDealt > 0 && hero.hp > 0) {
            hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(totalDealt * 0.28));
            hero.healFlash = 0.45;
          }
          this._addEffect('dataWave', zx, zy, '#ef4444', 0.45, rad, { angle: mult > 0.85 ? 0.78 : -0.78 });
          this._addEffect('explosion', zx, zy, '#f43f5e', 0.42, rad * 0.75);
          this._pushSfx('skillCast', 0.05);
        };
        doSlash(0.82);
        this._scheduleAction(0.24, () => doSlash(1.05));
        break;
      }

      case 'aphelios': {
        // 【月影轨道齐射】：发射多枚跟踪星月导弹覆盖打击范围内全部防塔与守军！
        const maxMissiles = 3 + hero.star;
        const pool = unitOnlyTarget
          ? this.troops.filter((u) => u.team !== hero.team && u.state !== 'dead' && u.hp > 0)
          : [
              ...this.buildings.filter((b) => !b.destroyed && b.isDefense),
              ...this.troops.filter((u) => u.team === 'enemy' && u.isMonster && u.hp > 0),
              ...this.buildings.filter((b) => !b.destroyed && !b.isDefense && !b.isWall),
            ];
        const targets = pool
          .sort((a, b) => Math.hypot((a.cx ?? a.x) - hero.x, (a.cy ?? a.y) - hero.y) - Math.hypot((b.cx ?? b.x) - hero.x, (b.cy ?? b.y) - hero.y))
          .slice(0, maxMissiles);
        if (targets.length === 0 && (enemyUnit || targetBuilding)) targets.push(enemyUnit || targetBuilding);
        targets.forEach((tgt, mIdx) => {
          this._scheduleAction(mIdx * 0.08, () => {
            if (hero.state === 'dead' || hero.hp <= 0 || this.finished) return;
            const mx = tgt.cx ?? tgt.x;
            const my = tgt.cy ?? tgt.y;
            const dist = Math.hypot(mx - hero.x, my - hero.y);
            this.projectiles.push({
              id: this._uid('pr'),
              kind: 'neonShield',
              x: hero.x,
              y: hero.y,
              startX: hero.x,
              startY: hero.y,
              targetX: mx,
              targetY: my,
              progress: 0,
              duration: clamp(dist / 12.5, 0.16, 0.48),
              arcHeight: 1.05,
              splash: (isArena ? 1.05 : 1.55) * rMult,
              damage: power * 0.72,
              targetId: tgt.id,
              color: '#6366f1',
              _fromTroop: !isArena,
              _targetIsUnit: Boolean((tgt.isMonster || tgt.team === 'enemy') && !isArena),
              _isArenaHeroShot: isArena,
              _attackerId: hero.id,
              _attackerTeam: hero.team,
              _fxKind: 'animaStrike',
            });
            this._pushSfx('laser', 0.05);
          });
        });
        break;
      }

      case 'viego': {
        // 【全息夺魂斩】：大范围幽蓝破败重斩 + 护盾，击破目标触发全息残影助战！
        this._grantShield(hero, hero._baseShieldStat * 1.05);
        const rad = (isArena ? 2.2 : 3.2) * rMult;
        const hits = getTargetsInRadius(tx, ty, rad);
        for (const hObj of hits) {
          applyHitAt(hObj, power * 1.54, { trueDamage: true });
        }
        this._addEffect('dataWave', hero.x, hero.y, '#10b981', 0.62, rad, { angle: Math.atan2(ty - hero.y, tx - hero.x) });
        this._addEffect('explosion', tx, ty, '#22d3ee', 0.56, rad * 0.85);
        this._pushSfx('explosion', 0.05);
        break;
      }

      case 'aurora': {
        // 【次元裂隙穿梭】：瞬移规避炮火并开启裂隙倾泻 5 波紫蓝星光轰炸！
        hero._auroraPhaseTimer = 1.8;
        this._grantShield(hero, hero._baseShieldStat * 0.95);
        const sideAng = face + Math.PI * 0.55;
        const nx = clamp(hero.x + Math.cos(sideAng) * 1.15, isArena ? 0.35 : -0.6, isArena ? ARENA_COLS - 0.35 : GRID_SIZE + 0.6);
        const ny = clamp(hero.y + Math.sin(sideAng) * 1.15, isArena ? 0.35 : -0.6, isArena ? ARENA_ROWS - 0.35 : GRID_SIZE + 0.6);
        if (isArena || !this._isPointInsideSolidBuilding(nx, ny, 0.1)) {
          this._addEffect('heroDeploy', hero.x, hero.y, '#a855f7', 0.45, 1.1);
          hero.x = nx;
          hero.y = ny;
        }
        const rad = (isArena ? 2.2 : 3.3) * rMult;
        for (let wIdx = 0; wIdx < 5; wIdx++) {
          this._scheduleAction(wIdx * 0.15, () => {
            if (hero.state === 'dead' || hero.hp <= 0 || this.finished) return;
            const ang = (wIdx / 5) * Math.PI * 2;
            const rx = tx + Math.cos(ang) * (wIdx === 0 ? 0 : 0.95);
            const ry = ty + Math.sin(ang) * (wIdx === 0 ? 0 : 0.95);
            const hits = getTargetsInRadius(rx, ry, rad * 0.72);
            for (const hObj of hits) {
              applyHitAt(hObj, power * 0.46, { trueDamage: wIdx === 4 });
            }
            this._addEffect('neekoBloom', rx, ry, wIdx % 2 === 0 ? '#a855f7' : '#38bdf8', 0.46, rad * 0.72);
            this._pushSfx('wizard', 0.05);
          });
        }
        break;
      }

      default: {
        // 通用赛博爆发兜底
        const hits = getTargetsInRadius(tx, ty, 2.2 * rMult);
        for (const hObj of hits) applyHitAt(hObj, power * 1.25);
        this._addEffect('explosion', tx, ty, hero.color || '#22d3ee', 0.55, 2.2 * rMult);
        break;
      }
    }
  }

  _chainArenaLightning(attacker, firstTarget, dmg, maxTargets) {
    const visited = new Set();
    const points = [{ x: attacker.x, y: attacker.y }];
    let cur = firstTarget;
    let curX = attacker.x;
    let curY = attacker.y;

    for (let step = 0; step < maxTargets; step++) {
      if (!cur || cur.state === 'dead' || cur.hp <= 0 || visited.has(cur.id)) {
        // 找下一个最近的未电击敌方英雄
        let nextBest = null;
        let bestD = this.mode === 'defense' ? 4.8 : 3.2;
        for (const cand of this.troops) {
          if (cand.team === attacker.team || cand.state === 'dead' || cand.hp <= 0 || visited.has(cand.id)) {
            continue;
          }
          const d = Math.hypot(cand.x - curX, cand.y - curY);
          if (d < bestD) {
            bestD = d;
            nextBest = cand;
          }
        }
        cur = nextBest;
      }
      if (!cur) break;
      visited.add(cur.id);
      points.push({ x: cur.x, y: cur.y });
      this._damageTroop(cur, dmg * Math.pow(0.85, step), attacker);
      curX = cur.x;
      curY = cur.y;
      cur = null;
    }

    if (points.length >= 2) {
      this._addEffect('chainLightning', points[1].x, points[1].y, '#4ade80', 0.36, 1.0, { points });
    }
  }

  _chainBuildingLightning(attacker, firstTarget, dmg, maxTargets) {
    if (this.mode === 'defense') {
      this._chainArenaLightning(attacker, firstTarget, dmg, maxTargets);
      return;
    }
    const visited = new Set();
    const points = [{ x: attacker.x, y: attacker.y }];
    let cur = firstTarget;
    let curX = attacker.x;
    let curY = attacker.y;

    for (let step = 0; step < maxTargets; step++) {
      const curIsUnit = Boolean(cur && (cur.isMonster || cur.team === 'enemy'));
      const invalidCur =
        !cur ||
        visited.has(cur.id) ||
        (curIsUnit ? cur.state === 'dead' || cur.hp <= 0 : cur.destroyed);
      if (invalidCur) {
        let nextBest = null;
        let bestD = 4.6;
        for (const m of this.troops) {
          if (m.team !== 'enemy' || !m.isMonster || m.state === 'dead' || m.hp <= 0 || visited.has(m.id)) continue;
          const d = Math.hypot(m.x - curX, m.y - curY);
          if (d < bestD) {
            bestD = d;
            nextBest = m;
          }
        }
        for (const b of this.buildings) {
          if (b.destroyed || visited.has(b.id)) continue;
          const d = Math.hypot(b.cx - curX, b.cy - curY);
          if (d < bestD) {
            bestD = d;
            nextBest = b;
          }
        }
        cur = nextBest;
      }
      if (!cur) break;
      visited.add(cur.id);
      const tx = cur.cx !== undefined ? cur.cx : cur.x;
      const ty = cur.cy !== undefined ? cur.cy : cur.y;
      points.push({ x: tx, y: ty });
      if (cur.isMonster || cur.team === 'enemy') {
        this._damageTroop(cur, dmg * Math.pow(0.85, step), attacker);
      } else {
        this._damageBuilding(cur, dmg * Math.pow(0.85, step), attacker);
      }
      curX = tx;
      curY = ty;
      cur = null;
    }

    if (points.length >= 2) {
      this._addEffect('chainLightning', points[1].x, points[1].y, '#4ade80', 0.38, 1.0, { points });
    }
  }

  _isPointInsideWall(x, y) {
    const W = this._gridW;
    const pad = this._gridPad;
    const ix = Math.floor(x) + pad;
    const iy = Math.floor(y) + pad;
    if (ix < 0 || ix >= W || iy < 0 || iy >= W) return false;
    const wallIdx = this._wallCellMap[iy * W + ix];
    return wallIdx !== -1 && this.buildings[wallIdx] && !this.buildings[wallIdx].destroyed;
  }

  _updateDefenseSpawns() {
    let spawnedAny = false;
    while (this._pendingSpawns.length > 0 && this._pendingSpawns[0].spawnAt <= this.elapsedSec) {
      const ev = this._pendingSpawns.shift();
      this._spawnTroopEntity(ev.troopId, ev.gx, ev.gy, ev.level, 'enemy');
      this._addEffect('deploy', ev.gx, ev.gy, '#f43f5e', 0.4, 0.7);
      spawnedAny = true;
    }
    if (spawnedAny) {
      this._pushSfx('deploy', 0.14);
    }
  }

  _updateBuildingsVisuals(dt) {
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.recoil > 0) b.recoil = Math.max(0, b.recoil - dt * 4.5);
      if (b.muzzleFlash > 0) b.muzzleFlash = Math.max(0, b.muzzleFlash - dt * 7.5);
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 5.2);
      if (b.stunTimer > 0) b.stunTimer = Math.max(0, b.stunTimer - dt);
      if (b.shieldTimer > 0) {
        b.shieldTimer = Math.max(0, b.shieldTimer - dt);
        if (b.shieldTimer <= 0) b.shield = 0;
      }
      if (b._lootTextTimer > 0) {
        b._lootTextTimer -= dt;
        if (b._lootTextTimer <= 0) {
          this._flushBuildingLootText(b);
        }
      }
    }
    for (let i = 0; i < this.troops.length; i++) {
      const t = this.troops[i];
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt * 6.5);
    }
  }

  _flushBuildingLootText(b) {
    if (b._pendingGoldText > 0) {
      this._addFloatingText(b.cx - 0.18, b.cy - 0.35, `+${b._pendingGoldText}`, '#fbbf24', 0.9);
      b._pendingGoldText = 0;
    }
    if (b._pendingElixirText > 0) {
      this._addFloatingText(b.cx + 0.18, b.cy - 0.55, `+${b._pendingElixirText}`, '#e879f9', 0.9);
      b._pendingElixirText = 0;
    }
  }

  _updateSpells(dt) {
    for (let i = this.spells.length - 1; i >= 0; i--) {
      const sp = this.spells[i];
      sp.remaining -= dt;
      if (sp.remaining <= 0) {
        this.spells.splice(i, 1);
        continue;
      }

      const rSq = sp.radius * sp.radius;
      for (let j = 0; j < this.troops.length; j++) {
        const t = this.troops[j];
        if (t.team !== 'ally' || t.state === 'dead' || t.hp <= 0) continue;
        const dx = t.x - sp.x;
        const dy = t.y - sp.y;
        if (dx * dx + dy * dy > rSq) continue;

        if (sp.spellId === 'rage') {
          t.rageTimer = 0.25;
          t._rageSpeedMult = 1 + sp._speedBoost;
          t._rageAtkMult = 1 + sp._attackRateBoost;
          t._rageDmgMult = 1 + sp._damageBoost;
        } else if (sp.spellId === 'heal') {
          if (t.hp < t.maxHp) {
            const healPerSec = Math.max(sp._power, t.maxHp * 0.1);
            const healed = Math.min(t.maxHp - t.hp, healPerSec * dt);
            if (healed > 0) {
              t.hp += healed;
              t.healFlash = 0.35;
            }
          }
        }
      }
    }
  }

  _countTargetAssignees(buildingId, excludeTroopId, team) {
    let count = 0;
    for (let i = 0; i < this.troops.length; i++) {
      const u = this.troops[i];
      if (u.id === excludeTroopId || u.state === 'dead' || u.hp <= 0 || u.team !== team) continue;
      if (u._primaryTargetId === buildingId) count += 1;
    }
    return count;
  }

  _computeAttackAnchor(troop, building) {
    const isRanged = troop._range >= 1.5;
    const baseAngle = Math.atan2(troop.y - building.cy, troop.x - building.cx);
    const half = building.size * 0.5;
    const standDist = isRanged
      ? Math.max(1.4, troop._range * 0.88)
      : Math.max(0.32, Math.min(troop._range * 0.72, 0.72)) + troop.radius * 0.35;

    // 收集同一目标上的其他友军站位，自动绕圈(近战)或扇形散开(远程)
    const peers = [];
    for (let i = 0; i < this.troops.length; i++) {
      const u = this.troops[i];
      if (u.id === troop.id || u.state === 'dead' || u.hp <= 0 || u.team !== troop.team) continue;
      if (u._primaryTargetId === building.id) {
        peers.push({
          x: u._attackAnchorX ?? u.x,
          y: u._attackAnchorY ?? u.y,
        });
      }
    }

    const candidates = [];
    if (!isRanged) {
      // 近战：围绕目标建筑上下左右四边与四角共 16 个明显分散的环绕站位点
      const steps = 16;
      for (let k = 0; k < steps; k++) {
        const ang = baseAngle + ((k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI * 2)) / steps;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const maxAxis = Math.max(Math.abs(cos), Math.abs(sin), 1e-4);
        const edgeX = building.cx + (cos / maxAxis) * half;
        const edgeY = building.cy + (sin / maxAxis) * half;
        const px = clamp(edgeX + cos * standDist, -0.75, GRID_SIZE + 0.75);
        const py = clamp(edgeY + sin * standDist, -0.75, GRID_SIZE + 0.75);
        if (!building.isWall && this._hasWallBetween(px, py, edgeX, edgeY)) continue;
        candidates.push({ x: px, y: py, angDiff: Math.abs(normalizeAngleDiff(ang - baseAngle)) });
      }
    } else {
      // 远程射手/法师：朝向目标拉出 ±82° 清晰扇形弧线站位，绝不扎堆成一团
      const fanOffsets = [0, 0.28, -0.28, 0.56, -0.56, 0.84, -0.84, 1.12, -1.12, 1.38, -1.38];
      for (let k = 0; k < fanOffsets.length; k++) {
        const ang = baseAngle + fanOffsets[k];
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const maxAxis = Math.max(Math.abs(cos), Math.abs(sin), 1e-4);
        const edgeX = building.cx + (cos / maxAxis) * half;
        const edgeY = building.cy + (sin / maxAxis) * half;
        const px = clamp(edgeX + cos * standDist, -0.75, GRID_SIZE + 0.75);
        const py = clamp(edgeY + sin * standDist, -0.75, GRID_SIZE + 0.75);
        candidates.push({ x: px, y: py, angDiff: Math.abs(fanOffsets[k]) });
      }
    }

    if (candidates.length === 0) {
      const edge = closestPointOnBuilding(troop.x, troop.y, building);
      return { x: edge.x, y: edge.y };
    }

    let best = candidates[0];
    let bestScore = Infinity;
    const minPeerGap = isRanged ? 1.28 : 1.16;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      let crowdPen = 0;
      for (let j = 0; j < peers.length; j++) {
        const pd = Math.hypot(c.x - peers[j].x, c.y - peers[j].y);
        if (pd < minPeerGap) {
          crowdPen += (minPeerGap - pd) * 9.5;
        }
      }
      const travel = Math.hypot(c.x - troop.x, c.y - troop.y) * 0.34;
      const score = crowdPen + travel + c.angDiff * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return { x: best.x, y: best.y };
  }

  _selectPrimaryTarget(troop) {
    const pref = troop._preferredTarget;

    if (pref === 'wall' || troop.troopId === 'wallbreaker') {
      let bestWall = null;
      let bestScore = Infinity;
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.destroyed || !b.isWall) continue;
        const d = Math.hypot(b.cx - troop.x, b.cy - troop.y);
        let guardsBuilding = false;
        for (let j = 0; j < this.buildings.length; j++) {
          const other = this.buildings[j];
          if (other.destroyed || other.isWall) continue;
          if (Math.hypot(other.cx - b.cx, other.cy - b.cy) <= other.size * 0.5 + 3.4) {
            guardsBuilding = true;
            break;
          }
        }
        const crowd = this._countTargetAssignees(b.id, troop.id, troop.team);
        const score = d + (guardsBuilding ? 0 : 4.2) + crowd * 0.55;
        if (score < bestScore) {
          bestScore = score;
          bestWall = b;
        }
      }
      if (bestWall) return bestWall;
    }

    if (pref === 'defense' || pref === 'resource') {
      let bestPref = null;
      let bestScore = Infinity;
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.destroyed || b.isWall) continue;
        const match = pref === 'defense' ? b.isDefense : b.isResource;
        if (!match) continue;
        const dist = closestPointOnBuilding(troop.x, troop.y, b).dist;
        const crowd = this._countTargetAssignees(b.id, troop.id, troop.team);
        const score = dist + crowd * 0.65;
        if (score < bestScore) {
          bestScore = score;
          bestPref = b;
        }
      }
      if (bestPref) return bestPref;
    }

    // 多目标自动分流：附近多个距离接近的建筑自然分兵拆城，不再全挤一座
    let bestAny = null;
    let bestScore = Infinity;
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.destroyed || b.isWall) continue;
      const dist = closestPointOnBuilding(troop.x, troop.y, b).dist;
      const crowd = this._countTargetAssignees(b.id, troop.id, troop.team);
      const score = dist + crowd * 0.72;
      if (score < bestScore) {
        bestScore = score;
        bestAny = b;
      }
    }
    return bestAny;
  }

  _computePathToBuilding(startX, startY, target) {
    const W = this._gridW;
    const pad = this._gridPad;
    const cellCount = W * W;

    const sx = clamp(Math.floor(startX) + pad, 0, W - 1);
    const sy = clamp(Math.floor(startY) + pad, 0, W - 1);
    const startCell = sy * W + sx;

    this._searchStamp += 1;
    if (this._searchStamp >= 0xfffffff0) {
      this._visitedStamp.fill(0);
      this._closedStamp.fill(0);
      this._goalStamp.fill(0);
      this._searchStamp = 1;
    }
    const stamp = this._searchStamp;

    const minGx = clamp(Math.floor(target.x) + pad, 0, W - 1);
    const maxGx = clamp(Math.floor(target.x) + target.size - 1 + pad, 0, W - 1);
    const minGy = clamp(Math.floor(target.y) + pad, 0, W - 1);
    const maxGy = clamp(Math.floor(target.y) + target.size - 1 + pad, 0, W - 1);

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        this._goalStamp[gy * W + gx] = stamp;
      }
    }

    if (this._goalStamp[startCell] === stamp) {
      return [];
    }

    const gScore = this._gScore;
    const fScore = this._fScore;
    const parent = this._parent;
    const visited = this._visitedStamp;
    const closed = this._closedStamp;
    const wallMap = this._wallCellMap;
    const occMap = this._occCellMap;
    const heap = this._heap;

    const heuristic = (ix, iy) => {
      const dx = ix < minGx ? minGx - ix : ix > maxGx ? ix - maxGx : 0;
      const dy = iy < minGy ? minGy - iy : iy > maxGy ? iy - maxGy : 0;
      return dx + dy + (SQRT2 - 2) * (dx < dy ? dx : dy);
    };

    visited[startCell] = stamp;
    gScore[startCell] = 0;
    fScore[startCell] = heuristic(sx, sy);
    parent[startCell] = -1;

    let heapSize = 0;
    const heapPush = (cell) => {
      if (heapSize >= heap.length) return;
      let i = heapSize++;
      heap[i] = cell;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (fScore[heap[p]] <= fScore[heap[i]]) break;
        const tmp = heap[p];
        heap[p] = heap[i];
        heap[i] = tmp;
        i = p;
      }
    };
    const heapPop = () => {
      const top = heap[0];
      heapSize -= 1;
      if (heapSize > 0) {
        heap[0] = heap[heapSize];
        let i = 0;
        while (true) {
          let smallest = i;
          const l = (i << 1) + 1;
          const r = l + 1;
          if (l < heapSize && fScore[heap[l]] < fScore[heap[smallest]]) smallest = l;
          if (r < heapSize && fScore[heap[r]] < fScore[heap[smallest]]) smallest = r;
          if (smallest === i) break;
          const tmp = heap[i];
          heap[i] = heap[smallest];
          heap[smallest] = tmp;
          i = smallest;
        }
      }
      return top;
    };

    heapPush(startCell);

    let reachedCell = -1;
    let expanded = 0;
    while (heapSize > 0 && expanded < cellCount) {
      const cur = heapPop();
      if (closed[cur] === stamp) continue;
      closed[cur] = stamp;
      expanded += 1;

      if (this._goalStamp[cur] === stamp) {
        reachedCell = cur;
        break;
      }

      const cx = cur % W;
      const cy = (cur - cx) / W;
      const curG = gScore[cur];

      for (let d = 0; d < 8; d++) {
        const dir = DIRS_8[d];
        const nx = cx + dir.dx;
        const ny = cy + dir.dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= W) continue;
        const nextCell = ny * W + nx;
        if (closed[nextCell] === stamp) continue;

        if (dir.diag) {
          const adj1 = cy * W + nx;
          const adj2 = ny * W + cx;
          if (wallMap[adj1] !== -1 || wallMap[adj2] !== -1) continue;
        }

        let stepCost = dir.cost;
        if (this._goalStamp[nextCell] !== stamp) {
          const wallIdx = wallMap[nextCell];
          if (wallIdx !== -1) {
            const wallB = this.buildings[wallIdx];
            stepCost = 7.2 + (wallB ? wallB.hp / 160 : 2.5);
          } else if (occMap[nextCell] === 1) {
            stepCost = dir.cost * 1.55;
          }
        }

        const tentativeG = curG + stepCost;
        if (visited[nextCell] !== stamp || tentativeG < gScore[nextCell]) {
          visited[nextCell] = stamp;
          parent[nextCell] = cur;
          gScore[nextCell] = tentativeG;
          fScore[nextCell] = tentativeG + heuristic(nx, ny);
          heapPush(nextCell);
        }
      }
    }

    if (reachedCell === -1) return [];

    const rev = [];
    let node = reachedCell;
    while (node !== -1 && node !== startCell) {
      const ix = node % W;
      const iy = (node - ix) / W;
      const wallIdx = wallMap[node];
      rev.push({
        x: ix - pad + 0.5,
        y: iy - pad + 0.5,
        wallId: wallIdx !== -1 && this.buildings[wallIdx] ? this.buildings[wallIdx].id : null,
      });
      node = parent[node];
    }
    rev.reverse();
    return rev;
  }

  _hasWallBetween(x1, y1, x2, y2, ignoreWallId = null) {
    const W = this._gridW;
    const pad = this._gridPad;
    const steps = 4;
    for (let s = 1; s < steps; s++) {
      const f = s / steps;
      const sx = x1 + (x2 - x1) * f;
      const sy = y1 + (y2 - y1) * f;
      const ix = Math.floor(sx) + pad;
      const iy = Math.floor(sy) + pad;
      if (ix < 0 || ix >= W || iy < 0 || iy >= W) continue;
      const wallIdx = this._wallCellMap[iy * W + ix];
      if (wallIdx !== -1) {
        const w = this.buildings[wallIdx];
        if (w && !w.destroyed && w.id !== ignoreWallId) return true;
      }
    }
    return false;
  }

  _selectEnemyMonsterTarget(unit) {
    if (!this.isBaseAssault || unit.team !== 'ally') return null;
    if (!unit.isHero && unit.troopId === 'wallbreaker') return null;

    const isRanged = unit._range >= 1.5;
    const isFocusedBuilder = !unit.isHero && (unit.troopId === 'giant' || unit.troopId === 'goblin');
    const searchRadius = unit.isHero
      ? Math.max(unit._range + 3.0, 5.0)
      : isFocusedBuilder
        ? 1.75
        : Math.max(unit._range + 1.8, 3.6);

    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < this.troops.length; i++) {
      const m = this.troops[i];
      if (m.team !== 'enemy' || !m.isMonster || m.state === 'dead' || m.hp <= 0) continue;
      const d = Math.hypot(m.x - unit.x, m.y - unit.y);
      if (d > searchRadius) continue;
      // 非远程近战单位避免隔墙硬撞未出击的巡逻怪
      if (!isRanged && !m.alerted && d > 1.8 && this._hasWallBetween(unit.x, unit.y, m.x, m.y)) {
        continue;
      }
      const prioBonus = m.alerted ? -0.9 : 0;
      const bossBonus = unit.isHero && m.isBoss ? -0.5 : 0;
      const score = d + prioBonus + bossBonus;
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }

  _updateMonsterUnit(m, dt) {
    this._tickUnitTimers(m, dt);
    if (m.stunTimer > 0) {
      m.state = 'idle';
      m._vx = 0;
      m._vy = 0;
      return;
    }

    const { speedMult, atkSpeedMult, dmgMult } = this._getUnitCombatMultipliers(m);
    if (m.attackTimer > 0) {
      m.attackTimer = Math.max(0, m.attackTimer - dt * atkSpeedMult);
    }

    // 搜寻最近存活的我方入侵单位（侦察准备期内不索敌不出击）
    let target = null;
    let bestDist = Infinity;
    if (this.battleStarted) {
      for (let j = 0; j < this.troops.length; j++) {
        const cand = this.troops[j];
        if (cand.team !== 'ally' || cand.state === 'dead' || cand.hp <= 0) continue;
        const d = Math.hypot(cand.x - m.x, cand.y - m.y);
        if (d < bestDist) {
          bestDist = d;
          target = cand;
        }
      }

      // 进入警戒圈 / 基地受袭 / 自身受伤即刻拉响警报主动迎战！
      if (!m.alerted && target && (bestDist <= m.aggroRange || this._baseUnderAttack || m.hp < m.maxHp)) {
        m.alerted = true;
        this._addFloatingText(
          m.x,
          m.y - 0.55,
          m.isBoss && m.monsterId === 'boss_mech' ? '熔核首领迎战！' : '警戒拦截！',
          m.isBoss ? '#f43f5e' : '#fb923c',
          0.95
        );
      }
    }

    // 侦察期、未警戒或暂无入侵者：绕出生点柔和巡逻
    if (!this.battleStarted || !m.alerted || !target) {
      m.targetId = null;
      m.state = 'move';
      m.patrolAngle += dt * (m.isBoss ? 0.55 : 0.9);
      const orbitR = m.isBoss ? 0.35 : 0.48;
      const destX = clamp(m.homeX + Math.cos(m.patrolAngle) * orbitR, 0.5, GRID_SIZE - 0.5);
      const destY = clamp(m.homeY + Math.sin(m.patrolAngle) * orbitR, 0.5, GRID_SIZE - 0.5);
      const dx = destX - m.x;
      const dy = destY - m.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.02) {
        const patrolSpd = 0.55;
        const step = Math.min(dist, patrolSpd * dt);
        m.x += (dx / dist) * step;
        m.y += (dy / dist) * step;
        m.facing = Math.atan2(dy, dx);
        m.walkPhase += dt * patrolSpd * 3.8;
      }
      m._vx = 0;
      m._vy = 0;
      return;
    }

    m.targetId = target.id;
    m.facing = Math.atan2(target.y - m.y, target.x - m.x);

    const engageRange = m._range + target.radius + m.radius * 0.4;
    if (bestDist <= engageRange) {
      m.state = 'attack';
      m._vx = 0;
      m._vy = 0;
      // v17 BOSS 重击前 0.9s 展开地面醒目红圈预警！
      if (m.isBoss && m._splash > 0 && m.attackTimer > 0 && m.attackTimer <= 0.92) {
        m._slamTelegraph = {
          active: true,
          x: target.x,
          y: target.y,
          radius: m._splash,
          progress: clamp(1 - m.attackTimer / 0.92, 0, 1),
        };
      } else {
        m._slamTelegraph = null;
      }
      if (m.attackTimer <= 0) {
        m._slamTelegraph = null;
        m.attackTimer = m._attackInterval;
        m.attackAnim = 1.0;
        const dmg = m._damagePerHit * dmgMult;
        if (m.isBoss && m._splash > 0) {
          const rSq = m._splash * m._splash;
          for (const ally of this.troops) {
            if (ally.team !== 'ally' || ally.state === 'dead' || ally.hp <= 0) continue;
            const dSq = (ally.x - target.x) ** 2 + (ally.y - target.y) ** 2;
            if (dSq <= rSq) {
              this._damageTroop(ally, dmg, m);
            }
          }
          this._addEffect('explosion', target.x, target.y, '#fb923c', 0.46, m._splash * 1.15);
          this._pushSfx('explosion', 0.14);
        } else {
          this._damageTroop(target, dmg, m);
          this._addEffect('hit', target.x, target.y, m.color || '#ef4444', 0.25, 0.4);
        }
      }
    } else {
      m._slamTelegraph = null;
      m.state = 'move';
      const effSpeed = m._speed * speedMult;
      const step = Math.min(bestDist - m._range * 0.6, effSpeed * dt);
      if (step > 0 && bestDist > 1e-4) {
        const ux = (target.x - m.x) / bestDist;
        const uy = (target.y - m.y) / bestDist;
        m._vx = ux * effSpeed;
        m._vy = uy * effSpeed;
        m.x = clamp(m.x + ux * step, -0.6, GRID_SIZE + 0.6);
        m.y = clamp(m.y + uy * step, -0.6, GRID_SIZE + 0.6);
        m.walkPhase += dt * effSpeed * 4.2;
      }
    }
  }

  _tryUnitAttackMonster(troop, monster, dmgMult) {
    if (troop.attackTimer > 0) return;

    troop.attackTimer = troop._attackInterval;
    troop.attackAnim = 1.0;

    if (troop._hasRapidfire && troop.rapidfireStacks < 8) {
      troop.rapidfireStacks += 1;
    }
    if (troop.isHero) {
      this._gainMana(troop, 12);
    }

    const dmg = troop._damagePerHit * dmgMult;
    troop._attackCount = (troop._attackCount || 0) + 1;

    if (
      troop.isHero &&
      this._hackMods.chainEveryHits > 0 &&
      troop._attackCount % this._hackMods.chainEveryHits === 0
    ) {
      this._chainBuildingLightning(
        troop,
        monster,
        dmg * (this._hackMods.chainDmgPct || 0.65),
        this._hackMods.chainBounces || 3
      );
      this._pushSfx('lightning', 0.08);
    }

    if (troop.isHero && troop.heroId === 'zeri' && troop.overchargeTimer > 0) {
      this._chainBuildingLightning(troop, monster, dmg * 0.5, 3);
    }

    if (troop._range >= 1.5) {
      const dist = Math.hypot(monster.x - troop.x, monster.y - troop.y);
      const duration = clamp(dist / 15, 0.08, 0.32);
      const kind =
        troop.isHero && troop.heroId === 'vayne'
          ? 'laser'
          : troop.isHero && troop.heroId === 'zeri'
            ? 'wizard'
            : troop.isHero && troop.heroId === 'jinx'
              ? 'cannon'
              : 'arrow';
      this.projectiles.push({
        id: this._uid('pr'),
        kind,
        x: troop.x,
        y: troop.y,
        startX: troop.x,
        startY: troop.y,
        targetX: monster.x,
        targetY: monster.y,
        progress: 0,
        duration,
        arcHeight: kind === 'laser' ? 0.12 : 0.42,
        splash: 0,
        damage: dmg,
        targetId: monster.id,
        color: troop.isHero ? troop.color : '#22d3ee',
        _fromTroop: true,
        _targetIsUnit: true,
        _attackerId: troop.id,
      });
      this._pushSfx(kind === 'laser' ? 'laser' : kind === 'wizard' ? 'lightning' : 'arrow', 0.09);
      return;
    }

    this._damageTroop(monster, dmg, troop);
    const hitColor = troop.isHero ? troop.color : '#38bdf8';
    this._addEffect('hit', monster.x, monster.y, hitColor, 0.25, 0.4);
  }

  _updateTroops(dt) {
    const troops = this.troops;
    for (let i = 0; i < troops.length; i++) {
      const t = troops[i];
      if (t.state === 'dead' || t.hp <= 0) continue;

      // 敌方守城怪物独立巡逻与迎战拦截逻辑
      if (this.isBaseAssault && t.team === 'enemy' && t.isMonster) {
        this._updateMonsterUnit(t, dt);
        continue;
      }

      // v17 家园守城：驻守英雄主动巡逻迎敌、满怒手点优先/2.5s自动兜底放大招！
      if (this.mode === 'defense' && t.isDefenderHero) {
        this._updateDefenseHeroUnit(t, dt);
        continue;
      }

      // v17 家园守城：敌军接近驻守英雄时主动还击，不无脑绕过
      if (this.mode === 'defense' && t.team === 'enemy') {
        const nearestHero = this._findNearestDefenderHero(t, 2.2);
        if (nearestHero && t.troopId !== 'wallbreaker') {
          this._tickUnitTimers(t, dt);
          if (t.stunTimer > 0) { t._vx = 0; t._vy = 0; continue; }
          const { speedMult, atkSpeedMult, dmgMult } = this._getUnitCombatMultipliers(t);
          if (t.attackTimer > 0) t.attackTimer = Math.max(0, t.attackTimer - dt * atkSpeedMult);
          const hd = Math.hypot(nearestHero.x - t.x, nearestHero.y - t.y);
          t.facing = Math.atan2(nearestHero.y - t.y, nearestHero.x - t.x);
          if (hd <= t._range + nearestHero.radius + 0.22) {
            t.state = 'attack';
            t._vx = 0;
            t._vy = 0;
            if (t.attackTimer <= 0) {
              t.attackTimer = t._attackInterval;
              t.attackAnim = 1.0;
              this._damageTroop(nearestHero, t._damagePerHit * dmgMult, t);
              this._addEffect('hit', nearestHero.x, nearestHero.y, '#fb7185', 0.22, 0.35);
            }
            continue;
          }
          t.state = 'move';
          const step = Math.min(hd, t._speed * speedMult * dt);
          if (hd > 1e-4) {
            t.x += ((nearestHero.x - t.x) / hd) * step;
            t.y += ((nearestHero.y - t.y) / hd) * step;
            t.walkPhase += dt * t._speed * speedMult * 4.2;
          }
          continue;
        }
      }

      this._tickUnitTimers(t, dt);
      if (t.state === 'move' && t._repathTimer > 0) t._repathTimer -= dt;

      if (t.stunTimer > 0) {
        t._vx = 0;
        t._vy = 0;
        continue;
      }

      const { speedMult, atkSpeedMult, dmgMult } = this._getUnitCombatMultipliers(t);
      if (t.attackTimer > 0) {
        t.attackTimer = Math.max(0, t.attackTimer - dt * atkSpeedMult);
      }

      // 英雄在战场中缓慢自然充能 + 黑客协议量子回能回路（manaPerSec / healPerSec）
      if (t.isHero && t.maxMana > 0) {
        const extraMana = this.isBaseAssault ? this._hackMods.manaPerSec : 0;
        this._gainMana(t, (2.2 + extraMana) * dt);
        if (this.isBaseAssault && this._hackMods.healPerSec > 0 && t.hp < t.maxHp) {
          t.hp = Math.min(t.maxHp, t.hp + this._hackMods.healPerSec * dt);
          t.healFlash = 0.22;
        }
      }

      // 4.0 我方英雄与部队双向索敌：遇到拦截的敌方守城怪物主动清怪或反击！
      if (this.isBaseAssault && t.team === 'ally') {
        const mTarget = this._selectEnemyMonsterTarget(t);
        if (mTarget) {
          const mDist = Math.hypot(mTarget.x - t.x, mTarget.y - t.y);
          t.facing = Math.atan2(mTarget.y - t.y, mTarget.x - t.x);
          t.targetId = mTarget.id;

          if (t.isHero && t.maxMana > 0 && t.mana >= t.maxMana && mDist <= Math.max(t._range + 1.5, 3.2)) {
            this._castHeroUltimate(t, mTarget, null, dmgMult);
            continue;
          }

          const engageDist = t._range + mTarget.radius + 0.18;
          if (mDist <= engageDist) {
            t.state = 'attack';
            t._vx = 0;
            t._vy = 0;
            this._tryUnitAttackMonster(t, mTarget, dmgMult);
            continue;
          }

          if (t._range < 1.5 && this._hasWallBetween(t.x, t.y, mTarget.x, mTarget.y)) {
            // 若守城怪隔在城墙后方，继续按正常建筑/破墙逻辑推进，待其跃墙迎敌再接战
          } else {
            t.state = 'move';
            const effSpeed = t._speed * speedMult;
            const step = Math.min(mDist - t._range * 0.6, effSpeed * dt);
            if (step > 0 && mDist > 1e-4) {
              const ux = (mTarget.x - t.x) / mDist;
              const uy = (mTarget.y - t.y) / mDist;
              t._vx = ux * effSpeed;
              t._vy = uy * effSpeed;
              t.x += ux * step;
              t.y += uy * step;
              t.walkPhase += dt * effSpeed * 4.2;
            }
            continue;
          }
        }
      }

      // 确认主目标并分配分散站位点（近战绕建筑四周站开，远程拉成扇形站开）
      let primary = t._primaryTargetId ? this._buildingById.get(t._primaryTargetId) : null;
      if (!primary || primary.destroyed) {
        primary = this._selectPrimaryTarget(t);
        t._primaryTargetId = primary ? primary.id : null;
        t._wallTargetId = null;
        t._path = null;
        t._pathIdx = 0;
        t._repathTimer = 0;
        if (primary) {
          const anchor = this._computeAttackAnchor(t, primary);
          t._attackAnchorX = anchor.x;
          t._attackAnchorY = anchor.y;
        } else {
          t._attackAnchorX = null;
          t._attackAnchorY = null;
        }
      }

      if (!primary) {
        t.state = 'move';
        t.targetId = null;
        t._vx = 0;
        t._vy = 0;
        continue;
      }

      if (!Number.isFinite(t._attackAnchorX) || !Number.isFinite(t._attackAnchorY)) {
        const anchor = this._computeAttackAnchor(t, primary);
        t._attackAnchorX = anchor.x;
        t._attackAnchorY = anchor.y;
      }

      const isRanged = t._range >= 1.5;
      const isWallbreaker = !t.isHero && t.troopId === 'wallbreaker';
      const primaryEdge = closestPointOnBuilding(t.x, t.y, primary);
      const anchorDist = Math.hypot(t._attackAnchorX - t.x, t._attackAnchorY - t.y);
      if (primaryEdge.dist <= t._range + 0.22) {
        t._inRangeWait = (t._inRangeWait || 0) + dt;
      } else {
        t._inRangeWait = 0;
      }

      // 英雄满蓝在有效施法距离内即刻放大招！
      if (t.isHero && t.maxMana > 0 && t.mana >= t.maxMana && primaryEdge.dist <= Math.max(t._range + 1.4, 3.2)) {
        t.facing = Math.atan2(primaryEdge.y - t.y, primaryEdge.x - t.x);
        this._castHeroUltimate(t, null, primary, dmgMult);
        continue;
      }

      // 情况 1：远程单位走到专属扇形弧线站位再站定齐射（防止挤在同一点开枪，超过 0.55s 自动就地开火防抖动）
      if (isRanged && primaryEdge.dist <= t._range && (anchorDist <= 0.62 || t._inRangeWait >= 0.55)) {
        t.state = 'attack';
        t.targetId = primary.id;
        t._wallTargetId = null;
        t.facing = Math.atan2(primary.cy - t.y, primary.cx - t.x);
        t._vx = 0;
        t._vy = 0;
        this._tryTroopAttack(t, primary, dmgMult);
        continue;
      }

      // 情况 2：近战/炸弹人绕到建筑专属贴边空位再开砍（绝不几个人叠在同一点，被挤满时 0.55s 自动就近切入）
      if (
        !isRanged &&
        primaryEdge.dist <= t._range + 0.18 &&
        (anchorDist <= 0.65 || t._inRangeWait >= 0.55) &&
        (primary.isWall || !this._hasWallBetween(t.x, t.y, primaryEdge.x, primaryEdge.y))
      ) {
        t.state = 'attack';
        t.targetId = primary.id;
        t._wallTargetId = null;
        t.facing = Math.atan2(primary.cy - t.y, primary.cx - t.x);
        t._vx = 0;
        t._vy = 0;
        this._tryTroopAttack(t, primary, dmgMult);
        continue;
      }

      let wallTarget = t._wallTargetId ? this._buildingById.get(t._wallTargetId) : null;
      if (wallTarget && (wallTarget.destroyed || t._pathVersion !== this._layoutVersion)) {
        wallTarget = null;
        t._wallTargetId = null;
      }

      if (!t._path || t._pathVersion !== this._layoutVersion || t._repathTimer <= 0) {
        t._path = this._computePathToBuilding(t.x, t.y, primary);
        t._pathIdx = 0;
        t._pathVersion = this._layoutVersion;
        t._repathTimer = 0.65 + (i % 5) * 0.08;
        wallTarget = null;
        t._wallTargetId = null;
      }

      let moveTargetX = t._attackAnchorX ?? primaryEdge.x;
      let moveTargetY = t._attackAnchorY ?? primaryEdge.y;
      let blockingWall = wallTarget;

      if (t._path && t._path.length > 0) {
        while (t._pathIdx < t._path.length) {
          const wp = t._path[t._pathIdx];
          if (wp.wallId && wp.wallId !== primary.id) {
            const wObj = this._buildingById.get(wp.wallId);
            if (wObj && !wObj.destroyed) {
              blockingWall = wObj;
              t._wallTargetId = wObj.id;
              break;
            }
          }
          const distWp = Math.hypot(wp.x - t.x, wp.y - t.y);
          if (distWp <= 0.36 && t._pathIdx < t._path.length - 1) {
            t._pathIdx += 1;
          } else {
            break;
          }
        }

        if (blockingWall) {
          const wallEdge = closestPointOnBuilding(t.x, t.y, blockingWall);
          const engageDist = isRanged ? 0.72 : t._range + 0.14;
          if (wallEdge.dist <= engageDist) {
            t.state = 'attack';
            t.targetId = blockingWall.id;
            t.facing = Math.atan2(wallEdge.y - t.y, wallEdge.x - t.x);
            t._vx = 0;
            t._vy = 0;
            this._tryTroopAttack(t, blockingWall, dmgMult);
            continue;
          }
          moveTargetX = wallEdge.x;
          moveTargetY = wallEdge.y;
        } else if (t._pathIdx < t._path.length - 1) {
          const wp = t._path[t._pathIdx];
          moveTargetX = wp.x;
          moveTargetY = wp.y;
        } else {
          moveTargetX = t._attackAnchorX ?? primaryEdge.x;
          moveTargetY = t._attackAnchorY ?? primaryEdge.y;
        }
      }

      if (isWallbreaker && primary.isWall && primaryEdge.dist <= t._range + 0.22) {
        t.state = 'attack';
        t.targetId = primary.id;
        t.facing = Math.atan2(primaryEdge.y - t.y, primaryEdge.x - t.x);
        this._tryTroopAttack(t, primary, dmgMult);
        continue;
      }

      const dx = moveTargetX - t.x;
      const dy = moveTargetY - t.y;
      const dist = Math.hypot(dx, dy);
      t.state = 'move';
      t.targetId = blockingWall ? blockingWall.id : primary.id;

      if (dist > 1e-4) {
        const effSpeed = t._speed * speedMult;
        const step = Math.min(dist, effSpeed * dt);
        const ux = dx / dist;
        const uy = dy / dist;
        t._vx = ux * effSpeed;
        t._vy = uy * effSpeed;
        t.x += ux * step;
        t.y += uy * step;
        t.facing = Math.atan2(uy, ux);
        t.walkPhase += dt * effSpeed * 4.2;
      } else {
        t._vx = 0;
        t._vy = 0;
      }
    }

    this._applySeparationAndWallBounds(dt);
  }

  _applySeparationAndWallBounds(dt) {
    const troops = this.troops;
    const n = troops.length;
    if (n === 0) return;

    for (let i = 0; i < n; i++) {
      const a = troops[i];
      if (a.state === 'dead' || a.hp <= 0) continue;

      let pushX = 0;
      let pushY = 0;
      for (let j = i + 1; j < n; j++) {
        const b = troops[j];
        if (b.state === 'dead' || b.hp <= 0) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const minDist = (a.radius + b.radius) * 1.66;
        const dSq = dx * dx + dy * dy;
        if (dSq >= minDist * minDist) continue;

        let nx = 1;
        let ny = 0;
        let overlap = minDist;
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          nx = dx / d;
          ny = dy / d;
          overlap = minDist - d;
        } else {
          const ang = ((i * 73 + j * 37) % 360) * (Math.PI / 180);
          nx = Math.cos(ang);
          ny = Math.sin(ang);
          overlap = minDist * 0.5;
        }

        const strength = a.state === 'attack' && b.state === 'attack' ? 5.2 : 6.8;
        const force = Math.min(overlap * strength * dt, 0.18);
        pushX += nx * force;
        pushY += ny * force;
        b.x -= nx * force;
        b.y -= ny * force;
      }

      a.x += pushX;
      a.y += pushY;
    }

    const W = this._gridW;
    const pad = this._gridPad;
    for (let i = 0; i < n; i++) {
      const t = troops[i];
      if (t.state === 'dead' || t.hp <= 0) continue;
      // 城堡守城怪物可自由越过自家城墙出击拦截入侵者，但绝不能站进实体建筑内部导致 BOSS 穿模压储金罐！
      if (t.isMonster) {
        const mr = (t.isBoss ? 0.52 : 0.34);
        for (const b of this.buildings) {
          if (b.destroyed || b.isWall) continue;
          const nx = clamp(t.x, b.x, b.x + b.size);
          const ny = clamp(t.y, b.y, b.y + b.size);
          const dx = t.x - nx;
          const dy = t.y - ny;
          const dSq = dx * dx + dy * dy;
          if (dSq < mr * mr) {
            if (dSq > 1e-6) {
              const d = Math.sqrt(dSq);
              const push = mr - d;
              t.x += (dx / d) * push;
              t.y += (dy / d) * push;
            } else {
              const lp = t.x - b.x;
              const rp = b.x + b.size - t.x;
              const tp = t.y - b.y;
              const bp = b.y + b.size - t.y;
              const mp = Math.min(lp, rp, tp, bp);
              if (mp === lp) t.x = b.x - mr;
              else if (mp === rp) t.x = b.x + b.size + mr;
              else if (mp === tp) t.y = b.y - mr;
              else t.y = b.y + b.size + mr;
            }
          }
        }
        t.x = clamp(t.x, -0.6, GRID_SIZE + 0.6);
        t.y = clamp(t.y, -0.6, GRID_SIZE + 0.6);
        continue;
      }

      const cx = Math.floor(t.x) + pad;
      const cy = Math.floor(t.y) + pad;
      const r = t.radius * 0.85;

      for (let oy = -1; oy <= 1; oy++) {
        const gy = cy + oy;
        if (gy < 0 || gy >= W) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const gx = cx + ox;
          if (gx < 0 || gx >= W) continue;
          const wallIdx = this._wallCellMap[gy * W + gx];
          if (wallIdx === -1) continue;
          const w = this.buildings[wallIdx];
          if (!w || w.destroyed) continue;

          const nearestX = clamp(t.x, w.x, w.x + 1);
          const nearestY = clamp(t.y, w.y, w.y + 1);
          const dx = t.x - nearestX;
          const dy = t.y - nearestY;
          const dSq = dx * dx + dy * dy;
          if (dSq < r * r) {
            if (dSq > 1e-6) {
              const d = Math.sqrt(dSq);
              const push = r - d;
              t.x += (dx / d) * push;
              t.y += (dy / d) * push;
            } else {
              const leftPen = t.x - w.x;
              const rightPen = w.x + 1 - t.x;
              const topPen = t.y - w.y;
              const botPen = w.y + 1 - t.y;
              const minPen = Math.min(leftPen, rightPen, topPen, botPen);
              if (minPen === leftPen) t.x = w.x - r;
              else if (minPen === rightPen) t.x = w.x + 1 + r;
              else if (minPen === topPen) t.y = w.y - r;
              else t.y = w.y + 1 + r;
            }
          }
        }
      }

      t.x = clamp(t.x, -0.82, GRID_SIZE + 0.82);
      t.y = clamp(t.y, -0.82, GRID_SIZE + 0.82);
    }
  }

  _tryTroopAttack(troop, target, dmgMult) {
    if (troop.attackTimer > 0) return;

    if (!troop.isHero && troop.troopId === 'wallbreaker') {
      this._detonateWallbreaker(troop, target, dmgMult);
      return;
    }

    troop.attackTimer = troop._attackInterval;
    troop.attackAnim = 1.0;

    if (troop._hasRapidfire && troop.rapidfireStacks < (troop._rapidfireMaxStacks || 8)) {
      troop.rapidfireStacks += 1;
    }
    if (troop.isHero) {
      this._gainMana(troop, 12);
    }

    let dmg = troop._damagePerHit * dmgMult;
    if (troop.critChance > 0 && Math.random() < troop.critChance) {
      dmg *= 1.55;
    }
    if (!troop.isHero && troop.troopId === 'goblin' && target.isResource) {
      dmg *= troop._resourceMultiplier;
    } else if (target.isWall && troop._wallMultiplier > 1) {
      dmg *= troop._wallMultiplier;
    }

    // 黑客协议：高压电弧矩阵 —— 英雄每第 N 次攻击触发多目标连锁闪电
    troop._attackCount = (troop._attackCount || 0) + 1;
    if (
      troop.isHero &&
      this._hackMods.chainEveryHits > 0 &&
      troop._attackCount % this._hackMods.chainEveryHits === 0
    ) {
      this._chainBuildingLightning(
        troop,
        target,
        dmg * (this._hackMods.chainDmgPct || 0.65),
        this._hackMods.chainBounces || 3
      );
      this._pushSfx('lightning', 0.08);
    }

    // 泽丽超频普攻连锁闪电
    if (troop.isHero && troop.heroId === 'zeri' && troop.overchargeTimer > 0) {
      this._chainBuildingLightning(troop, target, dmg * 0.5, 3);
    }

    // 远程兵/远程英雄发射弹道
    if (troop._range >= 1.5) {
      const dist = Math.hypot(target.cx - troop.x, target.cy - troop.y);
      const duration = clamp(dist / 15, 0.08, 0.32);
      const kind =
        troop.isHero && troop.heroId === 'vayne'
          ? 'laser'
          : troop.isHero && troop.heroId === 'zeri'
            ? 'wizard'
            : troop.isHero && troop.heroId === 'jinx'
              ? 'cannon'
              : 'arrow';
      this.projectiles.push({
        id: this._uid('pr'),
        kind,
        x: troop.x,
        y: troop.y,
        startX: troop.x,
        startY: troop.y,
        targetX: target.cx,
        targetY: target.cy,
        progress: 0,
        duration,
        arcHeight: kind === 'laser' ? 0.12 : 0.45,
        splash: troop._rapidfireSplash ? 1.55 : 0,
        damage: dmg,
        targetId: target.id,
        color: troop.isHero ? troop.color : '#22d3ee',
        _fromTroop: true,
        _attackerId: troop.id,
      });
      this._pushSfx(kind === 'laser' ? 'laser' : kind === 'wizard' ? 'lightning' : 'arrow', 0.09);
      return;
    }

    // 近战直接命中
    this._damageBuilding(target, dmg, troop);
    const edge = closestPointOnBuilding(troop.x, troop.y, target);
    const hitColor = troop.isHero ? troop.color : troop.troopId === 'goblin' ? '#4ade80' : '#38bdf8';
    this._addEffect('hit', edge.x, edge.y, hitColor, 0.25, 0.38);
  }

  _detonateWallbreaker(troop, target, dmgMult) {
    const bx = target ? (troop.x + target.cx) * 0.5 : troop.x;
    const by = target ? (troop.y + target.cy) * 0.5 : troop.y;
    const splashRadius = Math.max(1.2, troop._splash || 1.5);
    const baseBurst = Math.max(troop._damagePerHit, troop._dps) * dmgMult;

    let brokeWall = false;
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.destroyed) continue;
      const dist = closestPointOnBuilding(bx, by, b).dist;
      if (dist > splashRadius) continue;

      const mult = b.isWall ? troop._wallMultiplier : 1.0;
      const wasAlive = !b.destroyed;
      this._damageBuilding(b, baseBurst * mult, troop);
      if (b.isWall && wasAlive && b.destroyed) {
        brokeWall = true;
      }
    }

    troop.hp = 0;
    troop.state = 'dead';
    this._addEffect('explosion', bx, by, '#fb923c', 0.55, splashRadius);
    this._pushSfx('explosion', 0.06);
    if (brokeWall) {
      this._addEffect('wallBreak', bx, by, '#22d3ee', 0.6, 1.3);
      this._pushSfx('wallBreak', 0.06);
    }
  }

  _summonSoulkillerClone(sx, sy, sourceHero = null) {
    if (!this.isBaseAssault) return;
    if (getTraitTierLevel(this.activeTraits, 'soulkiller') <= 0) return;
    // 必须要求我方佛耶戈本体已真正部署上阵（不能人还在底栏手牌就凭空招残影）
    if (!this._deployedHeroIds?.has('viego')) return;
    const activeClones = this.troops.filter((u) => u.team === 'ally' && u.isClone && u.hp > 0);
    if (activeClones.length >= 3) return;
    const viego =
      (sourceHero && sourceHero.heroId === 'viego' ? sourceHero : null) ||
      this.troops.find((u) => u.team === 'ally' && u.isHero && u.heroId === 'viego' && !u.isClone && u.hp > 0);
    const star = viego ? viego.star : 1;
    const clone = this._spawnHeroEntity({
      uid: `soul_${this._nextUid}`,
      heroId: 'viego',
      star,
      gx: clamp(sx, 0.4, GRID_SIZE - 0.4),
      gy: clamp(sy, 0.4, GRID_SIZE - 0.4),
      team: 'ally',
      traitsList: this.activeTraits,
      isCyberBossFinal: false,
      isClone: true,
      cloneScale: 0.55,
    });
    clone.name = '全息残影';
    clone.color = '#22d3ee';
    this._addEffect('heroDeploy', clone.x, clone.y, '#10b981', 0.55, 1.1);
    this._addFloatingText(clone.x, clone.y - 0.5, '噬魂残影助战！', '#10b981', 1.0);
    this._pushSfx('skillCast', 0.08);
  }

  _damageBuilding(b, rawDamage, attacker = null) {
    if (!b || b.destroyed || rawDamage <= 0 || !Number.isFinite(b.cx) || !Number.isFinite(b.cy)) return;

    const shredMult = (b.armorShredTimer || 0) > 0 ? 1.32 : 1.0;
    let dmg = Math.max(1, rawDamage * shredMult);
    // v17 纳米急修能量护盾优先吸收伤害
    if ((b.shield || 0) > 0 && (b.shieldTimer || 0) > 0) {
      const absorb = Math.min(b.shield, dmg);
      b.shield -= absorb;
      dmg -= absorb;
      if (dmg <= 0) {
        b.hitFlash = 0.55;
        return;
      }
    }
    b.hp = Math.max(0, b.hp - dmg);
    b.hitFlash = 1.0;
    if (this.isBaseAssault) {
      this._baseUnderAttack = true;
    }

    // 英雄全能吸血
    if (attacker && attacker.isHero && attacker.omnivamp > 0 && attacker.hp > 0 && attacker.hp < attacker.maxHp) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + dmg * attacker.omnivamp);
      attacker.healFlash = 0.28;
    }

    // 进攻 / 黑客模式下，按损毁比例实时掠夺（叠加黑客掠夺倍率）
    if (this.isBaseAssault && (b._initialLootGold > 0 || b._initialLootElixir > 0)) {
      const frac = b.hp <= 0 ? 1 : clamp(1 - b.hp / b.maxHp, 0, 1);
      const goldMult = this._hackMods.goldLootMult || 1;
      const elixirMult = this._hackMods.elixirLootMult || 1;

      if (b._initialLootGold > 0) {
        const targetLooted = b.hp <= 0 ? b._initialLootGold : Math.round(b._initialLootGold * frac);
        const dg = targetLooted - b._lootedGoldSoFar;
        if (dg > 0) {
          b._lootedGoldSoFar += dg;
          b.lootGold = Math.max(0, b._initialLootGold - b._lootedGoldSoFar);
          const gained = Math.round(dg * goldMult);
          this.lootedGold += gained;
          b._pendingGoldText += gained;
          if (b._lootTextTimer <= 0) b._lootTextTimer = 0.28;
          this._addEffect('loot', b.cx, b.cy, '#fbbf24', 0.45, 0.55);
          if (!this.lootBursts) this.lootBursts = [];
          this.lootBursts.push({ id: this._uid('lb'), kind: 'gold', x: b.cx, y: b.cy, amount: gained });
          if (this.lootBursts.length > 24) this.lootBursts.shift();
        }
      }

      if (b._initialLootElixir > 0) {
        const targetLooted =
          b.hp <= 0 ? b._initialLootElixir : Math.round(b._initialLootElixir * frac);
        const de = targetLooted - b._lootedElixirSoFar;
        if (de > 0) {
          b._lootedElixirSoFar += de;
          b.lootElixir = Math.max(0, b._initialLootElixir - b._lootedElixirSoFar);
          const gained = Math.round(de * elixirMult);
          this.lootedElixir += gained;
          b._pendingElixirText += gained;
          if (b._lootTextTimer <= 0) b._lootTextTimer = 0.28;
          this._addEffect('loot', b.cx, b.cy, '#e879f9', 0.45, 0.55);
          if (!this.lootBursts) this.lootBursts = [];
          this.lootBursts.push({ id: this._uid('lb'), kind: 'elixir', x: b.cx, y: b.cy, amount: gained });
          if (this.lootBursts.length > 24) this.lootBursts.shift();
        }
      }
    }

    if (b.hp <= 0) {
      b.destroyed = true;
      this._flushBuildingLootText(b);
      this._rebuildSpatialGrid();

      if (b.isWall) {
        this._addEffect('wallBreak', b.cx, b.cy, '#22d3ee', 0.5, 0.9);
        this._pushSfx('wallBreak', 0.07);
      } else {
        const isTH = b.type === 'townhall';
        this._addEffect('destroy', b.cx, b.cy, isTH ? '#f43f5e' : '#fbbf24', isTH ? 0.85 : 0.65, b.size * 0.8);
        this._addEffect('explosion', b.cx, b.cy, '#fb7185', 0.55, b.size * 0.7);
        this._pushSfx('explosion', 0.06);
        if (isTH && this.isBaseAssault) {
          this._addFloatingText(b.cx, b.cy - 0.6, '大本营摧毁！', '#fbbf24', 1.3);
        }
        // 执事（2）：摧毁非墙建筑收集「赛博情报」换取额外战利品金币与圣水
        if (this.isBaseAssault && getTraitTierLevel(this.activeTraits, 'cypher') > 0) {
          this._cypherIntelCount += 1;
          const intelGold = 55 + this.thLevel * 20;
          const intelElixir = 45 + this.thLevel * 18;
          this.lootedGold += intelGold;
          this.lootedElixir += intelElixir;
          this._addFloatingText(b.cx, b.cy - 0.35, `情报 +${intelGold}金`, '#10b981', 0.92);
        }
        // 噬魂者（1）：摧毁敌方防御塔时原地召唤 55% 战力青蓝全息残影！
        if (this.isBaseAssault && b.isDefense) {
          this._summonSoulkillerClone(b.cx, b.cy, attacker);
        }
        // 黑客协议：暗网虫群 —— 摧毁非墙建筑爆出数据窃贼继续冲锋！
        if (this.isBaseAssault && this._hackMods.spawnGoblinOnDestroy > 0) {
          const spawnCnt = this._hackMods.spawnGoblinOnDestroy;
          const troopKind = TROOPS[this._hackMods.spawnOnDestroyTroop] ? this._hackMods.spawnOnDestroyTroop : 'goblin';
          for (let s = 0; s < spawnCnt; s++) {
            const ang = s * 2.2 + 0.5;
            this._spawnTroopEntity(
              troopKind,
              clamp(b.cx + Math.cos(ang) * 0.4, 0.2, GRID_SIZE - 0.2),
              clamp(b.cy + Math.sin(ang) * 0.4, 0.2, GRID_SIZE - 0.2),
              this.troopLevels[troopKind] || 1,
              'ally'
            );
          }
          this._addFloatingText(b.cx, b.cy - 0.2, `暗网虫群 +${spawnCnt}`, '#a3e635', 0.9);
        }
      }
    }
  }

  _updateDefenses(dt) {
    const troops = this.troops;
    if (troops.length === 0) return;
    const targetTeam = this.mode === 'defense' ? 'enemy' : 'ally';

    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.destroyed || !b.isDefense || b.damage <= 0 || b.range <= 0) continue;
      if (b.stunTimer > 0) continue;

      if (b.slowTimer > 0) b.slowTimer = Math.max(0, b.slowTimer - dt);
      if (b.armorShredTimer > 0) b.armorShredTimer = Math.max(0, b.armorShredTimer - dt);
      if (b.cooldown > 0) {
        const slowFactor = b.slowTimer > 0 ? 0.65 : 1.0;
        const ocFactor = this.mode === 'defense' && this.overclockTimer > 0 ? 1.55 : 1.0;
        b.cooldown = Math.max(0, b.cooldown - dt * slowFactor * ocFactor);
      }

      let target = null;
      if (b._targetTroopId) {
        for (let j = 0; j < troops.length; j++) {
          const cand = troops[j];
          if (cand.id === b._targetTroopId && cand.team === targetTeam && cand.state !== 'dead' && cand.hp > 0) {
            const d = Math.hypot(cand.x - b.cx, cand.y - b.cy);
            if (d <= b.range && d >= b.minRange) {
              target = cand;
            }
            break;
          }
        }
      }

      if (!target) {
        let bestDist = Infinity;
        for (let j = 0; j < troops.length; j++) {
          const cand = troops[j];
          if (cand.team !== targetTeam || cand.state === 'dead' || cand.hp <= 0) continue;
          const d = Math.hypot(cand.x - b.cx, cand.y - b.cy);
          if (d <= b.range && d >= b.minRange && d < bestDist) {
            bestDist = d;
            target = cand;
          }
        }
        b._targetTroopId = target ? target.id : null;
      }

      if (!target) continue;

      b.angle = Math.atan2(target.y - b.cy, target.x - b.cx);

      if (b.cooldown <= 0) {
        this._fireDefense(b, target);
      }
    }
  }

  _fireDefense(b, target) {
    const fireRate = Math.max(0.1, b.fireRate || 1);
    b.cooldown = 1 / fireRate;
    b.recoil = 1.0;
    b.muzzleFlash = 1.0;

    const shotDamage = b.damage;
    const dist = Math.hypot(target.x - b.cx, target.y - b.cy);

    let kind = 'cannon';
    let duration = clamp(dist / 11.5, 0.14, 0.55);
    let arcHeight = 0.35;
    let splash = b.splash || 0;
    let tx = target.x;
    let ty = target.y;

    if (b.type === 'cannon') {
      kind = 'cannon';
      duration = clamp(dist / 11.5, 0.14, 0.5);
      arcHeight = 0.35;
      this._pushSfx('cannon', 0.08);
    } else if (b.type === 'archertower') {
      kind = 'arrow';
      duration = clamp(dist / 16.0, 0.1, 0.42);
      arcHeight = 0.55;
      this._pushSfx('arrow', 0.07);
    } else if (b.type === 'mortar') {
      kind = 'mortar';
      duration = clamp(0.75 + dist * 0.045, 0.85, 1.3);
      arcHeight = 3.5;
      splash = Math.max(1.5, b.splash || 1.8);
      tx = clamp(target.x + (target._vx || 0) * 0.25, -0.6, GRID_SIZE + 0.6);
      ty = clamp(target.y + (target._vy || 0) * 0.25, -0.6, GRID_SIZE + 0.6);
      this._pushSfx('mortar', 0.12);
    } else if (b.type === 'wizardtower') {
      kind = 'wizard';
      duration = clamp(dist / 9.5, 0.16, 0.52);
      arcHeight = 0.85;
      splash = Math.max(1.1, b.splash || 1.35);
      this._pushSfx('wizard', 0.09);
    }

    this.projectiles.push({
      id: this._uid('pr'),
      kind,
      x: b.cx,
      y: b.cy,
      startX: b.cx,
      startY: b.cy,
      targetX: tx,
      targetY: ty,
      progress: 0,
      duration,
      arcHeight,
      splash,
      damage: shotDamage,
      targetId: target.id,
      _fromTroop: false,
      _targetTeam: this.mode === 'defense' ? 'enemy' : 'ally',
    });
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.progress += dt / Math.max(0.05, p.duration);

      if ((!p._fromTroop || p._targetIsUnit) && p.kind !== 'mortar' && p.kind !== 'graffitiRocket' && p.targetId) {
        const tgt = this._findAliveTroop(p.targetId);
        if (tgt) {
          p.targetX = tgt.x;
          p.targetY = tgt.y;
        }
      }

      const t = clamp(p.progress, 0, 1);
      p.x = p.startX + (p.targetX - p.startX) * t;
      p.y = p.startY + (p.targetY - p.startY) * t;

      if (p.progress >= 1) {
        this._resolveProjectileHit(p);
        this.projectiles.splice(i, 1);
      }
    }
  }

  _findAliveTroop(id) {
    if (!id) return null;
    for (let i = 0; i < this.troops.length; i++) {
      const t = this.troops[i];
      if (t.id === id && t.state !== 'dead' && t.hp > 0) return t;
    }
    return null;
  }

  _resolveProjectileHit(p) {
    const attacker = p._attackerId ? this._findAliveTroop(p._attackerId) : null;

    // 竞技场英雄弹道结算
    if (p._isArenaHeroShot) {
      if (p.splash > 0) {
        const rSq = p.splash * p.splash;
        for (const u of this.troops) {
          if (u.team === p._attackerTeam || u.state === 'dead' || u.hp <= 0) continue;
          const dx = u.x - p.targetX;
          const dy = u.y - p.targetY;
          if (dx * dx + dy * dy <= rSq) {
            this._damageTroop(u, p.damage, attacker);
            if (p._stunSec && u.hp > 0) u.stunTimer = Math.max(u.stunTimer, p._stunSec);
          }
        }
        this._addEffect(p._fxKind || 'explosion', p.targetX, p.targetY, p.color || '#ec4899', 0.65, p.splash);
        if (p.kind === 'graffitiRocket') {
          this._addEffect('explosion', p.targetX, p.targetY, '#a3e635', 0.45, p.splash * 0.85);
          this._pushSfx('explosion', 0.06);
        }
      } else {
        const target = this._findAliveTroop(p.targetId);
        if (target) {
          this._damageTroop(target, p.damage, attacker);
          this._addEffect('hit', target.x, target.y, p.color || '#38bdf8', 0.24, 0.35);
          if (p._chainLightning && attacker) {
            this._chainArenaLightning(attacker, target, p.damage * 0.45, 2);
          }
        }
      }
      return;
    }

    // 我方远程兵 / 英雄射向建筑或敌方守城怪物（或守城模式来袭敌军）的弹道
    if (p._fromTroop) {
      if (p.splash > 0) {
        if (this.mode !== 'defense') {
          for (const b of this.buildings) {
            if (b.destroyed) continue;
            if (closestPointOnBuilding(p.targetX, p.targetY, b).dist <= p.splash) {
              this._damageBuilding(b, p.damage, attacker);
              if (p._stunSec && b.isDefense && !b.destroyed) {
                b.stunTimer = Math.max(b.stunTimer, p._stunSec);
              }
            }
          }
        }
        for (const m of this.troops) {
          if (m.team !== 'enemy' || (this.mode !== 'defense' && !m.isMonster) || m.state === 'dead' || m.hp <= 0) continue;
          if (Math.hypot(m.x - p.targetX, m.y - p.targetY) <= p.splash) {
            this._damageTroop(m, p.damage, attacker);
            if (p._stunSec && m.hp > 0) {
              m.stunTimer = Math.max(m.stunTimer, p._stunSec);
            }
          }
        }
        this._addEffect(p._fxKind || 'explosion', p.targetX, p.targetY, p.color || '#ec4899', 0.72, p.splash);
        if (p.kind === 'graffitiRocket') {
          this._addEffect('explosion', p.targetX, p.targetY, '#a3e635', 0.48, p.splash * 0.8);
          this._pushSfx('explosion', 0.06);
        }
      } else if (p._targetIsUnit) {
        const m = this._findAliveTroop(p.targetId);
        if (m) {
          this._damageTroop(m, p.damage, attacker);
          this._addEffect('hit', m.x, m.y, p.color || '#38bdf8', 0.24, 0.34);
        }
      } else {
        const b = this._buildingById.get(p.targetId);
        if (b && !b.destroyed) {
          this._damageBuilding(b, p.damage, attacker);
          this._addEffect('hit', p.targetX, p.targetY, p.color || '#38bdf8', 0.22, 0.32);
        }
      }
      return;
    }

    // 防御塔范围溅射弹道（脉冲迫击炮、奥术法师塔，严禁误伤己方守城怪物）
    if (p.splash > 0) {
      const targetTeam = p._targetTeam || (this.mode === 'defense' ? 'enemy' : 'ally');
      const rSq = p.splash * p.splash;
      for (let i = 0; i < this.troops.length; i++) {
        const t = this.troops[i];
        if (t.team !== targetTeam || t.state === 'dead' || t.hp <= 0) continue;
        const dx = t.x - p.targetX;
        const dy = t.y - p.targetY;
        const dSq = dx * dx + dy * dy;
        if (dSq > rSq) continue;

        const d = Math.sqrt(dSq);
        const falloff = p.kind === 'mortar' ? clamp(1 - (d / p.splash) * 0.28, 0.72, 1) : 1;
        this._damageTroop(t, p.damage * falloff);

        if (p.kind === 'mortar' && t.hp > 0 && t.troopId !== 'giant' && !t.isHero && d > 1e-4) {
          const knock = 0.28 * (1 - d / p.splash);
          t.x = clamp(t.x + (dx / d) * knock, -0.82, GRID_SIZE + 0.82);
          t.y = clamp(t.y + (dy / d) * knock, -0.82, GRID_SIZE + 0.82);
        }
      }

      if (p.kind === 'mortar') {
        this._addEffect('mortarWave', p.targetX, p.targetY, '#f43f5e', 0.55, p.splash);
        this._addEffect('explosion', p.targetX, p.targetY, '#fb923c', 0.48, p.splash * 0.75);
        this._pushSfx('explosion', 0.08);
      } else if (p.kind === 'wizard') {
        this._addEffect('wizardZap', p.targetX, p.targetY, '#a855f7', 0.42, p.splash);
      } else {
        this._addEffect('explosion', p.targetX, p.targetY, '#fb923c', 0.45, p.splash);
      }
      return;
    }

    // 防御塔单体弹道
    const target = this._findAliveTroop(p.targetId);
    if (target) {
      this._damageTroop(target, p.damage);
      if (p.kind === 'cannon') {
        // 重炮弹命中：爆出火焰烟尘 + 轻装目标击退反馈
        if (target.hp > 0 && !target.isBoss && target.troopId !== 'giant') {
          const kdx = p.targetX - p.startX;
          const kdy = p.targetY - p.startY;
          const klen = Math.hypot(kdx, kdy) || 1;
          const knock = target.isHero ? 0.14 : 0.30;
          target.x = clamp(target.x + (kdx / klen) * knock, -0.82, GRID_SIZE + 0.82);
          target.y = clamp(target.y + (kdy / klen) * knock, -0.82, GRID_SIZE + 0.82);
        }
        this._addEffect('cannonHit', target.x, target.y, '#fb923c', 0.36, 0.72);
      } else {
        this._addEffect('hit', target.x, target.y, '#67e8f9', 0.24, 0.32);
      }
    } else if (p.kind === 'cannon') {
      this._addEffect('cannonHit', p.targetX, p.targetY, '#fb923c', 0.34, 0.62);
    }
  }

  _damageTroop(t, rawDmg, attacker = null, trueDamage = false) {
    if (!t || t.state === 'dead' || t.hp <= 0) return;

    let dmg = Math.max(1, rawDmg);
    if (!trueDamage) {
      let dr = t.damageReduction || 0;
      if (t._hasBastion && this.elapsedSec <= 8) dr += 0.15;
      if (t._leonaDrTimer > 0) dr += 0.32;
      if (t._jaxCounterTimer > 0) dr += 0.28;
      if (t._auroraPhaseTimer > 0) dr += 0.55;
      dmg *= 1 - clamp(dr, 0, 0.72);
    }

    // 贾克斯反击风暴：受击反弹 55% 电流伤害至周围最近敌方防御塔/怪物
    if (t._jaxCounterTimer > 0 && t.team === 'ally' && rawDmg > 4) {
      const reflDmg = rawDmg * 0.55;
      if (attacker && attacker.hp > 0 && attacker.team !== t.team) {
        attacker.hp = Math.max(1, attacker.hp - reflDmg);
        this._addEffect('hit', attacker.x, attacker.y, '#14b8a6', 0.22, 0.35);
      } else if (this.isBaseAssault) {
        const nearDef = this.buildings.find((b) => !b.destroyed && b.isDefense && closestPointOnBuilding(t.x, t.y, b).dist <= 4.5);
        if (nearDef) {
          this._damageBuilding(nearDef, reflDmg, t);
          this._addEffect('hit', nearDef.cx, nearDef.cy, '#14b8a6', 0.22, 0.35);
        }
      }
    }

    // 英雄受击回蓝
    if (t.isHero) {
      this._gainMana(t, Math.min(18, dmg * 0.065));
    }

    // 攻击者全能吸血
    if (attacker && attacker.isHero && attacker.omnivamp > 0 && attacker.hp > 0 && attacker.hp < attacker.maxHp) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + dmg * attacker.omnivamp);
      attacker.healFlash = 0.25;
    }

    // 优先扣除护盾
    if (t.shield > 0) {
      const absorbed = Math.min(t.shield, dmg);
      t.shield -= absorbed;
      dmg -= absorbed;
    }

    if (dmg > 0) {
      t.hp = Math.max(0, t.hp - dmg);
      t.hitFlash = 1.0;
      // 竞技场打击感强化：清晰的受击火花 + 节流彩色伤害/暴击跳字
      if (this.mode === 'arena' && dmg >= 8) {
        const nowT = this.elapsedSec || 0;
        if (!t._lastDmgTxtAt || nowT - t._lastDmgTxtAt >= 0.15 || dmg >= 65) {
          t._lastDmgTxtAt = nowT;
          const isBig = dmg >= 65;
          this._addFloatingText(
            t.x + (Math.random() - 0.5) * 0.24,
            t.y - 0.32,
            `${isBig ? '暴击 ' : ''}-${Math.round(dmg)}`,
            isBig ? '#fef08a' : t.team === 'enemy' ? '#fff7ed' : '#fecdd3',
            isBig ? 1.05 : 0.88
          );
        }
        this._addEffect('hit', t.x, t.y, attacker?.color || '#fef08a', 0.36, dmg >= 65 ? 0.78 : 0.56);
      }
    }

    // 可酷伯标志性被动：首次残血（<=45%）触发 BOSS 狂暴护盾！
    if (
      t.isHero &&
      t.heroId === 'kobuko' &&
      !t._kobukoPassiveUsed &&
      t.hp > 0 &&
      t.hp <= t.maxHp * 0.45
    ) {
      t._kobukoPassiveUsed = true;
      this._grantShield(t, t.maxHp * 0.55);
      t.overchargeTimer = Math.max(t.overchargeTimer, 5.0);
      this._gainMana(t, 42);
      this._addFloatingText(t.x, t.y - 0.55, 'BOSS狂暴护盾！', '#fbbf24', 1.2);
      this._pushSfx('skillCast', 0.08);
    }

    if (t.hp <= 0) {
      t.state = 'dead';
      if (t.isMonster && t.team === 'enemy' && !t._bountyAwarded) {
        t._bountyAwarded = true;
        this.monstersKilled += 1;
        if (t.isBoss) {
          this.bossesKilled += 1;
          this._bossDefeatedBanner = {
            name: t.name || this._bossName || '熔核首领',
            timer: 1.8,
            maxTimer: 1.8,
          };
        }
        const goldMult = this._hackMods.goldLootMult || 1;
        const bounty = Math.max(0, Math.round((t.bountyGold || 0) * goldMult));
        const xp = Math.max(0, Math.round(t.rewardXp || 0));
        this.monsterBountyGold += bounty;
        this.lootedGold += bounty;
        this.xpGained += xp;

        this._addEffect(
          t.isBoss ? 'destroy' : 'explosion',
          t.x,
          t.y,
          t.isBoss ? '#fbbf24' : '#f43f5e',
          t.isBoss ? 0.85 : 0.55,
          t.isBoss ? 1.85 : 1.05
        );
        if (t.isBoss && t.monsterId === 'boss_mech') {
          this._addEffect('mortarWave', t.x, t.y, '#dc2626', 0.65, 2.2);
          this._addFloatingText(t.x, t.y - 0.95, '熔核首领已击破！', '#f43f5e', 1.45);
        }
        if (bounty > 0) {
          this._addFloatingText(t.x - 0.16, t.y - 0.35, `+${bounty}金`, '#fbbf24', 1.15);
        }
        if (xp > 0) {
          this._addFloatingText(t.x + 0.16, t.y - 0.62, `+${xp}经验`, '#38bdf8', 1.2);
        }
        this._pushSfx(t.isBoss ? 'star' : 'explosion', 0.05);
        // 噬魂者（1）：击杀敌方守城怪物原地召唤全息残影助战！
        this._summonSoulkillerClone(t.x, t.y, attacker);
      } else {
        this._addEffect('hit', t.x, t.y, t.isHero ? t.color : '#c084fc', 0.4, t.isHero ? 0.75 : 0.45);
      }
    }
  }

  _pruneDeadTroops() {
    for (let i = this.troops.length - 1; i >= 0; i--) {
      if (this.troops[i].state === 'dead' || this.troops[i].hp <= 0) {
        this.troops.splice(i, 1);
      }
    }
  }

  _updateEffectsAndTexts(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      if (fx.age >= fx.maxAge) {
        this.effects.splice(i, 1);
      }
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.age += dt;
      if (ft.age >= ft.maxAge) {
        this.floatingTexts.splice(i, 1);
      }
    }
    for (let i = this.skillBanners.length - 1; i >= 0; i--) {
      const sb = this.skillBanners[i];
      sb.age += dt;
      if (sb.age >= sb.maxAge) {
        this.skillBanners.splice(i, 1);
      }
    }
  }

  _recomputeProgress(emitStarEvents) {
    if (this.mode === 'arena') {
      const enemiesAlive = this.troops.filter((u) => u.team === 'enemy' && u.hp > 0).length;
      const defeated = Math.max(0, this._arenaTotalEnemies - enemiesAlive);
      this.destructionPct =
        this._arenaTotalEnemies > 0 ? Math.round((defeated / this._arenaTotalEnemies) * 100) : 100;
      return;
    }

    let totalNonWall = 0;
    let destroyedNonWall = 0;
    let thDestroyed = false;
    let hasTH = false;

    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.isWall) continue;
      totalNonWall += 1;
      if (b.destroyed) destroyedNonWall += 1;
      if (b.type === 'townhall') {
        hasTH = true;
        if (b.destroyed) thDestroyed = true;
      }
    }

    if (totalNonWall === 0) {
      this.destructionPct = 100;
      this.thDestroyed = true;
    } else if (destroyedNonWall >= totalNonWall) {
      this.destructionPct = 100;
      this.thDestroyed = hasTH ? thDestroyed : true;
    } else {
      this.destructionPct = Math.min(99, Math.floor((destroyedNonWall / totalNonWall) * 100));
      this.thDestroyed = thDestroyed;
    }

    if (this.isBaseAssault) {
      const newStars =
        (this.destructionPct >= 50 ? 1 : 0) +
        (this.thDestroyed ? 1 : 0) +
        (this.destructionPct >= 100 ? 1 : 0);

      if (emitStarEvents && newStars > this.stars) {
        this.stars = newStars;
        this._pushSfx('star', 0);
        const starLabel =
          newStars === 3 ? '★★★ 三星推平！' : newStars === 2 ? '★★ 获得两星！' : '★ 获得首星！';
        this._addFloatingText(GRID_SIZE / 2, GRID_SIZE / 2 - 1.5, starLabel, '#fbbf24', 1.35);
      } else {
        this.stars = newStars;
      }
    } else if (this.mode === 'defense') {
      if (this.thDestroyed) {
        this.stars = 0;
      } else {
        let remainingHp = 0;
        for (let i = 0; i < this.buildings.length; i++) {
          const b = this.buildings[i];
          if (!b.isWall && !b.destroyed) remainingHp += b.hp;
        }
        const hpRatio = this._initialNonWallHp > 0 ? remainingHp / this._initialNonWallHp : 1;
        const intactRatio = 1 - this.destructionPct / 100;
        const integrity = clamp((hpRatio + intactRatio) * 0.5, 0, 1);
        this.stars = integrity >= 0.85 ? 3 : integrity >= 0.6 ? 2 : 1;
      }
    }
  }

  _checkEndCondition() {
    if (this.finished) return;

    if (this.mode === 'arena') {
      const alliesAlive = this.troops.filter((u) => u.team === 'ally' && u.hp > 0).length;
      const enemiesAlive = this.troops.filter((u) => u.team === 'enemy' && u.hp > 0).length;
      if (enemiesAlive === 0 || alliesAlive === 0) {
        if (this.elapsedSec >= 0.1 || (this._arenaTotalAllies > 0 && this._arenaTotalEnemies > 0)) {
          this._finishBattle(false);
          return;
        }
      }
      if (this.elapsedSec >= this.durationSec) {
        this._finishBattle(false);
      }
      return;
    }

    if (this.isBaseAssault) {
      if (this.destructionPct >= 100) {
        this._finishBattle(false);
        return;
      }
      if (this.elapsedSec >= this.durationSec) {
        this._finishBattle(false);
        return;
      }
      const remainingArmyCount = this._sumRecord(this.remainingArmy);
      const aliveAllies = this.troops.filter((u) => u.team === 'ally' && u.state !== 'dead' && u.hp > 0).length;
      const hasTroopArrows = this.projectiles.some((p) => p._fromTroop);
      if (
        remainingArmyCount === 0 &&
        this.remainingHeroes.length === 0 &&
        aliveAllies === 0 &&
        this.spells.length === 0 &&
        !hasTroopArrows
      ) {
        if (this._initialArmyCount > 0 || this.elapsedSec >= 0.25) {
          this._finishBattle(false);
        }
      }
    } else {
      if (this.thDestroyed || this.destructionPct >= 100) {
        this._finishBattle(false);
        return;
      }
      const aliveEnemies = this.troops.filter((u) => u.team === 'enemy' && u.state !== 'dead' && u.hp > 0).length;
      if (this._pendingSpawns.length === 0 && aliveEnemies === 0) {
        this._finishBattle(false);
        return;
      }
      if (this.elapsedSec >= this.durationSec) {
        this._finishBattle(false);
      }
    }
  }

  _finishBattle(isSurrender) {
    if (this.finished) return;
    this.finished = true;
    this._recomputeProgress(false);

    if (this.mode === 'arena') {
      const allies = this.troops.filter((u) => u.team === 'ally' && u.hp > 0);
      const enemies = this.troops.filter((u) => u.team === 'enemy' && u.hp > 0);
      const alliesAlive = allies.length;
      const enemiesDefeated = Math.max(0, this._arenaTotalEnemies - enemies.length);

      let victory = false;
      if (!isSurrender) {
        if (enemies.length === 0 && alliesAlive > 0) {
          victory = true;
        } else if (alliesAlive > enemies.length) {
          victory = true;
        } else if (alliesAlive === enemies.length && alliesAlive > 0) {
          const allyHpPct = allies.reduce((s, u) => s + u.hp / u.maxHp, 0) / alliesAlive;
          const enemyHpPct = enemies.reduce((s, u) => s + u.hp / u.maxHp, 0) / enemies.length;
          victory = allyHpPct >= enemyHpPct;
        }
      }

      const stars = victory
        ? alliesAlive >= this._arenaTotalAllies
          ? 3
          : alliesAlive >= Math.ceil(this._arenaTotalAllies / 2)
            ? 2
            : 1
        : 0;
      this.stars = stars;

      this.lootedGold = victory ? this.totalLootGold : 0;
      this.lootedElixir = victory ? this.totalLootElixir : 0;
      const rewardChips = victory ? this.baseRewardChips + stars * 8 : 12;
      const ratingDelta = victory ? 22 + stars * 4 : isSurrender ? -12 : -10;
      const bonusGems = 0;

      this._pushSfx(victory ? 'arenaWin' : 'defeat', 0);

      const arenaXp = victory ? Math.max(40, this.clearRewardXp) : 15;
      this.xpGained = arenaXp;

      this.result = {
        mode: 'arena',
        victory,
        stars,
        alliesAlive,
        enemiesDefeated,
        totalAllies: this._arenaTotalAllies,
        totalEnemies: this._arenaTotalEnemies,
        destructionPct: this.destructionPct,
        thDestroyed: false,
        lootedGold: this.lootedGold,
        lootedElixir: this.lootedElixir,
        rewardChips,
        bonusGems,
        ratingDelta,
        trophyDelta: 0,
        opponentName: this.opponentName,
        monstersTotal: 0,
        monstersKilled: 0,
        bossesKilled: 0,
        monsterBountyGold: 0,
        xpGained: this.xpGained,
        usedArmy: {},
        usedSpells: {},
        usedHeroes: [],
      };
      return;
    }

    let victory = false;
    let finalStars = this.stars;
    let trophyDelta = 0;
    let bonusGems = 0;
    let rewardChips = 0;

    if (this.isBaseAssault) {
      if (!this.hasDeployedAny()) {
        victory = false;
        finalStars = 0;
        this.stars = 0;
        this.lootedGold = 0;
        this.lootedElixir = 0;
        this.xpGained = 0;
        trophyDelta = 0;
        bonusGems = 0;
        rewardChips = 0;
      } else {
        for (const b of this.buildings) {
          this._flushBuildingLootText(b);
        }
        if (this.destructionPct >= 100) {
          this.lootedGold =
            Math.round(this.totalLootGold * (this._hackMods.goldLootMult || 1)) + this.monsterBountyGold;
          this.lootedElixir = Math.round(this.totalLootElixir * (this._hackMods.elixirLootMult || 1));
        }

        victory = finalStars >= 1;
        if (victory) {
          this.xpGained += this.clearRewardXp;
        } else if (this.destructionPct >= 20) {
          this.xpGained += Math.round(this.clearRewardXp * (this.destructionPct / 200));
        }
        const usedTotal =
          this._sumRecord(this.usedArmy) +
          this._sumRecord(this.usedSpells) +
          this.usedHeroes.length;

        if (this.mode === 'hack') {
          trophyDelta = 0;
          rewardChips = victory
            ? this.baseRewardChips + finalStars * 10 + this._hackMods.bonusChips
            : Math.round(this.baseRewardChips * 0.3);
          bonusGems = victory ? (finalStars === 3 ? 6 : 3) : 0;
        } else if (this.levelId !== null) {
          trophyDelta = 0;
          rewardChips = victory ? 18 + finalStars * 6 : 0;
          bonusGems =
            victory && this._optionsBonusGems !== null
              ? Math.max(0, Math.round(this._optionsBonusGems))
              : 0;
        } else {
          if (victory) {
            if (this._optTrophyGain !== null) {
              const ratio = finalStars === 3 ? 1 : finalStars === 2 ? 0.68 : 0.36;
              trophyDelta = Math.max(6, Math.round(this._optTrophyGain * ratio));
            } else {
              trophyDelta = finalStars === 3 ? 30 : finalStars === 2 ? 20 : 12;
            }
            rewardChips = 15 + finalStars * 8;
            if (finalStars === 3) bonusGems = 2;
          } else {
            const loss = this._optTrophyLoss !== null ? this._optTrophyLoss : 12;
            trophyDelta = usedTotal === 0 ? 0 : -loss;
          }
        }
      }
    } else {
      // defense 模式结算
      const aliveEnemies = this.troops.filter((u) => u.team === 'enemy' && u.state !== 'dead' && u.hp > 0).length;
      const wavesCleared = this._pendingSpawns.length === 0 && aliveEnemies === 0;
      const survivedTime =
        this.elapsedSec >= this.durationSec && !this.thDestroyed && this.destructionPct < 50;
      victory =
        !isSurrender &&
        !this.thDestroyed &&
        this.destructionPct < 100 &&
        (wavesCleared || survivedTime);

      if (victory) {
        let remainingHp = 0;
        for (const b of this.buildings) {
          if (!b.isWall && !b.destroyed) remainingHp += b.hp;
        }
        const hpRatio = this._initialNonWallHp > 0 ? remainingHp / this._initialNonWallHp : 1;
        const intactRatio = 1 - this.destructionPct / 100;
        const integrity = clamp((hpRatio + intactRatio) * 0.5, 0.4, 1);

        finalStars = integrity >= 0.85 ? 3 : integrity >= 0.6 ? 2 : 1;
        this.stars = finalStars;

        const baseGold = this.totalLootGold > 0 ? this.totalLootGold : 600 * this.thLevel;
        const baseElixir = this.totalLootElixir > 0 ? this.totalLootElixir : 600 * this.thLevel;
        this.lootedGold = Math.round(baseGold * integrity);
        this.lootedElixir = Math.round(baseElixir * integrity);
        rewardChips = this.baseRewardChips > 0
          ? Math.max(15, Math.round(this.baseRewardChips * (0.75 + finalStars * 0.1)))
          : 20 + finalStars * 8;

        bonusGems =
          this._optionsBonusGems !== null
            ? Math.max(1, Math.round(this._optionsBonusGems * integrity))
            : 3 + finalStars * 2 + this.thLevel;
        trophyDelta = 12 + finalStars * 4;
        this.xpGained = Math.max(30, this.clearRewardXp);
      } else {
        finalStars = 0;
        this.stars = 0;
        this.lootedGold = 0;
        this.lootedElixir = 0;
        bonusGems = 0;
        trophyDelta = 0;
        this.xpGained = 10;
      }
    }

    this._pushSfx(victory ? 'victory' : 'defeat', 0);

    this.result = {
      mode: this.mode,
      victory,
      stars: finalStars,
      destructionPct: this.destructionPct,
      thDestroyed: this.thDestroyed,
      lootedGold: this.lootedGold,
      lootedElixir: this.lootedElixir,
      rewardChips,
      monstersTotal: this.monstersTotal,
      monstersKilled: this.monstersKilled,
      bossesKilled: this.bossesKilled,
      monsterBountyGold: this.monsterBountyGold,
      xpGained: this.xpGained,
      usedArmy: { ...this.usedArmy },
      usedSpells: { ...this.usedSpells },
      usedHeroes: this.usedHeroes.map((h) => ({ ...h })),
      levelId: this.levelId,
      waveIndex: this.waveIndex,
      opponentName: this.opponentName,
      isIntroRevenge: this.isIntroRevenge,
      trophyDelta,
      bonusGems,
      activeHacks: this.activeHacks.map((h) => h.id),
    };
  }

  getSnapshot() {
    const monstersAlive = this.troops.filter((u) => u.isMonster && u.team === 'enemy' && u.state !== 'dead' && u.hp > 0).length;
    return {
      mode: this.mode,
      isRaid: this.isRaid,
      isIntroRevenge: this.isIntroRevenge,
      battleStarted: this.battleStarted,
      scoutDurationSec: this.scoutDurationSec,
      scoutRemainingSec: this.scoutRemainingSec,
      hasDeployedAny: this.hasDeployedAny(),
      opponentName: this.opponentName,
      opponentTitle: this.opponentTitle,
      levelId: this.levelId,
      waveIndex: this.waveIndex,
      thLevel: this.thLevel,
      commanderLevel: this.commanderLevel,
      commanderAuraPct: Math.round((this.commanderAuraMult - 1) * 100),
      durationSec: this.durationSec,
      elapsedSec: this.elapsedSec,
      remainingSec: Math.max(0, this.durationSec - this.elapsedSec),
      speed: this.speed,
      buildings: this.buildings,
      troops: this.troops,
      projectiles: this.projectiles,
      spells: this.spells,
      effects: this.effects,
      floatingTexts: this.floatingTexts,
      lootBursts: this.lootBursts || [],
      skillBanners: this.skillBanners,
      remainingArmy: { ...this.remainingArmy },
      usedArmy: { ...this.usedArmy },
      remainingSpells: { ...this.remainingSpells },
      usedSpells: { ...this.usedSpells },
      remainingHeroes: this.remainingHeroes.map((h) => ({ ...h })),
      usedHeroes: this.usedHeroes.map((h) => ({ ...h })),
      troopLevels: { ...this.troopLevels },
      activeTraits: this.activeTraits,
      enemyTraits: this.enemyTraits,
      paintedHexes: this.paintedHexes,
      activeHacks: this.activeHacks,
      arenaGrid: this.arenaGrid,
      arenaInitialAllyMaxHp: this._arenaInitialAllyMaxHp,
      arenaInitialEnemyMaxHp: this._arenaInitialEnemyMaxHp,
      arenaAllyRoster: this.mode === 'arena'
        ? this._arenaAllyRoster.map((meta) => {
            const live = this.troops.find((u) => u.team === 'ally' && u.uid === meta.uid);
            return live
              ? {
                  uid: meta.uid,
                  heroId: meta.heroId,
                  name: meta.name,
                  star: meta.star,
                  hp: live.hp,
                  maxHp: live.maxHp,
                  mana: live.mana || 0,
                  maxMana: live.maxMana || meta.maxMana,
                  state: live.state,
                }
              : {
                  uid: meta.uid,
                  heroId: meta.heroId,
                  name: meta.name,
                  star: meta.star,
                  hp: 0,
                  maxHp: meta.maxHp,
                  mana: 0,
                  maxMana: meta.maxMana,
                  state: 'dead',
                };
          })
        : [],
      totalLootGold: this.totalLootGold,
      totalLootElixir: this.totalLootElixir,
      destructionPct: this.destructionPct,
      stars: this.stars,
      thDestroyed: this.thDestroyed,
      lootedGold: this.lootedGold,
      lootedElixir: this.lootedElixir,
      monstersTotal: this.monstersTotal,
      monstersKilled: this.monstersKilled,
      monstersAlive,
      bossesKilled: this.bossesKilled,
      monsterBountyGold: this.monsterBountyGold,
      xpGained: this.xpGained,
      clearRewardXp: this.clearRewardXp,
      finished: this.finished,
      result: this.result,
      totalWaveTroops: this.totalWaveTroops,
      remainingWaveTroops:
        this.mode === 'defense'
          ? this._pendingSpawns.length + this.troops.filter((u) => u.team === 'enemy' && u.state !== 'dead' && u.hp > 0).length
          : this._pendingSpawns.length + this.troops.length,
      // v17.1 BOSS 大血条（含击杀后 1.8s 鎏金凯旋条「👑 首领已被击溃！」）、已部署英雄实时怒气卡、守城驻防英雄与主动城防技能快照
      bossInfo: (() => {
        const boss = this.troops.find((u) => u.isBoss && u.team === 'enemy' && u.state !== 'dead' && u.hp > 0);
        if (boss) {
          return {
            id: boss.id,
            name: boss.name || this._bossName || '熔核首领',
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: Math.max(1, Math.round(boss.maxHp)),
            slamActive: Boolean(boss._slamTelegraph?.active),
            slamProgress: boss._slamTelegraph?.progress || 0,
            defeated: false,
          };
        }
        if (this._bossDefeatedBanner && this._bossDefeatedBanner.timer > 0) {
          return {
            id: 'boss_defeated',
            name: this._bossDefeatedBanner.name,
            hp: 0,
            maxHp: 1,
            slamActive: false,
            slamProgress: 0,
            defeated: true,
            defeatedProgress: 1 - this._bossDefeatedBanner.timer / Math.max(0.1, this._bossDefeatedBanner.maxTimer),
          };
        }
        return null;
      })(),
      deployedHeroesLive: this.troops
        .filter((u) => u.isHero && u.team === 'ally' && !u.isClone && !u.isDefenderHero)
        .map((u) => ({
          uid: u.uid,
          heroId: u.heroId,
          star: u.star || 1,
          hp: Math.max(0, Math.round(u.hp)),
          maxHp: Math.max(1, Math.round(u.maxHp)),
          mana: Math.max(0, Math.round(u.mana || 0)),
          maxMana: Math.max(1, Math.round(u.maxMana || 100)),
          alive: u.state !== 'dead' && u.hp > 0,
        })),
      defenseHeroes: this.mode === 'defense'
        ? this.troops
            .filter((u) => u.isDefenderHero)
            .map((u) => ({
              uid: u.uid,
              heroId: u.heroId,
              name: u.name,
              star: u.star || 1,
              cost: u.cost || 1,
              hp: Math.max(0, Math.round(u.hp)),
              maxHp: Math.max(1, Math.round(u.maxHp)),
              mana: Math.max(0, Math.round(u.mana || 0)),
              maxMana: Math.max(1, Math.round(u.maxMana || 100)),
              ready: u.state !== 'dead' && u.hp > 0 && (u.mana || 0) >= (u.maxMana || 100),
              alive: u.state !== 'dead' && u.hp > 0,
            }))
        : [],
      defenseSkills: this.mode === 'defense' && this.defenseSkills
        ? {
            overclock: { ...this.defenseSkills.overclock },
            emp: { ...this.defenseSkills.emp },
            repair: { ...this.defenseSkills.repair },
          }
        : null,
      defenseAutoUlt: Boolean(this.defenseAutoUlt),
      overclockTimer: this.overclockTimer || 0,
      incomingWarnings: this.mode === 'defense' ? (this.incomingWarnings || []) : [],
      isForbiddenTile: (gx, gy) => this.isForbiddenTile(gx, gy),
    };
  }

  _findNearestDefenderHero(enemy, maxRange = 2.4) {
    let best = null;
    let bestD = maxRange;
    for (let i = 0; i < this.troops.length; i++) {
      const h = this.troops[i];
      if (!h.isDefenderHero || h.team !== 'ally' || h.state === 'dead' || h.hp <= 0) continue;
      const d = Math.hypot(h.x - enemy.x, h.y - enemy.y);
      if (d < bestD) { bestD = d; best = h; }
    }
    return best;
  }

  _updateDefenseHeroUnit(h, dt) {
    this._tickUnitTimers(h, dt);
    if (h.stunTimer > 0) {
      h._vx = 0;
      h._vy = 0;
      return;
    }
    const { speedMult, atkSpeedMult, dmgMult } = this._getUnitCombatMultipliers(h);
    if (h.attackTimer > 0) h.attackTimer = Math.max(0, h.attackTimer - dt * atkSpeedMult);
    if (h.maxMana > 0) this._gainMana(h, 4.2 * dt);

    let target = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.troops.length; i++) {
      const e = this.troops[i];
      if (e.team !== 'enemy' || e.state === 'dead' || e.hp <= 0) continue;
      const d = Math.hypot(e.x - h.x, e.y - h.y);
      if (d < bestDist) { bestDist = d; target = e; }
    }

    // v17.1 怒气满：手点优先，超过 0.9s 若开启自动放大招则爽快自动释放！
    if (h.maxMana > 0 && h.mana >= h.maxMana && target) {
      h._fullManaTimer = (h._fullManaTimer || 0) + dt;
      if (this.defenseAutoUlt && h._fullManaTimer >= 0.9) {
        h._fullManaTimer = 0;
        this._castHeroUltimate(h, target, null, dmgMult);
        return;
      }
    } else {
      h._fullManaTimer = 0;
    }

    if (!target) {
      // 在大本营周边温柔巡逻警戒
      h.state = 'move';
      h.patrolAngle = (h.patrolAngle || 0) + dt * 0.7;
      const px = clamp((h.homeX || GRID_SIZE * 0.5) + Math.cos(h.patrolAngle) * 0.85, 1, GRID_SIZE - 1);
      const py = clamp((h.homeY || GRID_SIZE * 0.5) + Math.sin(h.patrolAngle) * 0.85, 1, GRID_SIZE - 1);
      const dx = px - h.x;
      const dy = py - h.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.04) {
        const step = Math.min(dist, 0.9 * dt);
        h.x += (dx / dist) * step;
        h.y += (dy / dist) * step;
        h.facing = Math.atan2(dy, dx);
        h.walkPhase += dt * 3.4;
      }
      return;
    }

    h.targetId = target.id;
    h.facing = Math.atan2(target.y - h.y, target.x - h.x);
    const engage = h._range + target.radius + 0.18;
    if (bestDist <= engage) {
      h.state = 'attack';
      h._vx = 0;
      h._vy = 0;
      if (h.attackTimer <= 0) {
        this._tryUnitAttackMonster(h, target, dmgMult);
        this._gainMana(h, 12);
      }
    } else {
      h.state = 'move';
      const effSpeed = h._speed * speedMult * 1.15;
      const step = Math.min(bestDist - h._range * 0.65, effSpeed * dt);
      if (step > 0 && bestDist > 1e-4) {
        const ux = (target.x - h.x) / bestDist;
        const uy = (target.y - h.y) / bestDist;
        h.x = clamp(h.x + ux * step, 0.4, GRID_SIZE - 0.4);
        h.y = clamp(h.y + uy * step, 0.4, GRID_SIZE - 0.4);
        h.walkPhase += dt * effSpeed * 4.2;
      }
    }
  }
}
