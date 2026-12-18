/**
 * 《烽火部落 · 赛博绿洲》4.0 主应用总控
 * 集成：从零拓荒 6 步引导 / 1~5 级赛博城堡进化 / 英雄酒馆合星 / 打怪升级闯关 / 秘境强化 / 6×4 角斗场 / 家园守城
 */

import {
  GRID_SIZE,
  BUILDINGS,
  TROOPS,
  SPELLS,
  HEROES,
  CAMPAIGN_LEVELS,
  generateRaidBase,
  generateDefenseWave,
  generateArenaOpponent,
} from './config.js';
import {
  loadState,
  saveState,
  resetState,
  importSaveCode,
  tickState,
  getTHLevel,
  getBuildingCount,
  getNextBuildCost,
  canPlaceBuilding,
  startBuild,
  startUpgrade,
  instantFinish,
  moveBuilding,
  removeBuildingWall,
  collectResource,
  collectAllResources,
  trainTroop,
  cancelTrain,
  quickTrainPreset,
  brewSpell,
  upgradeTroop,
  getSquadHeroes,
  getActiveSquadTraits,
  ensureArenaFormationValid,
  rollHeroShop,
  buyHeroOffer,
  sellHero,
  toggleHeroInSquad,
  setArenaHeroPos,
  startHackRun,
  pickHackAugment,
  rerollHackChoices,
  advanceHackRun,
  abandonHackRun,
  applyArenaResult,
  applyBattleResult,
  claimQuest,
  claimTutorialReward,
  restartTutorial,
} from './state.js';
import { audio } from './audio.js';
import { BattleEngine, getArenaPaintedHexes } from './battle.js';
import { GameRenderer } from './renderer.js';
import { UIController, formatNum } from './ui.js';

// ==================== 全局运行态 ====================

const app = {
  state: null,
  renderer: null,
  ui: null,
  scene: 'village', // 'village' | 'battle' | 'arenaPrep' | 'arenaBattle'
  battle: null,
  battleResultShown: false,
  selectedBuildingId: null,
  placement: null, // { mode: 'build'|'move', type, buildingId?, gx, gy, valid, lastWallPos? }
  selectedBattleCard: null, // { kind: 'hero'|'troop'|'spell', id, uid? }
  hoverTile: null, // { gx, gy, valid }
  raidTarget: null,
  defensePreview: null,
  arenaOpponent: null,
  arenaSelectedUid: null,
  arenaHoverCell: null,
  arenaDragUid: null,
  arenaPaintedHexes: [],
  lastFrameMs: 0,
  lastHudSyncMs: 0,
  lastTickMs: 0,
  lastErrorToastMs: 0,
};

const RAID_REROLL_COST = 80;

// ==================== 工具函数 ====================

function readResult(res) {
  if (typeof res === 'boolean') return { ok: res, reason: '' };
  if (res && typeof res === 'object') {
    return {
      ok: Boolean(res.ok ?? res.success ?? true),
      reason: res.reason || res.error || res.message || '',
      data: res,
    };
  }
  return { ok: false, reason: '操作未能执行' };
}

function showErrorThrottled(msg) {
  const now = performance.now();
  if (now - app.lastErrorToastMs < 800) return;
  app.lastErrorToastMs = now;
  audio.play('error');
  app.ui.showToast(msg, 'error');
}

function advanceTutorialIfAt(expectedStep) {
  if (!app.state) return;
  if (app.state.tutorialStep === expectedStep) {
    app.state.tutorialStep = expectedStep + 1;
    syncTutorialAutoAdvance(false);
    saveState(app.state);
  }
}

function syncTutorialAutoAdvance(shouldSave = true) {
  if (!app.state) return;
  let changed = false;
  // 若玩家提前修好了某一步的拓荒建筑，自动平滑跳过，杜绝卡死
  if (app.state.tutorialStep === 0 && getBuildingCount(app.state, 'goldmine') >= 1) {
    app.state.tutorialStep = 1;
    changed = true;
  }
  if (app.state.tutorialStep === 1 && getBuildingCount(app.state, 'barracks') >= 1) {
    app.state.tutorialStep = 2;
    changed = true;
  }
  if (app.state.tutorialStep === 2 && getBuildingCount(app.state, 'cannon') >= 1) {
    app.state.tutorialStep = 3;
    changed = true;
  }
  if (changed && shouldSave) {
    saveState(app.state);
  }
}

function findNearestValidSpot(buildings, size, preferX = 8, preferY = 8, ignoreId = null) {
  const maxCoord = GRID_SIZE - size;
  const cx = Math.max(0, Math.min(maxCoord, Math.round(preferX)));
  const cy = Math.max(0, Math.min(maxCoord, Math.round(preferY)));

  if (canPlaceBuilding(buildings, cx, cy, size, ignoreId)) {
    return { gx: cx, gy: cy, valid: true };
  }

  for (let r = 1; r <= GRID_SIZE; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x > maxCoord || y > maxCoord) continue;
        if (canPlaceBuilding(buildings, x, y, size, ignoreId)) {
          return { gx: x, gy: y, valid: true };
        }
      }
    }
  }
  return { gx: cx, gy: cy, valid: false };
}

function getOrCreateRaidTarget(forceNew = false) {
  const th = getTHLevel(app.state);
  if (!app.raidTarget || forceNew) {
    app.raidTarget = generateRaidBase(th, app.state.trophies || 0);
  }
  return app.raidTarget;
}

function getFreshDefensePreview() {
  const th = getTHLevel(app.state);
  const wins = app.state.defenseWins || 0;
  app.defensePreview = generateDefenseWave(th, wins);
  return app.defensePreview;
}

function getOrCreateArenaOpponent(forceNew = false) {
  const th = getTHLevel(app.state);
  const rating = app.state.arenaStats?.rating || 1000;
  if (!app.arenaOpponent || forceNew) {
    app.arenaOpponent = generateArenaOpponent(th, rating);
  }
  return app.arenaOpponent;
}

function pickNextAvailableBattleCard(snapshot, currentCard = null) {
  if (!snapshot || (snapshot.mode !== 'attack' && snapshot.mode !== 'hack')) return null;
  const remHeroes = snapshot.remainingHeroes || [];
  const remArmy = snapshot.remainingArmy || {};
  const remSpells = snapshot.remainingSpells || {};

  if (currentCard) {
    if (currentCard.kind === 'hero' && remHeroes.some((h) => h.uid === currentCard.uid)) return currentCard;
    if (currentCard.kind === 'troop' && (remArmy[currentCard.id] || 0) > 0) return currentCard;
    if (currentCard.kind === 'spell' && (remSpells[currentCard.id] || 0) > 0) return currentCard;
  }

  // 优先选中可部署的赛博英雄弈子！
  if (remHeroes.length > 0) {
    return { kind: 'hero', id: remHeroes[0].heroId, uid: remHeroes[0].uid };
  }
  for (const tid of Object.keys(TROOPS)) {
    if ((remArmy[tid] || 0) > 0) return { kind: 'troop', id: tid, uid: '' };
  }
  for (const sid of Object.keys(SPELLS)) {
    if ((remSpells[sid] || 0) > 0) return { kind: 'spell', id: sid, uid: '' };
  }
  return null;
}

function getVillageViewCtx(nowMs = Date.now()) {
  const p = app.placement;
  return {
    selectedId: app.selectedBuildingId,
    movingBuildingId: p && p.mode === 'move' ? p.buildingId : null,
    placingType: p && p.mode === 'build' ? p.type : null,
    isPlacing: Boolean(p && p.mode === 'build'),
    isMoving: Boolean(p && p.mode === 'move'),
    ghostPos: p ? { gx: p.gx, gy: p.gy, valid: p.valid } : null,
    nowMs,
  };
}

function syncVillageUiNow() {
  if (app.scene !== 'village' || !app.ui || !app.state) return;
  app.ui.updateVillageHud(app.state, getVillageViewCtx(Date.now()));
}

// ==================== 建筑放置与主城操作 ====================

function beginBuildPlacement(type) {
  const cfg = BUILDINGS[type];
  if (!cfg) return;
  const th = getTHLevel(app.state);
  const maxCount = cfg.maxCountByTH?.[th - 1] ?? 0;
  if (getBuildingCount(app.state, type) >= maxCount) {
    showErrorThrottled('该建筑已达到当前大本营建造上限');
    return;
  }
  const costInfo = getNextBuildCost(type, app.state);
  if (costInfo && !costInfo.canBuild) {
    const needMsg = costInfo.reason || '金币/圣水或空闲建筑工人不足';
    showErrorThrottled(needMsg);
    return;
  }

  app.ui.closeModal(true);
  app.ui.clearToasts();
  app.selectedBuildingId = null;

  const rect = app.renderer.canvas.getBoundingClientRect();
  const centerGrid = app.renderer.screenToGrid(rect.width * 0.5, rect.height * 0.48);
  const spot = findNearestValidSpot(
    app.state.buildings,
    cfg.size,
    centerGrid.gx - cfg.size * 0.5,
    centerGrid.gy - cfg.size * 0.5
  );

  app.placement = {
    mode: 'build',
    type,
    buildingId: null,
    gx: spot.gx,
    gy: spot.gy,
    valid: spot.valid,
    lastWallPos: null,
  };

  audio.play('tap');
  syncVillageUiNow();
}

function beginMoveBuilding(buildingId) {
  const b = (app.state.buildings || []).find((x) => x.id === buildingId);
  if (!b) return;
  app.ui.clearToasts();
  app.selectedBuildingId = null;
  app.placement = {
    mode: 'move',
    type: b.type,
    buildingId: b.id,
    gx: b.x,
    gy: b.y,
    valid: true,
  };
  audio.play('tap');
  syncVillageUiNow();
}

function cancelPlacement() {
  if (!app.placement) return;
  const prevId = app.placement.buildingId;
  app.placement = null;
  if (prevId) app.selectedBuildingId = prevId;
  audio.play('tap');
  syncVillageUiNow();
}

function confirmPlacement() {
  const p = app.placement;
  if (!p) return;
  if (!p.valid) {
    showErrorThrottled('此处无法建造，请选择空闲绿地草坪');
    return;
  }

  if (p.mode === 'move') {
    const res = readResult(moveBuilding(app.state, p.buildingId, p.gx, p.gy));
    if (!res.ok) {
      showErrorThrottled(res.reason || '无法迁移至该位置');
      return;
    }
    saveState(app.state);
    audio.play('build');
    const b = app.state.buildings.find((x) => x.id === p.buildingId);
    const sz = BUILDINGS[p.type]?.size || 2;
    app.renderer.spawnVillageEffect('buildDone', p.gx + sz * 0.5, p.gy + sz * 0.5, '迁移完成');
    app.placement = null;
    app.selectedBuildingId = b ? b.id : null;
    syncVillageUiNow();
    return;
  }

  const res = readResult(startBuild(app.state, p.type, p.gx, p.gy));
  if (!res.ok) {
    showErrorThrottled(res.reason || '资源或空闲建筑工人不足');
    return;
  }

  saveState(app.state);
  audio.play('build');
  const cfg = BUILDINGS[p.type];
  const sz = cfg?.size || 2;
  app.renderer.spawnVillageEffect('buildDone', p.gx + sz * 0.5, p.gy + sz * 0.5, cfg?.name || '构建');

  if (p.type === 'wall') {
    const th = getTHLevel(app.state);
    const maxWalls = BUILDINGS.wall?.maxCountByTH?.[th - 1] ?? 16;
    if (getBuildingCount(app.state, 'wall') >= maxWalls) {
      app.placement = null;
      app.ui.showToast('石砌城墙已达到当前上限！', 'success');
    } else {
      let nextX = p.gx + 1;
      let nextY = p.gy;
      if (p.lastWallPos) {
        const dx = p.gx - p.lastWallPos.gx;
        const dy = p.gy - p.lastWallPos.gy;
        if (Math.abs(dx) + Math.abs(dy) === 1) {
          nextX = p.gx + dx;
          nextY = p.gy + dy;
        }
      }
      const nextSpot = findNearestValidSpot(app.state.buildings, 1, nextX, nextY);
      app.placement = {
        ...p,
        lastWallPos: { gx: p.gx, gy: p.gy },
        gx: nextSpot.gx,
        gy: nextSpot.gy,
        valid: nextSpot.valid,
      };
    }
  } else {
    const newB = res.data?.building || app.state.buildings[app.state.buildings.length - 1];
    app.placement = null;
    app.selectedBuildingId = newB ? newB.id : null;
    app.ui.showToast(`已动工建造「${cfg?.name || '建筑'}」`, 'success');
  }

  if (p.type === 'goldmine') {
    advanceTutorialIfAt(0);
  } else if (p.type === 'barracks') {
    advanceTutorialIfAt(1);
  } else if (p.type === 'cannon') {
    advanceTutorialIfAt(2);
  } else {
    syncTutorialAutoAdvance(true);
  }
  syncVillageUiNow();
}

// ==================== 战斗 & 创新双模式流程 ====================

function startBattleSession(engineOptions, tipText, tipDurationMs = 3800) {
  const enter = () => {
    resetCanvasPointers();
    app.placement = null;
    app.selectedBuildingId = null;
    app.battle = new BattleEngine(engineOptions);
    app.battleResultShown = false;
    app.scene = engineOptions.mode === 'arena' ? 'arenaBattle' : 'battle';
    app.hoverTile = null;

    const snap = app.battle.getSnapshot();
    app.selectedBattleCard = pickNextAvailableBattleCard(snap);

    app.ui.clearToasts();
    app.ui.hideHackPicker();
    app.ui.setSceneMode(app.scene);
    if (app.scene === 'battle') {
      app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5, undefined, true);
    }
    app.ui.updateBattleHud(snap, app.selectedBattleCard);
    app.ui.updateTutorial(app.state, false, false);
    if (tipText) app.ui.showBattleTip(tipText, tipDurationMs);
    audio.play('tap');
  };
  if (app.ui && typeof app.ui.playSceneTransition === 'function') {
    app.ui.playSceneTransition(enter);
  } else {
    enter();
  }
}

function hasAnyAttackForces() {
  const squad = getSquadHeroes(app.state);
  const hasTroops = Object.values(app.state.army || {}).some((n) => n > 0);
  return squad.length > 0 || hasTroops;
}

function startCampaignBattle(levelId) {
  const level = CAMPAIGN_LEVELS.find((l) => l.id === levelId);
  if (!level) return;
  if (!hasAnyAttackForces()) {
    showErrorThrottled('暂无可用英雄或部队，请先到酒馆或兵营整备！');
    app.ui.openModal('army', 'train');
    return;
  }

  const buildings = level.buildings.map((b, idx) => ({
    id: b.id || `camp_${level.id}_${idx}`,
    type: b.type,
    x: b.x,
    y: b.y,
    level: b.level || 1,
  }));

  startBattleSession(
    {
      mode: 'attack',
      buildings,
      playerHeroes: getSquadHeroes(app.state),
      playerArmy: { ...(app.state.army || {}) },
      playerSpells: { ...(app.state.spells || {}) },
      troopLevels: { ...(app.state.troopLevels || {}) },
      commanderLevel: app.state.commanderLevel || 1,
      lootGold: level.rewardGold,
      lootElixir: level.rewardElixir,
      rewardChips: level.rewardChips || 24 + Math.max(0, (level.id || 1) - 1) * 8,
      rewardXp: level.rewardXp || 60,
      guardians: level.guardians,
      hasBoss: Boolean(level.hasBoss),
      bossName: level.bossName || '',
      bonusGems: (app.state.campaignStars?.[level.id] || 0) >= 1 ? 0 : (level.rewardGems || 0),
      levelId: level.id,
      opponentName: `第${level.id}关 · ${level.name}`,
      thLevel: level.thLevel,
    },
    '先点蓝色【肉盾】放外圈草地扛炮清怪，再派射手与部队拆城！'
  );
}

function startRaidBattle() {
  if (!hasAnyAttackForces()) {
    showErrorThrottled('暂无可用英雄或部队，请先整备！');
    app.ui.openModal('army', 'train');
    return;
  }

  const target = getOrCreateRaidTarget(false);
  const buildings = target.buildings.map((b, idx) => ({
    id: b.id || `raid_${idx}`,
    type: b.type,
    x: b.x,
    y: b.y,
    level: b.level || 1,
  }));
  app.raidTarget = null;

  startBattleSession(
    {
      mode: 'attack',
      buildings,
      playerHeroes: getSquadHeroes(app.state),
      playerArmy: { ...(app.state.army || {}) },
      playerSpells: { ...(app.state.spells || {}) },
      troopLevels: { ...(app.state.troopLevels || {}) },
      commanderLevel: app.state.commanderLevel || 1,
      lootGold: target.rewardGold,
      lootElixir: target.rewardElixir,
      guardians: target.guardians,
      hasBoss: Boolean(target.hasBoss),
      trophyGain: target.trophyGain,
      trophyLoss: target.trophyLoss,
      levelId: null,
      opponentName: target.name,
      opponentTrophies: target.trophies || 0,
      thLevel: target.thLevel,
    },
    '点击红区外草地投放英雄与部队，清剿守城怪、摧毁敌堡即获胜！'
  );
}

function launchCurrentHackWave() {
  const run = app.state.hackRun;
  if (!run || !run.active) return;
  if (Array.isArray(run.pendingChoices) && run.pendingChoices.length > 0) {
    app.ui.showHackAugmentPicker(run);
    return;
  }
  if (!hasAnyAttackForces()) {
    showErrorThrottled('暂无可用英雄或部队！');
    return;
  }

  const waveBase = run.currentWaveBase;
  const buildings = (waveBase?.buildings || []).map((b, idx) => ({
    id: b.id || `hack_b_${idx}`,
    type: b.type,
    x: b.x,
    y: b.y,
    level: b.level || 1,
  }));

  audio.play('hackGlitch');
  startBattleSession(
    {
      mode: 'hack',
      waveIndex: run.waveIndex,
      activeHacks: run.activeHacks || [],
      buildings,
      playerHeroes: getSquadHeroes(app.state),
      playerArmy: { ...(app.state.army || {}) },
      playerSpells: { ...(app.state.spells || {}) },
      troopLevels: { ...(app.state.troopLevels || {}) },
      commanderLevel: app.state.commanderLevel || 1,
      lootGold: waveBase?.rewardGold || 600,
      lootElixir: waveBase?.rewardElixir || 600,
      rewardChips: waveBase?.rewardChips || 35,
      bonusGems: waveBase?.rewardGems || 0,
      guardians: waveBase?.guardians,
      hasBoss: Boolean(waveBase?.hasBoss),
      opponentName: `第${run.waveIndex}波 · ${waveBase?.name || '秘境据点'}`,
      thLevel: waveBase?.thLevel || getTHLevel(app.state),
    },
    `强化协议已注入（${(run.activeHacks || []).length}项生效），点外圈草地派兵！`
  );
}

function startDefenseBattle() {
  const preview = getFreshDefensePreview();
  const myBuildings = (app.state.buildings || [])
    .filter((b) => b && b.status !== 'building')
    .map((b) => ({
      id: b.id,
      type: b.type,
      x: b.x,
      y: b.y,
      level: b.level || 1,
    }));

  startBattleSession(
    {
      mode: 'defense',
      buildings: myBuildings,
      enemyWave: preview.enemyWave,
      lootGold: preview.rewardGold,
      lootElixir: preview.rewardElixir,
      rewardChips: preview.rewardChips,
      bonusGems: preview.rewardGems,
      levelId: null,
      opponentName: preview.title || '家园防线演练',
      thLevel: getTHLevel(app.state),
    },
    '敌军即将从四周突袭！观察轨道电磁炮与激光壁防线迎敌',
    2500
  );
}

// ---- 创新模式二：6×4 赛博弈战竞技场布阵与对决 ----

function refreshArenaPaintedHexes() {
  const myTraits = getActiveSquadTraits(app.state);
  const enemyTraits = app.arenaOpponent?.activeTraits || [];
  app.arenaPaintedHexes = getArenaPaintedHexes(myTraits, enemyTraits, []);
}

function enterArenaPrep(forceNewOpponent = false) {
  resetCanvasPointers();
  ensureArenaFormationValid(app.state);
  const squad = getSquadHeroes(app.state);
  if (squad.length === 0) {
    showErrorThrottled('请先在英雄酒馆至少上阵 1 名英雄！');
    app.ui.openModal('tavern');
    return;
  }

  const enter = () => {
    getOrCreateArenaOpponent(forceNewOpponent);
    refreshArenaPaintedHexes();

    app.scene = 'arenaPrep';
    app.battle = null;
    app.battleResultShown = false;
    app.arenaSelectedUid = null;
    app.arenaHoverCell = null;
    app.arenaDragUid = null;

    app.ui.clearToasts();
    app.ui.hideBattleTip();
    app.ui.setSceneMode('arenaPrep');
    app.ui.updateArenaPrepHud(app.state, app.arenaOpponent, app.arenaSelectedUid);
    app.ui.updateTutorial(app.state, false, false);
    audio.play('tap');
  };
  if (app.ui && typeof app.ui.playSceneTransition === 'function') {
    app.ui.playSceneTransition(enter);
  } else {
    enter();
  }
}

function startArenaFight() {
  if (app.scene !== 'arenaPrep') return;
  const opp = getOrCreateArenaOpponent(false);
  const allyFormation = getSquadHeroes(app.state);
  if (allyFormation.length === 0) {
    showErrorThrottled('至少需要 1 名弈子出战');
    return;
  }

  startBattleSession(
    {
      mode: 'arena',
      allyFormation,
      enemyFormation: opp.formation,
      paintedHexes: app.arenaPaintedHexes,
      commanderLevel: app.state.commanderLevel || 1,
      lootGold: opp.rewardGold,
      lootElixir: opp.rewardElixir,
      rewardChips: opp.rewardChips,
      opponentName: opp.name,
      opponentTitle: opp.title,
      opponentRating: opp.rating,
      playerRating: app.state.arenaStats?.rating || 1000,
      thLevel: opp.thLevel,
    },
    '开战！英雄攒满蓝条自动释放大招！',
    1100
  );
  // 下次重新匹配新对手
  app.arenaOpponent = null;
}

function handleBattleFinished(result) {
  resetCanvasPointers();
  app.battleResultShown = true;

  if (result.mode === 'hack') {
    const hackAdvance = advanceHackRun(app.state, result);
    if (result.victory) advanceTutorialIfAt(4);
    app.ui.showBattleResult(result, { hackAdvance });
    return;
  }

  if (result.mode === 'arena') {
    const applied = applyArenaResult(app.state, result);
    if (result.victory) {
      audio.play('arenaWin');
      advanceTutorialIfAt(4);
    }
    app.ui.showBattleResult(result, { applied });
    return;
  }

  const applied = applyBattleResult(app.state, result);
  saveState(app.state);
  const promotedLeague = applied?.promotedLeague || null;

  if (result.mode === 'attack' && result.victory) {
    advanceTutorialIfAt(4);
  }

  let nextCampaignId = null;
  if (result.mode === 'attack' && result.levelId != null) {
    const idx = CAMPAIGN_LEVELS.findIndex((l) => l.id === result.levelId);
    if (idx >= 0 && idx + 1 < CAMPAIGN_LEVELS.length) {
      nextCampaignId = CAMPAIGN_LEVELS[idx + 1].id;
    }
  }

  app.ui.showBattleResult(result, { applied, promotedLeague, nextCampaignId });
}

function returnToVillage() {
  const goHome = () => {
    resetCanvasPointers();
    app.battle = null;
    app.battleResultShown = false;
    app.selectedBattleCard = null;
    app.hoverTile = null;
    app.arenaSelectedUid = null;
    app.arenaHoverCell = null;
    app.arenaDragUid = null;
    app.scene = 'village';
    app.ui.setSceneMode('village');
    app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
    syncVillageUiNow();
  };
  if (app.ui && typeof app.ui.playSceneTransition === 'function') {
    app.ui.playSceneTransition(goHome);
  } else {
    goHome();
  }
}

// ==================== 战斗部署（英雄单点 + 兵种长按 0.16s 连发） ====================

const deployHold = {
  active: false,
  pointerId: null,
  troopId: null,
  sx: 0,
  sy: 0,
  startTimer: null,
  repeatTimer: null,
  firedCount: 0,
};

let resetCanvasPointers = () => stopContinuousDeploy();

function tryDeployAtScreen(sx, sy) {
  if (app.scene !== 'battle' || !app.battle || app.battle.finished) return false;
  if (app.battle.mode !== 'attack' && app.battle.mode !== 'hack') return false;

  const card = app.selectedBattleCard;
  if (!card) return false;

  const { gx, gy } = app.renderer.screenToGrid(sx, sy);
  const validHover = card.kind === 'spell' ? true : !app.battle.isForbiddenTile(gx, gy);
  app.hoverTile = { gx, gy, valid: validHover };

  let res;
  if (card.kind === 'hero') {
    res = readResult(app.battle.deployHero(card.uid || card.id, gx, gy));
  } else if (card.kind === 'spell') {
    res = readResult(app.battle.castSpell(card.id, gx, gy));
  } else {
    res = readResult(app.battle.deployTroop(card.id, gx, gy));
  }

  if (!res.ok) {
    showErrorThrottled(res.reason || '此处为城防禁区，请点击外圈可派兵草地！');
    return false;
  }

  app.ui.hideBattleTip();

  const snap = app.battle.getSnapshot();
  app.selectedBattleCard = pickNextAvailableBattleCard(snap, card);
  app.ui.updateBattleHud(snap, app.selectedBattleCard);
  return true;
}

function stopContinuousDeploy() {
  if (deployHold.startTimer) {
    clearTimeout(deployHold.startTimer);
    deployHold.startTimer = null;
  }
  if (deployHold.repeatTimer) {
    clearInterval(deployHold.repeatTimer);
    deployHold.repeatTimer = null;
  }
  deployHold.active = false;
  deployHold.pointerId = null;
  deployHold.troopId = null;
  deployHold.firedCount = 0;
}

// ==================== 跨端触控与键鼠手势系统 ====================

function setupCanvasInput(canvas) {
  const pointers = new Map();
  let gesture = {
    mode: 'idle',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    prevPinchDist: 0,
    prevPinchMidX: 0,
    prevPinchMidY: 0,
  };

  resetCanvasPointers = () => {
    pointers.clear();
    stopContinuousDeploy();
    app.arenaDragUid = null;
    gesture.mode = 'idle';
    gesture.moved = false;
    gesture.prevPinchDist = 0;
  };

  function getLocalPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function findAllyAtArenaCell(col, row) {
    return getSquadHeroes(app.state).find((h) => h.col === col && h.row === row) || null;
  }

  function updatePlacementGhostAt(sx, sy, autoBuildWall = false) {
    const p = app.placement;
    if (!p) return;
    const cfg = BUILDINGS[p.type];
    const size = cfg?.size || 1;
    const { gx, gy } = app.renderer.screenToGrid(sx, sy);
    const maxCoord = GRID_SIZE - size;
    const tx = Math.max(0, Math.min(maxCoord, Math.round(gx - size * 0.5)));
    const ty = Math.max(0, Math.min(maxCoord, Math.round(gy - size * 0.5)));
    const ignoreId = p.mode === 'move' ? p.buildingId : null;
    const valid = canPlaceBuilding(app.state.buildings, tx, ty, size, ignoreId);
    p.gx = tx;
    p.gy = ty;
    p.valid = valid;

    if (autoBuildWall && p.mode === 'build' && p.type === 'wall' && valid) {
      confirmPlacement();
      return;
    }

    audio.play('tap');
    syncVillageUiNow();
  }

  function handleArenaPrepTap(sx, sy) {
    const hitHero = app.renderer.hitTestArenaAllyToken(sx, sy, getSquadHeroes(app.state));
    const cell = hitHero
      ? { col: hitHero.col, row: hitHero.row, valid: true }
      : app.renderer.arenaScreenToCell(sx, sy);
    if (!cell || !cell.valid) {
      app.arenaSelectedUid = null;
      app.ui.updateArenaPrepHud(app.state, app.arenaOpponent, null);
      return;
    }

    const heroHere = findAllyAtArenaCell(cell.col, cell.row);
    if (!app.arenaSelectedUid) {
      if (heroHere) {
        app.arenaSelectedUid = heroHere.uid;
        audio.play('tap');
      }
    } else if (heroHere && heroHere.uid === app.arenaSelectedUid) {
      app.arenaSelectedUid = null;
      audio.play('tap');
    } else {
      const res = readResult(setArenaHeroPos(app.state, app.arenaSelectedUid, cell.col, cell.row));
      if (res.ok) {
        audio.play('deploy');
        app.arenaSelectedUid = null;
      } else {
        showErrorThrottled(res.reason || '无法移动到该战术格');
      }
    }
    app.ui.updateArenaPrepHud(app.state, app.arenaOpponent, app.arenaSelectedUid);
  }

  function handleShortTap(sx, sy) {
    if (app.scene === 'arenaPrep') {
      handleArenaPrepTap(sx, sy);
      return;
    }
    if (app.scene === 'arenaBattle') return;

    if (app.scene === 'battle') {
      if (app.battle && (app.battle.mode === 'attack' || app.battle.mode === 'hack')) {
        tryDeployAtScreen(sx, sy);
      }
      return;
    }

    if (app.placement) {
      updatePlacementGhostAt(sx, sy, true);
      return;
    }

    const bubbleB = app.renderer.hitTestCollectBubble(sx, sy, app.state);
    if (bubbleB) {
      actions.onCollectOne(bubbleB.id);
      return;
    }

    const hitB = app.renderer.hitTestBuilding(sx, sy, app.state.buildings);
    if (hitB) {
      app.selectedBuildingId = hitB.id;
      audio.play('tap');
    } else {
      app.selectedBuildingId = null;
    }
    syncVillageUiNow();
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    audio.unlock();
    if (app.ui.isModalOpen()) return;
    if (app.scene === 'arenaBattle') return;

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // 部分移动端 WebView / 模拟触控不支持 capture，安全忽略
    }
    const pos = getLocalPos(e);
    pointers.set(e.pointerId, pos);

    if (app.scene === 'arenaPrep') {
      gesture.mode = 'arenaPrep';
      gesture.startX = pos.x;
      gesture.startY = pos.y;
      gesture.moved = false;
      const hitHero = app.renderer.hitTestArenaAllyToken(pos.x, pos.y, getSquadHeroes(app.state));
      const cell = hitHero
        ? { col: hitHero.col, row: hitHero.row, valid: true }
        : app.renderer.arenaScreenToCell(pos.x, pos.y);
      app.arenaHoverCell = cell;
      if (hitHero) {
        app.arenaDragUid = hitHero.uid;
      } else if (cell && cell.valid) {
        const h = findAllyAtArenaCell(cell.col, cell.row);
        if (h) app.arenaDragUid = h.uid;
      }
      return;
    }

    if (pointers.size === 1) {
      gesture.mode = 'pending';
      gesture.startX = pos.x;
      gesture.startY = pos.y;
      gesture.lastX = pos.x;
      gesture.lastY = pos.y;
      gesture.moved = false;

      // 进攻 / 黑客模式选中兵种：按住 150ms 开启 0.16s 连发洒兵！
      if (
        app.scene === 'battle' &&
        app.battle &&
        !app.battle.finished &&
        (app.battle.mode === 'attack' || app.battle.mode === 'hack') &&
        app.selectedBattleCard &&
        app.selectedBattleCard.kind === 'troop'
      ) {
        stopContinuousDeploy();
        deployHold.pointerId = e.pointerId;
        deployHold.troopId = app.selectedBattleCard.id;
        deployHold.sx = pos.x;
        deployHold.sy = pos.y;
        deployHold.startTimer = setTimeout(() => {
          if (
            pointers.size !== 1 ||
            gesture.moved ||
            app.ui.isModalOpen() ||
            !app.selectedBattleCard ||
            app.selectedBattleCard.kind !== 'troop' ||
            app.selectedBattleCard.id !== deployHold.troopId
          ) {
            stopContinuousDeploy();
            return;
          }
          deployHold.active = true;
          gesture.mode = 'deployHold';
          if (tryDeployAtScreen(deployHold.sx, deployHold.sy)) {
            deployHold.firedCount++;
          }
          deployHold.repeatTimer = setInterval(() => {
            if (!deployHold.active || pointers.size !== 1 || app.ui.isModalOpen()) {
              stopContinuousDeploy();
              return;
            }
            if (
              !app.selectedBattleCard ||
              app.selectedBattleCard.kind !== 'troop' ||
              app.selectedBattleCard.id !== deployHold.troopId
            ) {
              stopContinuousDeploy();
              return;
            }
            if (tryDeployAtScreen(deployHold.sx, deployHold.sy)) {
              deployHold.firedCount++;
            }
          }, 160);
        }, 150);
      }
    } else if (pointers.size >= 2) {
      stopContinuousDeploy();
      const pts = Array.from(pointers.values());
      gesture.mode = 'pinch';
      gesture.moved = true;
      gesture.prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      gesture.prevPinchMidX = (pts[0].x + pts[1].x) * 0.5;
      gesture.prevPinchMidY = (pts[0].y + pts[1].y) * 0.5;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const pos = getLocalPos(e);

    if (app.scene === 'arenaPrep') {
      app.arenaHoverCell = app.renderer.arenaScreenToCell(pos.x, pos.y);
      if (pointers.has(e.pointerId)) {
        const dist = Math.hypot(pos.x - gesture.startX, pos.y - gesture.startY);
        if (dist > 10) gesture.moved = true;
      }
      return;
    }

    if (app.scene === 'arenaBattle') return;

    if (!pointers.has(e.pointerId)) {
      if (app.scene === 'battle' && app.battle && (app.battle.mode === 'attack' || app.battle.mode === 'hack')) {
        const { gx, gy } = app.renderer.screenToGrid(pos.x, pos.y);
        const valid =
          app.selectedBattleCard?.kind === 'spell' ? true : !app.battle.isForbiddenTile(gx, gy);
        app.hoverTile = { gx, gy, valid };
      }
      return;
    }

    pointers.set(e.pointerId, pos);

    if (pointers.size >= 2 && gesture.mode === 'pinch') {
      const pts = Array.from(pointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      const factor = dist / Math.max(1, gesture.prevPinchDist);

      app.renderer.zoomAt(factor, midX, midY);
      app.renderer.pan(midX - gesture.prevPinchMidX, midY - gesture.prevPinchMidY);

      gesture.prevPinchDist = dist;
      gesture.prevPinchMidX = midX;
      gesture.prevPinchMidY = midY;
      return;
    }

    if (pointers.size === 1) {
      if (gesture.mode === 'deployHold' && deployHold.active) {
        deployHold.sx = pos.x;
        deployHold.sy = pos.y;
        const { gx, gy } = app.renderer.screenToGrid(pos.x, pos.y);
        const valid =
          app.selectedBattleCard?.kind === 'spell' ? true : !app.battle.isForbiddenTile(gx, gy);
        app.hoverTile = { gx, gy, valid };
        return;
      }

      const totalDist = Math.hypot(pos.x - gesture.startX, pos.y - gesture.startY);
      if (!gesture.moved && totalDist > 9) {
        gesture.moved = true;
        gesture.mode = 'pan';
        stopContinuousDeploy();
      }

      if (gesture.mode === 'pan') {
        app.renderer.pan(pos.x - gesture.lastX, pos.y - gesture.lastY);
      }

      gesture.lastX = pos.x;
      gesture.lastY = pos.y;
    }
  });

  function finishPointer(e, cancelled = false) {
    const pos = getLocalPos(e);

    if (app.scene === 'arenaPrep') {
      pointers.delete(e.pointerId);
      if (!cancelled && gesture.moved && app.arenaDragUid) {
        const dropCell = app.renderer.arenaScreenToCell(pos.x, pos.y);
        if (dropCell && dropCell.valid) {
          const res = readResult(setArenaHeroPos(app.state, app.arenaDragUid, dropCell.col, dropCell.row));
          if (res.ok) {
            audio.play('deploy');
            app.arenaSelectedUid = null;
          }
        }
        app.ui.updateArenaPrepHud(app.state, app.arenaOpponent, app.arenaSelectedUid);
      } else if (!cancelled && !gesture.moved) {
        handleArenaPrepTap(pos.x, pos.y);
      }
      app.arenaDragUid = null;
      gesture.mode = 'idle';
      gesture.moved = false;
      return;
    }

    const wasDeployHold = gesture.mode === 'deployHold' && deployHold.active;
    const wasSingleShortTap = !cancelled && pointers.size === 1 && !gesture.moved && !wasDeployHold;

    pointers.delete(e.pointerId);
    if (deployHold.pointerId === e.pointerId) {
      stopContinuousDeploy();
    }

    if (wasSingleShortTap) {
      handleShortTap(pos.x, pos.y);
    }

    if (pointers.size === 0) {
      gesture.mode = 'idle';
      gesture.moved = false;
    } else if (pointers.size === 1) {
      const remain = Array.from(pointers.values())[0];
      gesture.mode = 'pan';
      gesture.lastX = remain.x;
      gesture.lastY = remain.y;
      gesture.moved = true;
    }
  }

  canvas.addEventListener('pointerup', (e) => finishPointer(e, false));
  canvas.addEventListener('pointercancel', (e) => finishPointer(e, true));
  canvas.addEventListener('lostpointercapture', (e) => {
    if (pointers.has(e.pointerId)) finishPointer(e, true);
  });
  window.addEventListener('blur', () => resetCanvasPointers());

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (app.ui.isModalOpen() || app.scene === 'arenaPrep' || app.scene === 'arenaBattle') return;
      e.preventDefault();
      const pos = getLocalPos(e);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      app.renderer.zoomAt(factor, pos.x, pos.y);
    },
    { passive: false }
  );
}

// ==================== UI 回调动作集 ====================

const actions = {
  getState: () => app.state,
  getCurrentScene: () => app.scene,
  getTutorialTargetRect: (kind) => {
    if (!app.renderer || !app.state) return null;
    if (kind === 'goldmine') {
      const bubbleRect = app.renderer.getCollectBubbleScreenRect?.('goldmine');
      if (bubbleRect) return bubbleRect;
      const gm = (app.state.buildings || []).find((b) => b.type === 'goldmine') || app.state.buildings?.[0];
      return gm ? app.renderer.getBuildingScreenRect(gm) : null;
    }
    if (kind === 'townhall') {
      const th = (app.state.buildings || []).find((b) => b.type === 'townhall');
      return th ? app.renderer.getBuildingScreenRect(th) : null;
    }
    return null;
  },
  isAudioEnabled: () => audio.enabled,
  onUiTap: () => {
    audio.unlock();
    audio.play('tap');
  },
  onPlayStarSfx: () => audio.play('star'),

  onToggleAudio: () => {
    audio.unlock();
    audio.setEnabled(!audio.enabled);
    app.ui.updateAudioButton(audio.enabled);
    if (audio.enabled) audio.play('tap');
    app.ui.showToast(audio.enabled ? '音效已开启' : '音效已静音');
  },

  onRecenter: () => {
    audio.play('tap');
    app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
  },

  onClearSelection: () => {
    app.selectedBuildingId = null;
    audio.play('tap');
    syncVillageUiNow();
  },

  onSkipTutorial: () => {
    app.state.tutorialStep = 99;
    saveState(app.state);
    audio.play('tap');
    syncVillageUiNow();
  },

  onClaimTutorialReward: () => {
    const res = readResult(claimTutorialReward(app.state));
    if (!res.ok) return;
    audio.play('victory');
    const th = (app.state.buildings || []).find((b) => b.type === 'townhall');
    if (th) {
      app.renderer.spawnVillageEffect('upgrade', th.x + 1.5, th.y + 1.5, '');
    }
    const xpRes = res.data?.xpResult;
    if (xpRes?.leveledUp) {
      app.ui.showLevelUpBanner(xpRes.newLevel, xpRes);
    }
    app.ui.showToast(
      res.data?.alreadyClaimed
        ? '欢迎回到烽火部落，快升级 2 级大本营进化为【合金石堡】！'
        : '首领拓荒大礼包已入库！攒资源升级 2 级大本营，进化为【合金石堡】！',
      'success'
    );
    syncVillageUiNow();
  },

  onRestartTutorial: () => {
    restartTutorial(app.state);
    app.ui.closeModal(true);
    audio.play('tap');
    app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
    syncVillageUiNow();
  },

  // ---- 弈子酒馆 ----
  onRollHeroShop: (useChip) => {
    const res = readResult(rollHeroShop(app.state, useChip));
    if (!res.ok) {
      showErrorThrottled(res.reason || '刷新商店失败');
      return;
    }
    if (res.data?.isHackedShop) {
      audio.play('hackGlitch');
    } else {
      audio.play('shopRoll');
    }
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  onBuyHeroOffer: (index) => {
    const res = readResult(buyHeroOffer(app.state, index));
    if (!res.ok) {
      showErrorThrottled(res.reason || '无法招募该弈子');
      return;
    }
    const merged = res.data?.merged || [];
    if (merged.length > 0) {
      const top = merged[merged.length - 1];
      audio.play('starUp');
      app.ui.showStarUpBanner(top.heroId, top.newStar);
    } else {
      audio.play('heroBuy');
      const hCfg = HEROES[res.data?.hero?.heroId];
      app.ui.showToast(`已招募「${hCfg ? hCfg.name : '赛博弈子'}」`, 'success');
    }
    advanceTutorialIfAt(3);
    if (app.state.tutorialStep === 4) {
      app.ui.closeModal(true);
    } else {
      app.ui.renderActiveModal(true);
    }
    syncVillageUiNow();
  },

  onToggleHeroSquad: (uid) => {
    const res = readResult(toggleHeroInSquad(app.state, uid));
    if (!res.ok) {
      showErrorThrottled(res.reason || '调整出战小队失败');
      return;
    }
    audio.play('tap');
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  onSellHero: (uid) => {
    const res = readResult(sellHero(app.state, uid));
    if (!res.ok) {
      showErrorThrottled(res.reason || '无法出售该弈子');
      return;
    }
    audio.play('collect');
    app.ui.showToast(`已出售，返还 ${res.data?.refundGold || 0} 金币`, 'info');
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  // ---- 建造 / 升级 / 移动 / 收菜 ----
  onStartBuild: (type) => beginBuildPlacement(type),
  onStartMoveBuilding: (bid) => beginMoveBuilding(bid),
  onCancelPlacement: () => cancelPlacement(),
  onConfirmPlacement: () => confirmPlacement(),

  onRemoveWall: (buildingId) => {
    const b = app.state.buildings.find((x) => x.id === buildingId);
    const res = readResult(removeBuildingWall(app.state, buildingId));
    if (!res.ok) {
      showErrorThrottled(res.reason || '无法拆除该能量石墙');
      return;
    }
    saveState(app.state);
    audio.play('wallBreak');
    if (b) {
      app.renderer.spawnVillageEffect('collectGold', b.x + 0.5, b.y + 0.5, `+${res.data?.refundGold || 0}`);
    }
    app.selectedBuildingId = null;
    app.ui.showToast(`已拆除能量石墙，返还 ${res.data?.refundGold || 0} 金币`, 'info');
    syncVillageUiNow();
  },

  onUpgradeBuilding: (buildingId) => {
    const b = app.state.buildings.find((x) => x.id === buildingId);
    const res = readResult(startUpgrade(app.state, buildingId));
    if (!res.ok) {
      showErrorThrottled(res.reason || '资源不足或建筑工人正忙');
      return;
    }
    saveState(app.state);
    audio.play('build');
    if (b) {
      const cfg = BUILDINGS[b.type];
      const sz = cfg?.size || 2;
      const isInstantUp = b.status === 'idle';
      app.renderer.spawnVillageEffect(isInstantUp ? 'buildDone' : 'upgrade', b.x + sz * 0.5, b.y + sz * 0.5, isInstantUp ? '' : '升级中');
      if (isInstantUp) {
        const xpAdd = Number(res.data?.xpGained || res.data?.xpResult?.xpAdded || 0);
        app.ui.showToast(`${cfg?.name || '建筑'} 升至 ${b.level}级！${xpAdd > 0 ? ` 经验+${xpAdd}` : ''}`, 'success');
        if (res.data?.xpResult?.leveledUp) {
          app.ui.showLevelUpBanner(res.data.xpResult.newLevel, res.data.xpResult);
        }
      }
    }
    syncVillageUiNow();
  },

  onInstantFinish: (buildingId) => {
    const b = app.state.buildings.find((x) => x.id === buildingId);
    const wasUpgrade = b?.status === 'upgrading';
    const res = readResult(instantFinish(app.state, buildingId));
    if (!res.ok) {
      showErrorThrottled(res.reason || '晶体宝石不足');
      return;
    }
    saveState(app.state);
    audio.play('upgradeComplete');
    const xpRes = res.data?.xpResult || null;
    const xpGained = Number(res.data?.xpGained ?? xpRes?.xpAdded ?? 0);
    const leveledUp = Boolean(xpRes?.leveledUp || (xpRes?.levelsGained || 0) > 0);
    if (b) {
      const cfg = BUILDINGS[b.type];
      const sz = cfg?.size || 2;
      app.renderer.spawnVillageEffect('buildDone', b.x + sz * 0.5, b.y + sz * 0.5, '');
      if (b.type === 'townhall' && wasUpgrade) {
        app.ui.showTownhallEvoBanner(b.level);
      } else if (leveledUp) {
        app.ui.showLevelUpBanner(xpRes?.newLevel ?? app.state.commanderLevel, xpRes);
      }
      const xpSuffix = xpGained > 0 ? ` 经验+${xpGained}` : '';
      app.ui.showToast(`${cfg?.name || '建筑'} 加速完工！${xpSuffix}`, 'success');
    } else {
      app.ui.showToast('加速完工！', 'success');
    }
    syncVillageUiNow();
  },

  onCollectOne: (buildingId) => {
    const b = app.state.buildings.find((x) => x.id === buildingId);
    if (!b) return;
    const res = readResult(collectResource(app.state, buildingId));
    if (!res.ok) {
      showErrorThrottled(res.reason || '仓库已满或暂无可收取资源');
      return;
    }
    saveState(app.state);
    audio.play('collect');
    const gained = res.data?.amount ?? 0;
    const effectType = b.type === 'goldmine' ? 'collectGold' : 'collectElixir';
    app.renderer.spawnVillageEffect(effectType, b.x + 1, b.y + 1, gained > 0 ? `+${formatNum(gained)}` : '已收取');
    syncVillageUiNow();
  },

  onCollectAll: () => {
    const res = readResult(collectAllResources(app.state));
    if (!res.ok) {
      showErrorThrottled(res.reason || '暂无可收取资源或仓库已满');
      return;
    }
    const g = Math.floor(res.data?.gold || 0);
    const e = Math.floor(res.data?.elixir || 0);
    if (g <= 0 && e <= 0) {
      app.ui.showToast('仓库已满，升级储金罐或圣水瓶提升上限');
      return;
    }
    saveState(app.state);
    audio.play('collect');
    for (const b of app.state.buildings) {
      if (b.type === 'goldmine' && g > 0) {
        app.renderer.spawnVillageEffect('collectGold', b.x + 1, b.y + 1, `+${formatNum(g)}`);
        break;
      }
    }
    for (const b of app.state.buildings) {
      if (b.type === 'collector' && e > 0) {
        app.renderer.spawnVillageEffect('collectElixir', b.x + 1, b.y + 1, `+${formatNum(e)}`);
        break;
      }
    }
    const parts = [];
    if (g > 0) parts.push(`金币 +${formatNum(g)}`);
    if (e > 0) parts.push(`圣水 +${formatNum(e)}`);
    app.ui.showToast(`已收取 ${parts.join('，')}`, 'success');
    syncVillageUiNow();
  },

  // ---- 兵营与科技 ----
  onTrainTroop: (troopId, count) => {
    const res = readResult(trainTroop(app.state, troopId, count));
    if (!res.ok) {
      showErrorThrottled(res.reason || '能源不足或兵营已满');
      return;
    }
    saveState(app.state);
    audio.play('tap');
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  onCancelTrain: (queueIndex) => {
    const res = readResult(cancelTrain(app.state, queueIndex));
    if (!res.ok) {
      showErrorThrottled(res.reason || '无法取消该训练队列');
      return;
    }
    saveState(app.state);
    audio.play('tap');
    app.ui.showToast(`已取消训练，退回 ${formatNum(res.data?.refundElixir || 0)} 圣水`, 'info');
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  onQuickTrain: () => {
    const res = readResult(quickTrainPreset(app.state));
    if (!res.ok) {
      showErrorThrottled(res.reason || '兵营已满或能源不足');
      return;
    }
    saveState(app.state);
    audio.play('build');
    const added = res.data?.queuedCount ?? 0;
    app.ui.showToast(added > 0 ? `已加入 ${added} 名部落士兵开始训练！` : '已补满均衡作战编队！', 'success');
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  onBrewSpell: (spellId) => {
    const res = readResult(brewSpell(app.state, spellId));
    if (!res.ok) {
      showErrorThrottled(res.reason || '协议槽位已满或能源不足');
      return;
    }
    saveState(app.state);
    audio.play('spell');
    app.ui.showToast(`已配制「${SPELLS[spellId]?.name || '部落法术'}」`, 'success');
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  onUpgradeTroop: (troopId) => {
    const res = readResult(upgradeTroop(app.state, troopId));
    if (!res.ok) {
      showErrorThrottled(res.reason || '能源不足或条件未满足');
      return;
    }
    saveState(app.state);
    audio.play('upgradeComplete');
    const lv = app.state.troopLevels?.[troopId] || 2;
    const xpAdd = Number(res.data?.xpGained || res.data?.xpResult?.xpAdded || 0);
    app.ui.showToast(`${TROOPS[troopId]?.name || '兵种'} 升级至 ${lv}级！${xpAdd > 0 ? ` 经验+${xpAdd}` : ''}`, 'success');
    if (res.data?.xpResult?.leveledUp) {
      app.ui.showLevelUpBanner(res.data.xpResult.newLevel, res.data.xpResult);
    }
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  // ---- 五大出征模式 ----
  getCurrentRaidTarget: () => getOrCreateRaidTarget(false),
  getRaidRerollCost: () => RAID_REROLL_COST,
  onRerollRaid: () => {
    if ((app.state.gold || 0) < RAID_REROLL_COST) {
      showErrorThrottled(`更换目标需要 ${RAID_REROLL_COST} 金币`);
      return;
    }
    app.state.gold -= RAID_REROLL_COST;
    saveState(app.state);
    audio.play('tap');
    getOrCreateRaidTarget(true);
    app.ui.renderActiveModal(false);
    syncVillageUiNow();
  },

  onStartCampaign: (levelId) => startCampaignBattle(levelId),
  onStartRaid: () => startRaidBattle(),
  getDefenseWavePreview: () => getFreshDefensePreview(),
  onStartDefense: () => startDefenseBattle(),

  onStartHackRun: () => {
    const res = readResult(startHackRun(app.state));
    if (!res.ok) {
      showErrorThrottled(res.reason || '启动黑客入侵协议失败');
      return;
    }
    audio.play('hackGlitch');
    app.ui.showHackAugmentPicker(app.state.hackRun);
  },

  onOpenHackPicker: () => {
    if (app.state.hackRun && app.state.hackRun.active) {
      if (app.state.hackRun.pendingChoices?.length > 0) {
        audio.play('hackGlitch');
        app.ui.showHackAugmentPicker(app.state.hackRun);
      } else {
        launchCurrentHackWave();
      }
    }
  },

  onPickHackAugment: (augmentId) => {
    const res = readResult(pickHackAugment(app.state, augmentId));
    if (!res.ok) {
      showErrorThrottled(res.reason || '注入黑客协议失败');
      return;
    }
    app.ui.hideHackPicker();
    audio.play('spell');
    launchCurrentHackWave();
  },

  onRerollHackChoices: () => {
    const res = readResult(rerollHackChoices(app.state));
    if (!res.ok) {
      showErrorThrottled(res.reason || '本波已无法刷新');
      return;
    }
    audio.play('shopRoll');
    app.ui.showHackAugmentPicker(app.state.hackRun);
  },

  onLaunchHackWave: () => launchCurrentHackWave(),

  onAbandonHackRun: () => {
    abandonHackRun(app.state);
    audio.play('tap');
    app.ui.renderActiveModal(false);
  },

  getCurrentArenaOpponent: () => getOrCreateArenaOpponent(false),
  onEnterArenaPrep: (forceNew = false) => enterArenaPrep(forceNew),
  onExitArenaPrep: () => returnToVillage(),
  onRerollArenaOpponent: () => {
    getOrCreateArenaOpponent(true);
    refreshArenaPaintedHexes();
    audio.play('shopRoll');
    app.ui.updateArenaPrepHud(app.state, app.arenaOpponent, app.arenaSelectedUid);
  },
  onStartArenaFight: () => startArenaFight(),

  // ---- 任务与存档 ----
  onClaimQuest: (questId) => {
    const res = readResult(claimQuest(app.state, questId));
    if (!res.ok) {
      showErrorThrottled(res.reason || '任务尚未达成');
      return;
    }
    saveState(app.state);
    audio.play('star');
    app.ui.showToast('任务奖励已发放！', 'success');
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  onImportSave: (code) => {
    if (!code) {
      showErrorThrottled('请先粘贴存档码');
      return;
    }
    const res = importSaveCode(code);
    const parsedState = res && res.buildings ? res : res?.state || null;
    if (!parsedState || !Array.isArray(parsedState.buildings)) {
      showErrorThrottled((res && (res.reason || res.error)) || '存档码无效或已损坏');
      return;
    }
    app.state = parsedState;
    saveState(app.state);
    app.selectedBuildingId = null;
    app.placement = null;
    app.raidTarget = null;
    app.arenaOpponent = null;
    audio.play('upgradeComplete');
    app.ui.closeModal(true);
    app.ui.showToast('档案已恢复成功！', 'success');
    app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
    syncVillageUiNow();
  },

  onResetGame: () => {
    app.state = resetState();
    app.selectedBuildingId = null;
    app.placement = null;
    app.raidTarget = null;
    app.arenaOpponent = null;
    audio.play('tap');
    app.ui.closeModal(true);
    app.ui.showToast('部落存档已重置，欢迎重新起航！', 'success');
    app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
    syncVillageUiNow();
  },

  // ---- 战斗内控制 ----
  onSelectBattleCard: (card) => {
    if (!app.battle || (app.battle.mode !== 'attack' && app.battle.mode !== 'hack')) return;
    const snap = app.battle.getSnapshot();
    let available = false;
    if (card.kind === 'hero') {
      available = (snap.remainingHeroes || []).some((h) => h.uid === card.uid || h.heroId === card.id);
    } else if (card.kind === 'spell') {
      available = (snap.remainingSpells?.[card.id] || 0) > 0;
    } else {
      available = (snap.remainingArmy?.[card.id] || 0) > 0;
    }
    if (!available) {
      showErrorThrottled('该单位已全部投入战场');
      return;
    }
    app.selectedBattleCard = card;
    audio.play('tap');
    app.ui.updateBattleHud(snap, app.selectedBattleCard);
  },

  onToggleBattleSpeed: () => {
    if (!app.battle || app.battle.finished) return;
    const next = app.battle.speed === 1 ? 2 : 1;
    app.battle.setSpeed(next);
    audio.play('tap');
    app.ui.updateBattleHud(app.battle.getSnapshot(), app.selectedBattleCard);
  },

  onRequestSurrender: () => {
    if (app.scene === 'arenaPrep') {
      returnToVillage();
      return;
    }
    if (!app.battle || app.battle.finished) return;
    const isDef = app.battle.mode === 'defense';
    const isArena = app.battle.mode === 'arena';
    app.ui.showConfirmDialog({
      title: isArena ? '退出本场弈战？' : isDef ? '结束防线演练？' : '确认撤退？',
      message: isArena
        ? '提前退出将判为惜败，仍可领取少量实战芯片补贴。'
        : isDef
          ? '提前结束将按未守住结算，不会损失你金库原有资源。'
          : '立即撤退将按当前已掠夺资源与摧毁星数进行结算。',
      confirmText: isArena || isDef ? '确认结束' : '确认撤退',
      confirmStyle: 'btn-red',
      onConfirm: () => {
        if (app.battle && !app.battle.finished) {
          app.battle.surrender();
        }
      },
    });
  },

  onReturnVillage: () => returnToVillage(),
};

// ==================== 主循环 ====================

function mainLoop(perfNow) {
  const dtSec = app.lastFrameMs ? Math.min(0.1, (perfNow - app.lastFrameMs) / 1000) : 0.016;
  app.lastFrameMs = perfNow;
  const nowMs = Date.now();

  if (app.scene === 'village') {
    if (nowMs - app.lastTickMs >= 250) {
      app.lastTickMs = nowMs;
      const tickRes = tickState(app.state, nowMs);
      if (tickRes) {
        if (tickRes.completedBuilds && tickRes.completedBuilds.length > 0) {
          audio.play('upgradeComplete');
          let shownSpecialBanner = false;
          for (const cb of tickRes.completedBuilds) {
            const b =
              typeof cb === 'object'
                ? app.state.buildings.find((x) => x.id === cb.id) || cb
                : app.state.buildings.find((x) => x.id === cb);
            if (b) {
              const cfg = BUILDINGS[b.type];
              const sz = cfg?.size || 2;
              const isUpgrade = Boolean(typeof cb === 'object' && cb.wasUpgrade);
              const cbXp = Number((typeof cb === 'object' && cb.xpGained) || tickRes.commanderXpGained || 0);
              const xpTag = cbXp > 0 ? ` 经验+${cbXp}` : '';
              const toastText = isUpgrade
                ? `${cfg?.name || '建筑'} 升至 ${b.level}级！${xpTag}`
                : `${cfg?.name || '建筑'} 建造完工！${xpTag}`;
              // 画布仅播烟花光效，文字交由顶部单一 Toast，避免文字叠压
              app.renderer.spawnVillageEffect('buildDone', b.x + sz * 0.5, b.y + sz * 0.5, '');
              app.ui.showToast(toastText, 'success');
              if (b.type === 'townhall' && isUpgrade) {
                app.ui.showTownhallEvoBanner(b.level);
                shownSpecialBanner = true;
              }
            }
          }
          const levelUps = Array.isArray(tickRes.commanderLevelUps) ? tickRes.commanderLevelUps : [];
          if (levelUps.length > 0 && !shownSpecialBanner) {
            const topUp = levelUps[levelUps.length - 1];
            app.ui.showLevelUpBanner(topUp.level ?? app.state.commanderLevel, topUp);
          }
          if (app.ui.activeModal) app.ui.renderActiveModal(true);
        }
        if (tickRes.completedTroops && tickRes.completedTroops.length > 0) {
          if (app.ui.activeModal && app.ui.activeModal.kind === 'army') {
            app.ui.renderActiveModal(true);
          }
        }
        if (tickRes.changed) {
          saveState(app.state);
        }
      }
    }

    const viewCtx = getVillageViewCtx(nowMs);
    app.renderer.renderVillage(app.state, viewCtx);

    if (nowMs - app.lastHudSyncMs >= 120) {
      app.lastHudSyncMs = nowMs;
      app.ui.updateVillageHud(app.state, viewCtx);
    }
  } else if (app.scene === 'arenaPrep') {
    const myUnits = getSquadHeroes(app.state).map((h) => ({
      uid: h.uid,
      heroId: h.heroId,
      star: h.star,
      col: h.col,
      row: h.row,
      team: 'ally',
      maxMana: HEROES[h.heroId]?.maxMana || 100,
      mana: HEROES[h.heroId]?.startMana || 0,
    }));
    const enemyUnits = (app.arenaOpponent?.formation || []).map((e, i) => ({
      uid: `enemy_prep_${i}`,
      heroId: e.heroId,
      star: e.star || 1,
      col: e.col,
      row: e.row,
      team: 'enemy',
      maxMana: HEROES[e.heroId]?.maxMana || 100,
      mana: HEROES[e.heroId]?.startMana || 0,
    }));

    const selHero = app.arenaSelectedUid ? myUnits.find((u) => u.uid === app.arenaSelectedUid) : null;
    app.renderer.renderArena(
      { phase: 'prep', paintedHexes: app.arenaPaintedHexes },
      {
        phase: 'prep',
        prepUnits: [...myUnits, ...enemyUnits],
        paintedHexes: app.arenaPaintedHexes,
        hoverCell: app.arenaHoverCell,
        selectedCell: selHero ? { col: selHero.col, row: selHero.row } : null,
        selectedUid: app.arenaSelectedUid,
        nowMs,
      }
    );
  } else if ((app.scene === 'battle' || app.scene === 'arenaBattle') && app.battle) {
    if (!app.battle.finished) {
      app.battle.update(dtSec);
    }

    const sfxList = app.battle.consumeSfx();
    for (const sfx of sfxList) {
      audio.play(sfx);
    }

    const snap = app.battle.getSnapshot();
    if (app.scene === 'arenaBattle') {
      app.renderer.renderArena(snap, { phase: 'battle', nowMs });
    } else {
      const showForbidden =
        (snap.mode === 'attack' || snap.mode === 'hack') &&
        !snap.finished &&
        Boolean(app.selectedBattleCard && app.selectedBattleCard.kind !== 'spell');

      app.renderer.renderBattle(snap, {
        selectedCard: app.selectedBattleCard,
        hoverTile: app.hoverTile,
        showForbidden,
        nowMs,
      });
    }

    app.ui.updateBattleHud(snap, app.selectedBattleCard);

    if (snap.finished && !app.battleResultShown && snap.result) {
      handleBattleFinished(snap.result);
    }
  }

  requestAnimationFrame(mainLoop);
}

// ==================== 初始化启动 ====================

function boot() {
  const canvas = document.getElementById('game-canvas');
  app.state = loadState();
  app.renderer = new GameRenderer(canvas);
  app.ui = new UIController(actions);

  const initTick = tickState(app.state, Date.now());
  saveState(app.state);

  app.renderer.resize();
  app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);

  let resizeTimer = null;
  const handleViewportChange = () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      app.renderer.resize();
      if (app.scene === 'village' || app.scene === 'battle') {
        app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5, undefined, app.scene === 'battle');
      }
      app.ui.syncRotateHint();
      syncVillageUiNow();
    }, 80);
  };
  window.addEventListener('resize', handleViewportChange);
  window.addEventListener('orientationchange', handleViewportChange);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resetCanvasPointers();
      saveState(app.state);
    } else if (app.scene === 'village') {
      const resumed = tickState(app.state, Date.now());
      saveState(app.state);
      if (resumed && resumed.offlineSummary) {
        app.ui.showOfflineSummary(resumed.offlineSummary);
      }
      syncVillageUiNow();
    }
  });

  window.addEventListener('beforeunload', () => {
    saveState(app.state);
  });
  window.addEventListener('pagehide', () => {
    saveState(app.state);
  });

  setupCanvasInput(canvas);
  app.ui.updateAudioButton(audio.enabled);
  app.ui.setSceneMode('village');
  syncVillageUiNow();

  if (initTick && initTick.offlineSummary) {
    app.ui.showOfflineSummary(initTick.offlineSummary);
  }

  window.__CLASH_APP__ = {
    getState: () => app.state,
    getScene: () => app.scene,
    getBattleSnapshot: () => (app.battle ? app.battle.getSnapshot() : null),
    openModal: (k, t) => app.ui.openModal(k, t),
    syncUi: () => syncVillageUiNow(),
    selectBuilding: (id) => {
      app.selectedBuildingId = id || null;
      syncVillageUiNow();
    },
  };

  requestAnimationFrame(mainLoop);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
