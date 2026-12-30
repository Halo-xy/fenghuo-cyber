/**
 * 《烽火部落 · 赛博之城》5.0 单主线主应用总控
 * 专注：从零建城 1~5 级赛博城堡演进 / 金铲铲赛博英雄酒馆合星 / 攻城打怪与守城通关
 */

import {
  GRID_SIZE,
  TOWNHALL_TIERS,
  TUTORIAL_STEPS,
  MILESTONE_GUIDES,
  BUILDINGS,
  OBSTACLES,
  TROOPS,
  SPELLS,
  HEROES,
  CAMPAIGN_LEVELS,
  RAID_REROLL_COST,
  INTRO_REVENGE_OUTPOST,
  INTRO_REVENGE_FORCES,
  generateRaidBase,
  generateDefenseWave,
} from './config.js';
import {
  isForceLandscape,
  isTextInputFocused,
  syncForceLandscape,
  syncKeyboardCompactInput,
  mapViewportPointToStage,
  mapViewportRectToStage,
  tryLockNativeLandscape,
} from './viewport.js';
import {
  hasAnyLocalSave,
  recoverStateFromIndexedDB,
  createInitialState,
  loadState,
  saveState,
  resetState,
  importSaveCode,
  tickState,
  getTHLevel,
  getStorageCaps,
  getBusyBuilders,
  getBuildingCount,
  hasBuiltBuilding,
  getArmyUsed,
  getNextBuildCost,
  canPlaceBuilding,
  findNearestValidSpot as findSpacedValidSpot,
  startBuild,
  startUpgrade,
  instantFinish,
  moveBuilding,
  removeBuildingWall,
  clearObstacle,
  setVillageName,
  collectResource,
  collectAllResources,
  trainTroop,
  cancelTrain,
  quickTrainPreset,
  instantFillArmyTroops,
  brewSpell,
  upgradeTroop,
  getSquadHeroes,
  rollHeroShop,
  toggleHeroShopLock,
  buyHeroOffer,
  sellHero,
  toggleHeroInSquad,
  applyBattleResult,
  claimQuest,
  claimTutorialReward,
  restartTutorial,
  isGuideSeen,
  markGuideSeen,
  resetMilestoneGuides,
  getPoppyNextStep,
} from './state.js';
import { audio } from './audio.js';
import { BattleEngine } from './battle.js';
import { GameRenderer } from './renderer.js';
import { UIController, formatNum } from './ui.js';

// ==================== 全局运行态 ====================

const app = {
  state: null,
  savedRealState: null,
  renderer: null,
  ui: null,
  scene: 'village', // 'village' | 'battle'
  battle: null,
  battleResultShown: false,
  selectedBuildingId: null,
  selectedObstacleId: null,
  placement: null, // { mode: 'build'|'move', type, buildingId?, gx, gy, valid, lastWallPos? }
  dragMove: null, // { buildingId, type, size, origX, origY, gx, gy, valid }
  selectedBattleCard: null, // { kind: 'hero'|'troop'|'spell', id, uid? }
  selectedBattleBuildingId: null,
  _sceneTransitioning: false,
  hoverTile: null, // { gx, gy, valid }
  raidTarget: null,
  defensePreview: null,
  // 封面与 5 幕开场剧本运行态
  splashOpen: true,
  splashReady: false,
  splashProgressRaf: null,
  builderFocusIdx: 0,
  pendingOfflineSummary: null,
  introPhase: '', // '' | 'welcome' | 'alarm' | 'raid_won'
  introTimer: null,
  introRaid: null, // 主城实时遇袭守家演出状态
  tutBattleStage: 1, // 第 3 幕攻城三连微步：1=派肉盾 2=派输出 3=亮2秒三星法则
  tutBattleStage3Until: 0,
  tut6ObsPanned: false,
  battleForbiddenTaps: 0,
  battleGreenPulseUntil: 0,
  namingPromptShown: false,
  lastFrameMs: 0,
  lastHudSyncMs: 0,
  lastTickMs: 0,
  lastErrorToastMs: 0,
};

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

function clearIntroTimers() {
  if (app.introTimer) {
    clearTimeout(app.introTimer);
    app.introTimer = null;
  }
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
  if (!app.state) return false;
  let changed = false;
  // 第 4 幕（step 3）：金矿 + 圣水井 + 亲手收菜至少 1 次 + 赛博兵营 + 亲手练出至少 1 名小兵 -> 第 5 幕英雄酒馆（step 4）
  if (
    app.state.tutorialStep === 3 &&
    hasBuiltBuilding(app.state, 'goldmine') &&
    hasBuiltBuilding(app.state, 'collector') &&
    (app.state.stats?.resourcesCollected || 0) >= 1 &&
    hasBuiltBuilding(app.state, 'barracks') &&
    (getArmyUsed(app.state) >= 1 || (app.state.stats?.troopsTrained || 0) >= 1)
  ) {
    app.state.tutorialStep = 4;
    changed = true;
  }
  // 第 5 幕（step 4）酒馆资源保底：买完第 1 位英雄后保证至少有 1 次免费刷牌 + 足够金币招募第 2 位羁绊英雄，纯小白绝不卡死
  if (
    app.state.tutorialStep === 4 &&
    hasBuiltBuilding(app.state, 'tavern') &&
    (app.state.heroBench || []).length === 1
  ) {
    if (app.state.shop && (app.state.shop.freeRerolls || 0) < 1 && !app.state.guidesSeen?.tut5_synergy_rolled) {
      app.state.shop.freeRerolls = 1;
      changed = true;
    }
    if ((app.state.gold || 0) < 220) {
      app.state.gold = 260;
      changed = true;
    }
  }
  // 第 6 幕（step 5）布阵城墙连铺完成 2 段后，自动轻带镜头望向边缘灌木丛一次，提示清理白赚 1~3 颗宝石
  if (
    app.state.tutorialStep === 5 &&
    getBuildingCount(app.state, 'wall') >= 2 &&
    !app.tut6ObsPanned &&
    app.scene === 'village'
  ) {
    app.tut6ObsPanned = true;
    app.placement = null;
    const obs = (app.state.obstacles || []).find((o) => o.kind === 'bush') || (app.state.obstacles || [])[0];
    if (obs && app.renderer) {
      const sz = obs.size || OBSTACLES[obs.kind]?.size || 1;
      app.selectedObstacleId = obs.id;
      app.selectedBuildingId = null;
      app.renderer.centerOnGrid(obs.x + sz * 0.5, obs.y + sz * 0.5, Math.max(app.renderer.camera.zoom, 1.45));
    }
  }
  if (changed && shouldSave) {
    saveState(app.state);
  }
  return changed;
}

function maybeTriggerMilestone(key, delayMs = 0) {
  if (!app.state || !key || !MILESTONE_GUIDES[key]) return;
  if (app.state.tutorialStep < 99 || app.state.__isDemoSandbox) return;
  if (isGuideSeen(app.state, key)) return;
  const run = () => {
    if (!app.state || app.scene !== 'village' || app.splashOpen) return;
    if (isGuideSeen(app.state, key)) return;
    markGuideSeen(app.state, key);
    app.ui.showMilestoneCard(MILESTONE_GUIDES[key]);
  };
  if (delayMs > 0) setTimeout(run, delayMs);
  else run();
}

function executeGuideAction(actionId) {
  if (!app.state || app.scene !== 'village') return;
  app.ui.hideMilestoneCard();
  audio.play('tap');
  switch (actionId) {
    case 'collectAll':
      actions.onCollectAll();
      break;
    case 'openShopResource':
      app.ui.openModal('shop', 'resource');
      break;
    case 'openShopArmy':
      app.ui.openModal('shop', 'army');
      break;
    case 'openShopDefense':
      app.ui.openModal('shop', 'defense');
      break;
    case 'openTavern':
      if (!hasBuiltBuilding(app.state, 'tavern')) app.ui.openModal('shop', 'army');
      else app.ui.openModal('tavern', 'shop');
      break;
    case 'openCodex':
      app.ui.openModal('tavern', 'codex');
      break;
    case 'openArmy':
      if (!hasBuiltBuilding(app.state, 'barracks')) app.ui.openModal('shop', 'army');
      else app.ui.openModal('army', 'train');
      break;
    case 'openSpells':
      if (!hasBuiltBuilding(app.state, 'barracks')) app.ui.openModal('shop', 'army');
      else app.ui.openModal('army', 'spells');
      break;
    case 'focusTownhall': {
      app.ui.closeModal(true);
      const th = (app.state.buildings || []).find((b) => b.type === 'townhall');
      if (th) {
        app.selectedBuildingId = th.id;
        app.selectedObstacleId = null;
        app.renderer.centerOnGrid(th.x + 1.5, th.y + 1.5, Math.max(app.renderer.camera.zoom, 1.5));
        app.renderer.triggerBuildingTap(th.id);
        syncVillageUiNow();
      }
      break;
    }
    case 'openCampaign':
      app.ui.openModal('attack', 'campaign');
      break;
    case 'openRaid':
      app.ui.openModal('attack', 'raid');
      break;
    case 'startIntroDemo':
      enterIntroDemoSandbox({ fromBoot: false, skipSplash: true });
      break;
    case 'resetMilestones': {
      resetMilestoneGuides(app.state);
      app.ui.showToast('已重置阶段微提示！接下来再遇到升本、BOSS关或满仓时会重新弹出提示', 'success');
      break;
    }
    default:
      break;
  }
}

function pulseHudResourceBar(kind) {
  const sel = kind === 'elixir' ? '.res-elixir' : '.res-gold';
  const el = document.querySelector(sel);
  if (!el) return;
  el.classList.remove('is-collecting');
  void el.offsetWidth;
  el.classList.add('is-collecting');
  setTimeout(() => el.classList.remove('is-collecting'), 420);
}

function launchCollectFlyTokens(fromGx, fromGy, kind, amount) {
  if (!app.renderer || !app.renderer.canvas) return;
  const targetEl = document.querySelector(kind === 'elixir' ? '.res-elixir .res-icon' : '.res-gold .res-icon')
    || document.getElementById(kind === 'elixir' ? 'bar-elixir-fill' : 'bar-gold-fill');
  let tx = null;
  let ty = null;
  if (targetEl) {
    const cRect = app.renderer.canvas.getBoundingClientRect();
    const mapped = mapViewportRectToStage(targetEl.getBoundingClientRect(), cRect);
    if (mapped) {
      tx = mapped.left + mapped.width * 0.5;
      ty = mapped.top + mapped.height * 0.5;
    }
  }
  const count = amount >= 120 ? 7 : amount >= 40 ? 5 : 4;
  app.renderer.spawnFlyTokens(fromGx, fromGy, kind, tx, ty, count);
  setTimeout(() => pulseHudResourceBar(kind), 320);
}

// ==================== 第 1~2 幕主城实时遇袭守家演出控制器 ====================

function spawnIntroRaidScouts() {
  const th = (app.state?.buildings || []).find((b) => b.type === 'townhall');
  const cx = (th?.x ?? Math.floor((GRID_SIZE - 3) / 2)) + 1.5;
  const cy = (th?.y ?? Math.floor((GRID_SIZE - 3) / 2)) + 1.5;
  const maxG = GRID_SIZE - 2.2;
  const slots = [
    { sx: Math.min(maxG, cx + 12.2), sy: cy - 2.4, rx: Math.min(maxG - 1.2, cx + 7.6), ry: cy - 2.0 },
    { sx: Math.min(maxG, cx + 13.0), sy: cy - 0.3, rx: Math.min(maxG - 0.8, cx + 8.1), ry: cy - 0.2 },
    { sx: Math.min(maxG, cx + 12.6), sy: cy + 2.1, rx: Math.min(maxG - 1.2, cx + 7.7), ry: cy + 1.9 },
    { sx: Math.min(maxG, cx + 13.4), sy: cy + 0.9, rx: Math.min(maxG - 0.5, cx + 8.6), ry: cy + 0.9 },
  ];
  app.introRaid = {
    state: 'approaching', // 'approaching' | 'taunting' | 'charging' | 'won'
    showWarningArrows: true,
    fireCooldown: 0.25,
    cannonRecoils: {},
    cannonMuzzles: {},
    cannonAngles: {},
    enemies: slots.map((s, idx) => ({
      id: `intro_scout_${idx}`,
      isMonster: true,
      isBoss: false,
      troopId: 'scout',
      monsterId: 'scout',
      team: 'enemy',
      name: '侦察小怪',
      x: s.sx,
      y: s.sy,
      rallyX: s.rx,
      rallyY: s.ry,
      facing: Math.atan2(cy - s.sy, cx - s.sx),
      state: 'move',
      hp: 100,
      maxHp: 100,
      _speed: 3.9,
      _range: 1.0,
      spawnAge: 1,
      spawnDur: 0.1,
      walkPhase: idx * 0.9,
      attackAnim: 0,
      hitFlash: 0,
    })),
    projectiles: [],
    effects: [],
    floatingTexts: [],
  };
}

function triggerIntroAlarmAct1() {
  if (!app.state || app.state.tutorialStep !== 0 || app.scene !== 'village') return;
  clearIntroTimers();
  app.renderer?.preloadStage2?.();
  app.introPhase = 'alarm';
  spawnIntroRaidScouts();
  audio.play('alarm');
  syncVillageUiNow();
}

function beginIntroAct1Sequence() {
  if (!app.state || app.scene !== 'village') return;
  clearIntroTimers();
  if (app.state.tutorialStep === 0) {
    app.introPhase = 'welcome';
    app.introRaid = null;
    syncVillageUiNow();
  } else if (app.state.tutorialStep === 1) {
    // 刷新后恰处第 2 幕：若未建炮且无侦察怪则补出集结敌军
    if (!app.introRaid && getBuildingCount(app.state, 'cannon') < 1) {
      spawnIntroRaidScouts();
      app.introRaid.state = 'taunting';
      for (const e of app.introRaid.enemies) {
        e.x = e.rallyX;
        e.y = e.rallyY;
        e.state = 'idle';
      }
    }
    syncVillageUiNow();
  } else if (app.state.tutorialStep === 6) {
    openNamingCeremonyIfReady();
  }
}

function triggerIntroRaidCharge() {
  if (!app.state || app.state.tutorialStep !== 1) return;
  if (!app.introRaid) {
    spawnIntroRaidScouts();
    for (const e of app.introRaid.enemies) {
      e.x = e.rallyX;
      e.y = e.rallyY;
    }
  }
  if (app.introRaid.state === 'won') return;
  app.selectedBuildingId = null;
  app.selectedObstacleId = null;
  app.introRaid.state = 'charging';
  app.introRaid.showWarningArrows = false;
  app.introRaid.fireCooldown = 0.18;
  app.ui.clearToasts();
  syncVillageUiNow();
}

function updateIntroRaid(dt) {
  const raid = app.introRaid;
  if (!raid || !app.state || app.scene !== 'village') return;

  const th = (app.state.buildings || []).find((b) => b.type === 'townhall');
  const thDef = Math.floor((GRID_SIZE - 3) / 2);
  const thCx = (th?.x ?? thDef) + 1.5;
  const thCy = (th?.y ?? thDef) + 1.5;
  const cannons = (app.state.buildings || []).filter((b) => b.type === 'cannon' && b.status === 'idle');

  // 衰减大炮后坐力与炮口火光
  for (const cid of Object.keys(raid.cannonRecoils)) {
    raid.cannonRecoils[cid] = Math.max(0, raid.cannonRecoils[cid] - dt * 4.5);
  }
  if (!raid.cannonMuzzles) raid.cannonMuzzles = {};
  if (!raid.cannonAngles) raid.cannonAngles = {};
  for (const cid of Object.keys(raid.cannonMuzzles)) {
    raid.cannonMuzzles[cid] = Math.max(0, raid.cannonMuzzles[cid] - dt * 3.1);
  }

  // 更新侦察小怪移动与受击闪白
  let aliveCount = 0;
  for (const en of raid.enemies) {
    if (en.hp <= 0) continue;
    aliveCount++;
    if (en.attackAnim > 0) en.attackAnim = Math.max(0, en.attackAnim - dt * 3.5);
    if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt * 5.2);
    if (raid.state === 'approaching') {
      const dx = en.rallyX - en.x;
      const dy = en.rallyY - en.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 0.12) {
        en.x = en.rallyX;
        en.y = en.rallyY;
        en.state = 'idle';
        en.facing = Math.atan2(thCy - en.y, thCx - en.x);
      } else {
        const step = Math.min(dist, 3.8 * dt);
        en.x += (dx / dist) * step;
        en.y += (dy / dist) * step;
        en.state = 'move';
        en.facing = Math.atan2(dy, dx);
      }
    } else if (raid.state === 'taunting') {
      en.state = 'idle';
      en.facing = Math.atan2(thCy - en.y, thCx - en.x);
    } else if (raid.state === 'charging') {
      // 4 只侦察小怪呈清晰扇形散开朝大炮外围冲锋（绝不挤在炮口叠成一团，弹道轰飞轨迹一目了然！）
      const targetB = cannons[0] || th;
      const tSz = BUILDINGS[targetB?.type]?.size || 2;
      const eIdx = raid.enemies.indexOf(en);
      const fanAngles = [-0.62, -0.22, 0.22, 0.62];
      const ang = fanAngles[eIdx % fanAngles.length];
      const standDist = 4.2 + (eIdx % 2) * 0.7;
      const tx = (targetB?.x ?? thDef) + tSz * 0.5 + Math.cos(ang) * standDist;
      const ty = (targetB?.y ?? thDef) + tSz * 0.5 + Math.sin(ang) * standDist;
      const dx = tx - en.x;
      const dy = ty - en.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.24) {
        const step = Math.min(dist, 3.25 * dt);
        en.x += (dx / dist) * step;
        en.y += (dy / dist) * step;
        en.state = 'move';
        en.facing = Math.atan2(dy, dx);
      } else {
        en.state = 'attack';
        en.facing = Math.atan2((targetB?.y ?? thDef) + tSz * 0.5 - en.y, (targetB?.x ?? thDef) + tSz * 0.5 - en.x);
        if (en.attackAnim <= 0.02) en.attackAnim = 1;
      }
    }
  }

  if (raid.state === 'approaching' && raid.enemies.every((e) => e.state === 'idle')) {
    raid.state = 'taunting';
  }

  // 若玩家已建好赛博加农炮，立刻转入迎敌开火阶段！
  if ((raid.state === 'approaching' || raid.state === 'taunting') && cannons.length > 0 && app.state.tutorialStep === 1) {
    triggerIntroRaidCharge();
  }

  // 赛博加农炮连射轰飞小怪
  if (raid.state === 'charging' && cannons.length > 0 && aliveCount > 0) {
    raid.fireCooldown -= dt;
    if (raid.fireCooldown <= 0) {
      const cannon = cannons[0];
      const cx = cannon.x + 1;
      const cy = cannon.y + 1;
      let nearest = null;
      let bestDist = Infinity;
      for (const en of raid.enemies) {
        if (en.hp <= 0) continue;
        const d = Math.hypot(en.x - cx, en.y - cy);
        if (d < bestDist) {
          bestDist = d;
          nearest = en;
        }
      }
      if (nearest) {
        raid.fireCooldown = 0.44;
        raid.cannonRecoils[cannon.id] = 1;
        raid.cannonMuzzles[cannon.id] = 1;
        raid.cannonAngles[cannon.id] = Math.atan2(nearest.y - cy, nearest.x - cx);
        audio.play('cannon');
        raid.projectiles.push({
          kind: 'cannon',
          startX: cx,
          startY: cy,
          targetX: nearest.x,
          targetY: nearest.y,
          targetId: nearest.id,
          progress: 0,
          dur: 0.30,
          arcHeight: 0.62,
          damage: 55,
        });
      }
    }
  }

  // 推进炮弹飞行与命中爆破（真实火光、烟尘、受击闪白与击退）
  for (let i = raid.projectiles.length - 1; i >= 0; i--) {
    const p = raid.projectiles[i];
    const tgt = raid.enemies.find((e) => e.id === p.targetId && e.hp > 0);
    if (tgt) {
      p.targetX = tgt.x;
      p.targetY = tgt.y;
    }
    p.progress += dt / Math.max(0.08, p.dur);
    if (p.progress >= 1) {
      raid.projectiles.splice(i, 1);
      raid.effects.push({ kind: 'cannonHit', x: p.targetX, y: p.targetY, radius: 1.25, color: '#fb923c', age: 0, maxAge: 0.44 });
      if (tgt && tgt.hp > 0) {
        tgt.hp = Math.max(0, tgt.hp - p.damage);
        tgt.hitFlash = 1.0;
        const kx = p.targetX - p.startX;
        const ky = p.targetY - p.startY;
        const kLen = Math.hypot(kx, ky) || 1;
        tgt.x = Math.max(1, Math.min(GRID_SIZE - 1, tgt.x + (kx / kLen) * 0.45));
        tgt.y = Math.max(1, Math.min(GRID_SIZE - 1, tgt.y + (ky / kLen) * 0.45));
        raid.floatingTexts.push({
          x: tgt.x,
          y: tgt.y,
          text: tgt.hp <= 0 ? '轰飞！' : `-${p.damage}`,
          color: tgt.hp <= 0 ? '#fde047' : '#fb7185',
          isMajor: tgt.hp <= 0,
          age: 0,
          maxAge: 0.85,
        });
        if (tgt.hp <= 0) {
          audio.play('explosion');
          raid.effects.push({ kind: 'explosion', x: tgt.x, y: tgt.y, radius: 1.7, color: '#fbbf24', age: 0, maxAge: 0.56 });
        }
      }
    }
  }

  // 更新爆炸特效与伤害飘字
  for (let i = raid.effects.length - 1; i >= 0; i--) {
    raid.effects[i].age += dt;
    if (raid.effects[i].age >= raid.effects[i].maxAge) raid.effects.splice(i, 1);
  }
  for (let i = raid.floatingTexts.length - 1; i >= 0; i--) {
    raid.floatingTexts[i].age += dt;
    if (raid.floatingTexts[i].age >= raid.floatingTexts[i].maxAge) raid.floatingTexts.splice(i, 1);
  }

  // 全歼来犯小怪 -> 欢呼胜利 -> 推进到第 3 幕（反击复仇首战）
  const remainEnemies = raid.enemies.some((e) => e.hp > 0);
  if (raid.state === 'charging' && !remainEnemies && raid.projectiles.length === 0) {
    raid.state = 'won';
    app.introPhase = 'raid_won';
    audio.play('victory');
    const c0 = cannons[0] || th;
    if (c0) {
      app.renderer.spawnVillageEffect('upgrade', c0.x + 1, c0.y + 1, '守家大捷！');
    }
    syncVillageUiNow();
    clearIntroTimers();
  }
}

function openNamingCeremonyIfReady() {
  if (!app.state || app.state.tutorialStep !== 6 || app.scene !== 'village' || app.splashOpen) return;
  if (app.namingPromptShown) return;
  app.namingPromptShown = true;
  app.ui.closeModal(true);
  app.ui.showNamingCeremony({
    defaultName: '',
    onConfirm: (chosenName) => {
      app.namingPromptShown = false;
      const nameRes = setVillageName(app.state, chosenName);
      const rewardRes = readResult(claimTutorialReward(app.state));
      markGuideSeen(app.state, 'v16_old_save_hint');
      audio.play('victory');
      const th = (app.state.buildings || []).find((b) => b.type === 'townhall');
      if (th) {
        app.renderer.spawnVillageEffect('upgrade', th.x + 1.5, th.y + 1.5, `${nameRes.villageName || chosenName} 成立！`);
      }
      const xpRes = rewardRes.data?.xpResult;
      if (xpRes?.leveledUp) {
        app.ui.showLevelUpBanner(xpRes.newLevel, xpRes);
      }
      if (app.state.__isDemoSandbox) {
        app.ui.showToast(`「${nameRes.villageName || chosenName}」成立！7 幕新手教程体验完成，点顶部可随时返回你的原存档`, 'success');
      } else {
        app.ui.showToast(`恭喜出师！「${nameRes.villageName || chosenName}」启航！左上波比建议和右上「？」随时为你护航！`, 'success');
      }
      syncVillageUiNow();
    },
  });
}

// ==================== 零覆写老存档：体验新开场剧情沙盒模式 ====================

function enterIntroDemoSandbox({ fromBoot = false, skipSplash = false } = {}) {
  clearIntroTimers();
  app.splashReady = false;
  if (!app.state?.__isDemoSandbox && app.state) {
    saveState(app.state, { flushIdb: true });
    app.savedRealState = app.state;
  }
  const demoState = createInitialState();
  demoState.__isDemoSandbox = true;
  app.state = demoState;
  app.scene = 'village';
  app.battle = null;
  app.battleResultShown = false;
  app.selectedBuildingId = null;
  app.selectedObstacleId = null;
  app.placement = null;
  app.dragMove = null;
  app.introPhase = '';
  app.introRaid = null;
  app.namingPromptShown = false;
  app.tut6ObsPanned = false;
  app.ui.hideMilestoneCard();
  app.renderer.clearVillageVisuals();
  app.ui.closeModal(true);
  app.ui.hideOverlay();
  app.ui.setSceneMode('village');
  app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5, undefined, true);
  syncVillageUiNow();
  if (skipSplash) {
    // v17 重温新手教程直接无缝进入沙盒第 1 幕，不再踢回静态封面让人多点一次！
    app.splashOpen = false;
    app.ui.hideSplashCover?.();
    app.ui.setDemoSandboxBar?.(true);
    app.renderer.playIntroCameraDrop?.(GRID_SIZE * 0.5, GRID_SIZE * 0.5, 1.0);
    app.ui.showToast('已进入新手教程安全试玩，点右上「返回原档」随时恢复进度', 'info');
    syncVillageUiNow();
    return;
  }
  startSplashSequence({ forceManualEnter: true, isDemo: true, instantReady: !fromBoot });
}

function exitIntroDemoSandbox() {
  if (!app.state?.__isDemoSandbox) return;
  clearIntroTimers();
  app.splashReady = false;
  const realState = app.savedRealState || loadState();
  app.savedRealState = null;

  // 清除地址栏里的 ?demoIntro=1 参数，避免下次刷新再进试玩模式
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('demoIntro')) {
      url.searchParams.delete('demoIntro');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {}

  const restore = () => {
    app.state = realState;
    app.scene = 'village';
    app.battle = null;
    app.battleResultShown = false;
    app.selectedBuildingId = null;
    app.selectedObstacleId = null;
    app.placement = null;
    app.dragMove = null;
    app.introPhase = '';
    app.introRaid = null;
    app.namingPromptShown = false;
    app.splashOpen = false;
    app.ui.hideSplashCover();
    app.ui.closeModal(true);
    app.ui.hideOverlay();
    app.renderer.clearVillageVisuals();
    app.ui.setSceneMode('village');
    app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5, undefined, true);
    syncVillageUiNow();
    app.ui.showToast(`已安全返回「${app.state.villageName || '烽火部落'}」原存档！`, 'success');
  };

  app.ui.playSceneTransition(restore, { label: '云雾散开 · 返回我的部落存档', playHorn: false });
}

// ==================== 封面加载进度与云雾推近入场 ====================

function enterGameFromSplash() {
  if (!app.splashOpen) return;
  app.splashOpen = false;
  app.splashReady = false;
  if (app.splashProgressRaf) {
    cancelAnimationFrame(app.splashProgressRaf);
    app.splashProgressRaf = null;
  }
  audio.unlock();
  audio.play('star');
  audio.setBgmScene('village', 0.6);
  if (isForceLandscape()) {
    tryLockNativeLandscape();
  }
  const th = (app.state?.buildings || []).find((b) => b.type === 'townhall');
  const gx = (th?.x ?? 11) + 1.5;
  const gy = (th?.y ?? 11) + 1.5;

  app.ui.playSceneTransition(
    () => {
      app.ui.hideSplashCover();
      app.ui.setSceneMode('village');
      app.renderer.playIntroCameraDrop(gx, gy, 1.45);
      syncVillageUiNow();
    },
    {
      revealOnly: true,
      label: app.state?.tutorialStep < 99 ? '云雾散开 · 抵达阳光前哨' : '云雾散开 · 欢迎回归部落',
      playHorn: false,
      onRevealed: () => {
        syncVillageUiNow();
        // 进城后再静默后台预加载敌方地图、高阶大本营与酒馆英雄/怪物动作表，绝不拖慢首屏
        setTimeout(() => app.renderer?.preloadStage2?.(app.state), 320);
        if (app.state && app.state.tutorialStep < 99) {
          app.introTimer = setTimeout(() => {
            beginIntroAct1Sequence();
          }, 520);
        } else {
          if (app.pendingOfflineSummary && !app.ui.isModalOpen()) {
            const sum = app.pendingOfflineSummary;
            app.pendingOfflineSummary = null;
            app.ui.showOfflineSummary(sum);
          }
          // 老存档首次进城温和告知右上「？」宝典与波比下一步建议（仅弹 1 次，绝不烦人）
          if (app.state && !app.state.__isDemoSandbox && !isGuideSeen(app.state, 'v16_old_save_hint')) {
            markGuideSeen(app.state, 'v16_old_save_hint');
            setTimeout(() => {
              if (app.scene === 'village' && !app.splashOpen) {
                app.ui.showToast('波比新整理了全阶段玩法宝典和「下一步建议」，点右上角「？」随时翻看，还能零风险重温新手教程！', 'info');
              }
            }, 900);
          }
        }
      },
    }
  );
}

function startSplashSequence({ forceManualEnter = false, isDemo = false, instantReady = false } = {}) {
  app.splashOpen = true;
  app.splashReady = false;
  if (app.splashProgressRaf) {
    cancelAnimationFrame(app.splashProgressRaf);
    app.splashProgressRaf = null;
  }

  // Stage 1：只先拉取当前主城首屏必备资源（主城底图、当前大本营、工人小屋、建筑工人四向动作表与3种草坪障碍物）
  app.renderer?.preloadStage1?.(app.state);

  // 严格区分老玩家与全新空白号：新号开局默认就有 1座大本营 + 1座工人小屋（共2座），绝不能用 >=2 误判成老玩家！
  const thLv = getTHLevel(app.state);
  const hasProgressedSave =
    Boolean(app.state) &&
    !app.state.__isDemoSandbox &&
    (
      app.state.tutorialStep >= 99 ||
      app.state.tutorialStep > 0 ||
      (app.state.buildings || []).length >= 3 ||
      thLv >= 2 ||
      (app.state.heroBench || []).length > 0 ||
      (app.state.trophies || 0) > 0 ||
      Object.keys(app.state.campaignStars || {}).length > 0 ||
      (app.state.stats?.attacksPlayed || 0) > 0 ||
      (app.state.stats?.buildingsBuilt || 0) > 0
    );
  const isReturningPlayer = !forceManualEnter && !isDemo && hasProgressedSave;

  const thTier = TOWNHALL_TIERS[thLv] || TOWNHALL_TIERS[1];
  const villageName = app.state?.villageName || '烽火部落';
  const saveBadgeText = isReturningPlayer ? `欢迎回来 · ${villageName} · ${thLv}级${thTier.name}` : '';

  app.ui.showSplashCover({ isDemo, showReplayBtn: isReturningPlayer });

  const startedAt = performance.now();
  const minMs = instantReady ? 360 : 720;
  const maxMs = 10000;

  const stepLoad = (now) => {
    if (!app.splashOpen) return;
    const elapsed = now - startedAt;
    const timePct = Math.min(1, elapsed / minMs);
    const assetProg = app.renderer.getAssetLoadProgress(app.state);
    const realRatio = assetProg.coreReady ? 1 : Math.min(0.96, assetProg.ratio);
    const combined = assetProg.coreReady
      ? Math.min(1, timePct * 0.4 + 0.6)
      : elapsed >= maxMs
        ? 1
        : Math.min(0.95, timePct * 0.25 + realRatio * 0.75);
    const pct = Math.round(12 + combined * 88);

    const status =
      pct < 42
        ? '正在唤醒阳光绿野与赛博前哨…'
        : pct < 78
          ? '正在集结建筑工人与草坪地貌…'
          : '正在校准城防与开场画面…';
    app.ui.updateSplashProgress(pct, status);

    if (elapsed >= minMs && (assetProg.coreReady || elapsed >= maxMs)) {
      app.splashProgressRaf = null;
      app.splashReady = true;
      app.ui.showSplashReady({
        buttonText: isDemo ? '开始体验新开场' : isReturningPlayer ? '进入部落' : '开始游戏',
        saveBadgeText,
        showReplayBtn: isReturningPlayer,
        isDemo,
      });
      return;
    }
    app.splashProgressRaf = requestAnimationFrame(stepLoad);
  };

  app.splashProgressRaf = requestAnimationFrame(stepLoad);
}

function findNearestValidSpot(buildings, size, preferX = 8, preferY = 8, ignoreId = null, obstacles = null, preferPadding = 1) {
  if (!ignoreId && typeof findSpacedValidSpot === 'function') {
    const res = findSpacedValidSpot(buildings, size, preferX, preferY, obstacles, preferPadding);
    if (res && typeof res.x === 'number' && typeof res.y === 'number') {
      return { gx: res.x, gy: res.y, valid: true };
    }
    return { gx: Math.round(preferX), gy: Math.round(preferY), valid: false };
  }
  const maxCoord = GRID_SIZE - size;
  const cx = Math.max(0, Math.min(maxCoord, Math.round(preferX)));
  const cy = Math.max(0, Math.min(maxCoord, Math.round(preferY)));

  if (canPlaceBuilding(buildings, cx, cy, size, ignoreId, obstacles)) {
    return { gx: cx, gy: cy, valid: true };
  }

  for (let r = 1; r <= GRID_SIZE; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x > maxCoord || y > maxCoord) continue;
        if (canPlaceBuilding(buildings, x, y, size, ignoreId, obstacles)) {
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

function pickNextAvailableBattleCard(snapshot, currentCard = null) {
  if (!snapshot || snapshot.mode !== 'attack') return null;
  const remHeroes = snapshot.remainingHeroes || [];
  const remArmy = snapshot.remainingArmy || {};
  const remSpells = snapshot.remainingSpells || {};

  if (currentCard) {
    if (currentCard.kind === 'hero' && remHeroes.some((h) => h.uid === currentCard.uid)) return currentCard;
    if (currentCard.kind === 'troop' && (remArmy[currentCard.id] || 0) > 0) return currentCard;
    if (currentCard.kind === 'spell' && (remSpells[currentCard.id] || 0) > 0) return currentCard;
  }

  // 优先选中第一张【肉盾】英雄卡（与顶部策略提示严格一致），无肉盾再选首个可用英雄！
  if (remHeroes.length > 0) {
    const tankHero = remHeroes.find((h) => HEROES[h.heroId]?.roleClass === 'tank') || remHeroes[0];
    return { kind: 'hero', id: tankHero.heroId, uid: tankHero.uid };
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
    selectedObstacleId: app.selectedObstacleId,
    movingBuildingId: p && p.mode === 'move' ? p.buildingId : null,
    placingType: p && p.mode === 'build' ? p.type : null,
    isPlacing: Boolean(p && p.mode === 'build'),
    isMoving: Boolean(p && p.mode === 'move'),
    ghostPos: p ? { gx: p.gx, gy: p.gy, valid: p.valid } : null,
    dragMove: app.dragMove,
    introRaid: app.introRaid,
    introMeta: { phase: app.introPhase, raidState: app.introRaid?.state || '' },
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
  app.selectedObstacleId = null;

  const centerGrid = app.renderer.screenToGrid(app.renderer.viewW * 0.5, app.renderer.viewH * 0.48);
  let preferX = centerGrid.gx - cfg.size * 0.5;
  let preferY = centerGrid.gy - cfg.size * 0.5;
  // 第 2 幕遇袭建炮：优先把默认落位摆在大本营与来犯侦察小怪之间的黄金迎敌位！
  if (app.state.tutorialStep === 1 && type === 'cannon') {
    const th = (app.state.buildings || []).find((b) => b.type === 'townhall');
    preferX = (th?.x ?? 11) + 4;
    preferY = (th?.y ?? 11) + 1;
  } else if (type === 'wall' && getBuildingCount(app.state, 'wall') === 0) {
    // 首批城墙默认落在大本营南侧前方开阔草坪，清晰直观绝不藏在城堡背后
    const th = (app.state.buildings || []).find((b) => b.type === 'townhall');
    preferX = (th?.x ?? 11);
    preferY = (th?.y ?? 11) + 4;
  }
  const spot = findNearestValidSpot(
    app.state.buildings,
    cfg.size,
    preferX,
    preferY,
    null,
    app.state.obstacles,
    type === 'wall' ? 0 : 1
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
    app.renderer.triggerBuildingLand(p.buildingId, p.gx, p.gy, sz);
    app.placement = null;
    app.selectedBuildingId = b ? b.id : null;
    syncVillageUiNow();
    return;
  }

  const isIntroFastBuild =
    app.state.tutorialStep < 99 &&
    ((app.state.tutorialStep === 1 && p.type === 'cannon') ||
      (app.state.tutorialStep === 3 && (p.type === 'goldmine' || p.type === 'collector' || p.type === 'barracks')) ||
      (app.state.tutorialStep === 4 && p.type === 'tavern'));
  const res = readResult(
    startBuild(app.state, p.type, p.gx, p.gy, isIntroFastBuild ? { fastBuildSec: 2 } : {})
  );
  if (!res.ok) {
    showErrorThrottled(res.reason || '资源或空闲建筑工人不足');
    if (getBusyBuilders(app.state) >= (app.state.builders || 1)) {
      maybeTriggerMilestone('first_builder_limit', 250);
    }
    return;
  }

  saveState(app.state);
  audio.play('build');
  const cfg = BUILDINGS[p.type];
  const sz = cfg?.size || 2;
  const createdB = res.data?.building || app.state.buildings[app.state.buildings.length - 1];
  app.renderer.triggerBuildingLand(createdB?.id, p.gx, p.gy, sz);

  if (p.type === 'wall') {
    const th = getTHLevel(app.state);
    const maxWalls = BUILDINGS.wall?.maxCountByTH?.[th - 1] ?? 16;
    if (getBuildingCount(app.state, 'wall') >= maxWalls) {
      app.placement = null;
      app.ui.showToast('赛博城墙已达到当前上限！', 'success');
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
      const nextSpot = findNearestValidSpot(app.state.buildings, 1, nextX, nextY, null, app.state.obstacles, 0);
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
    app.ui.showToast(
      isIntroFastBuild ? `已加急动工「${cfg?.name || '建筑'}」，2 秒快速完工！` : `已动工建造「${cfg?.name || '建筑'}」`,
      'success'
    );
  }

  syncTutorialAutoAdvance(true);
  syncVillageUiNow();
  if (app.state.tutorialStep === 6) {
    setTimeout(() => openNamingCeremonyIfReady(), 450);
  }
}

// ==================== 实时攻城与家园守城流程 ====================

function startBattleSession(engineOptions, tipText, tipDurationMs = 3800, transitionOpts = null) {
  app._sceneTransitioning = true;
  // 与白云转场同步平滑交叉淡入战斗背景音乐（约 0.5 秒）
  audio.setBgmScene('battle', 0.5);
  const enter = () => {
    try {
      resetCanvasPointers();
      app.placement = null;
      app.dragMove = null;
      app.selectedBuildingId = null;
      app.selectedObstacleId = null;
      app.selectedBattleBuildingId = null;
      app.renderer.clearVillageVisuals();
      app.battle = new BattleEngine(engineOptions);
      app.battleResultShown = false;
      app.scene = 'battle';
      app.hoverTile = null;
      app.tutBattleStage = 1;
      app.tutBattleStage3Until = 0;
      app.battleForbiddenTaps = 0;
      app.battleGreenPulseUntil = 0;

      const snap = app.battle.getSnapshot();
      app.selectedBattleCard = pickNextAvailableBattleCard(snap);

      app.ui.clearToasts();
      app.ui.hideMilestoneCard();
      app.ui.setSceneMode('battle');
      app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5, undefined, true, { battleView: true });
      app.ui.updateBattleHud(snap, app.selectedBattleCard);
      app.ui.updateTutorial(app.state, false, false, snap, {
        battleTutStage: app.tutBattleStage,
        battleTutStage3Until: app.tutBattleStage3Until,
      });
      // 首次进入 BOSS 关（3/6/9/12 关）：动态读取真实 bossName + 低沉战鼓警报音
      if (engineOptions.hasBoss) {
        audio.play('bossRoar');
        if (app.state && !isGuideSeen(app.state, 'first_boss_stage')) {
          markGuideSeen(app.state, 'first_boss_stage');
          const realBossName = engineOptions.bossName || '熔核首领';
          app.ui.showBattleTip(
            `BOSS关口诀：【${realBossName}】挥拳带范围震荡！先派蓝色肉盾顶正面，射手分散在侧面输出，别堆一起吃群伤！`,
            6200
          );
        }
      } else if (tipText && app.state?.tutorialStep !== 2) {
        app.ui.showBattleTip(tipText, tipDurationMs);
      }
    } finally {
      app._sceneTransitioning = false;
    }
  };
  const cloudCfg = transitionOpts || {
    label: engineOptions.mode === 'defense' ? '防线集结 · 敌军来袭' : '号角吹响 · 前往敌方城堡',
    playHorn: true,
  };
  if (app.ui && typeof app.ui.playSceneTransition === 'function') {
    app.ui.playSceneTransition(enter, cloudCfg);
  } else {
    enter();
  }
}

function startIntroRevengeBattle() {
  app.renderer?.preloadStage2?.();
  const outpost = INTRO_REVENGE_OUTPOST;
  const buildings = outpost.buildings.map((b, idx) => ({
    id: b.id || `ir_${idx}`,
    type: b.type,
    x: b.x,
    y: b.y,
    level: b.level || 1,
  }));
  startBattleSession(
    {
      mode: 'attack',
      isRaid: false,
      isIntroRevenge: true,
      scoutSec: 15,
      buildings,
      playerHeroes: INTRO_REVENGE_FORCES.heroes.map((h) => ({ ...h })),
      playerArmy: { ...INTRO_REVENGE_FORCES.army },
      playerSpells: { ...INTRO_REVENGE_FORCES.spells },
      troopLevels: { barbarian: 1, archer: 1, wallbreaker: 1 },
      commanderLevel: app.state?.commanderLevel || 1,
      lootGold: outpost.rewardGold,
      lootElixir: outpost.rewardElixir,
      rewardChips: outpost.rewardChips,
      rewardXp: outpost.rewardXp,
      guardians: outpost.guardians,
      hasBoss: false,
      bonusGems: outpost.rewardGems,
      levelId: null,
      opponentName: outpost.name,
      thLevel: outpost.thLevel,
    },
    '复仇首战（联盟先遣援军临时助阵）！点红线外草地放下英雄与士兵推平敌哨！',
    4500,
    { label: '号角吹响 · 联盟援军反击敌哨！', playHorn: true }
  );
}

function hasAnyAttackForces() {
  const squad = getSquadHeroes(app.state);
  const hasTroops = Object.values(app.state.army || {}).some((n) => n > 0);
  return squad.length > 0 || hasTroops;
}

function startCampaignBattle(levelId) {
  app.renderer?.preloadStage2?.();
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
      isRaid: false,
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

function startRaidBattle(customTarget = null) {
  app.renderer?.preloadStage2?.();
  if (!hasAnyAttackForces()) {
    showErrorThrottled('暂无可用英雄或部队，请先整备！');
    app.ui.openModal('army', 'train');
    return;
  }

  const target = customTarget || getOrCreateRaidTarget(false);
  const buildings = target.buildings.map((b, idx) => ({
    id: b.id || `raid_${idx}`,
    type: b.type,
    x: b.x,
    y: b.y,
    level: b.level || 1,
  }));
  if (!customTarget) {
    app.raidTarget = null;
  }

  startBattleSession(
    {
      mode: 'attack',
      isRaid: true,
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
    '点击红区外草地投放英雄与部队，清剿守城怪、摧毁敌堡即获胜！',
    3800,
    { label: customTarget ? '云雾散开 · 寻觅下一个对手' : '号角吹响 · 前往敌方部落', playHorn: true }
  );
}

function startDefenseBattle() {
  app.renderer?.preloadStage2?.();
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
      playerHeroes: getSquadHeroes(app.state),
      enemyWave: preview.enemyWave,
      lootGold: preview.rewardGold,
      lootElixir: preview.rewardElixir,
      rewardChips: preview.rewardChips,
      bonusGems: preview.rewardGems,
      levelId: null,
      opponentName: preview.title || '家园防线演练',
      thLevel: getTHLevel(app.state),
    },
    '驻守英雄已就位！满怒点英雄卡放大招，或点右下 3 大应急城防技能救场！',
    3600
  );
}

function handleBattleFinished(result) {
  resetCanvasPointers();
  app.battleResultShown = true;

  const applied = applyBattleResult(app.state, result);
  saveState(app.state, { flushIdb: true });
  const promotedLeague = applied?.promotedLeague || null;

  if (result.mode === 'attack' && result.victory) {
    if (result.isIntroRevenge) {
      advanceTutorialIfAt(2);
    }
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
  app._sceneTransitioning = true;
  // 与白云转场同步平滑切回主城晴天背景音乐（约 0.5 秒）
  audio.setBgmScene('village', 0.5);
  const goHome = () => {
    try {
      resetCanvasPointers();
      app.battle = null;
      app.battleResultShown = false;
      app.selectedBattleCard = null;
      app.selectedBattleBuildingId = null;
      app.dragMove = null;
      app.hoverTile = null;
      app.renderer.clearVillageVisuals();
      app.scene = 'village';
      app.ui.setSceneMode('village');
      app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
      syncVillageUiNow();
    } finally {
      app._sceneTransitioning = false;
    }
  };
  if (app.ui && typeof app.ui.playSceneTransition === 'function') {
    app.ui.playSceneTransition(goHome, { label: '云雾散开 · 返回部落领地', playHorn: false });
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
  if (app._sceneTransitioning) return false;
  if (app.scene !== 'battle' || !app.battle || app.battle.finished) return false;
  if (app.battle.mode !== 'attack') return false;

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
    app.hoverTile = null;
    if (!validHover && card.kind !== 'spell') {
      app.battleForbiddenTaps = (app.battleForbiddenTaps || 0) + 1;
      if (app.battleForbiddenTaps >= 2) {
        app.battleGreenPulseUntil = Date.now() + 4500;
        if (app.state && !isGuideSeen(app.state, 'battle_forbidden_tap')) {
          markGuideSeen(app.state, 'battle_forbidden_tap');
        }
        app.ui.showBattleTip('红线里面是敌方领地放不了兵，要点红线外面的绿草地哦！', 4200);
        audio.play('error');
        return false;
      }
    }
    showErrorThrottled(res.reason || '此处为城防禁区，请点击外圈可派兵草地！');
    return false;
  }

  app.battleForbiddenTaps = 0;
  app.ui.hideBattleTip();

  // 第 3 幕攻城三连微步推进：1(放波比肉盾) -> 2(放金克丝/小兵输出) -> 3(亮 2.4 秒三星法则后收起)
  if (app.state?.tutorialStep === 2 && app.battle?.isIntroRevenge) {
    if (app.tutBattleStage === 1) {
      app.tutBattleStage = 2;
    } else if (app.tutBattleStage === 2) {
      app.tutBattleStage = 3;
      app.tutBattleStage3Until = Date.now() + 2400;
    }
  }

  const hadDeployedBefore = Boolean(app.battle._v17FocusNudged);
  if (!hadDeployedBefore) {
    app.battle._v17FocusNudged = true;
    app.renderer.nudgeBattleFocus?.(gx, gy, 1.18, 0.7);
  }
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
  let longPressTimer = null;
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
    villageHit: null,
    battleHitDefenseId: null,
    grabOffsetGx: 0,
    grabOffsetGy: 0,
  };

  function clearLongPressTimer() {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }

  function startBuildingDrag(b, grabOffsetGx, grabOffsetGy, sx, sy) {
    const sz = BUILDINGS[b.type]?.size || 2;
    gesture.mode = 'dragBuilding';
    gesture.moved = true;
    gesture.grabOffsetGx = grabOffsetGx;
    gesture.grabOffsetGy = grabOffsetGy;
    const curGrid = app.renderer.screenToGrid(sx, sy);
    const maxCoord = GRID_SIZE - sz;
    const gx = Math.max(0, Math.min(maxCoord, Math.round(curGrid.gx - grabOffsetGx)));
    const gy = Math.max(0, Math.min(maxCoord, Math.round(curGrid.gy - grabOffsetGy)));
    const valid = canPlaceBuilding(app.state.buildings, gx, gy, sz, b.id, app.state.obstacles);
    app.dragMove = {
      buildingId: b.id,
      type: b.type,
      size: sz,
      origX: b.x,
      origY: b.y,
      gx,
      gy,
      valid,
    };
  }

  resetCanvasPointers = () => {
    pointers.clear();
    stopContinuousDeploy();
    clearLongPressTimer();
    if (app.dragMove) {
      app.dragMove = null;
      syncVillageUiNow();
    }
    gesture.mode = 'idle';
    gesture.moved = false;
    gesture.prevPinchDist = 0;
    gesture.villageHit = null;
    gesture.battleHitDefenseId = null;
  };

  function getLocalPos(e) {
    const rect = canvas.getBoundingClientRect();
    return mapViewportPointToStage(e.clientX, e.clientY, rect);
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
    const valid = canPlaceBuilding(app.state.buildings, tx, ty, size, ignoreId, app.state.obstacles);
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

  function handleShortTap(sx, sy) {
    if (app.scene === 'battle') {
      if (app._sceneTransitioning) return;
      if (app.battle && app.battle.mode === 'attack' && !app.battle.finished) {
        if (app.selectedBattleCard?.kind !== 'spell') {
          const hitB = app.renderer.hitTestBattleBuilding(sx, sy, app.battle.buildings);
          if (hitB && !hitB.destroyed && hitB.isDefense) {
            app.selectedBattleBuildingId = app.selectedBattleBuildingId === hitB.id ? null : hitB.id;
            audio.play('tap');
            return;
          }
        }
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

    const heroUid = app.renderer.hitTestVillageHero(sx, sy);
    if (heroUid) {
      app.renderer.triggerVillageHeroTap(heroUid);
      audio.play('tap');
      return;
    }

    const hitB = app.renderer.hitTestBuilding(sx, sy, app.state.buildings);
    if (hitB) {
      app.selectedBuildingId = hitB.id;
      app.selectedObstacleId = null;
      app.renderer.triggerBuildingTap(hitB.id);
      audio.play('tap');
    } else {
      const hitObs = app.renderer.hitTestObstacle(sx, sy, app.state.obstacles);
      if (hitObs) {
        app.selectedBuildingId = null;
        app.selectedObstacleId = hitObs.id;
        audio.play('tap');
      } else {
        app.selectedBuildingId = null;
        app.selectedObstacleId = null;
      }
    }
    syncVillageUiNow();
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    audio.unlock();
    if (app.ui.isModalOpen()) return;
    if (app.scene === 'battle' && app._sceneTransitioning) return;

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // 部分移动端 WebView / 模拟触控不支持 capture，安全忽略
    }
    const pos = getLocalPos(e);
    pointers.set(e.pointerId, pos);

    if (pointers.size === 1) {
      clearLongPressTimer();
      gesture.mode = 'pending';
      gesture.startX = pos.x;
      gesture.startY = pos.y;
      gesture.lastX = pos.x;
      gesture.lastY = pos.y;
      gesture.moved = false;
      gesture.villageHit = null;
      gesture.battleHitDefenseId = null;

      if (app.scene === 'village' && app.placement?.mode === 'build' && app.placement?.type === 'wall') {
        gesture.villageHit = { kind: 'wallBrush', lastTileKey: '' };
      } else if (app.scene === 'village' && !app.placement) {
        const bubbleB = app.renderer.hitTestCollectBubble(pos.x, pos.y, app.state);
        if (bubbleB) {
          gesture.villageHit = { kind: 'bubble' };
        } else {
          const heroUid = app.renderer.hitTestVillageHero(pos.x, pos.y);
          if (heroUid) {
            gesture.villageHit = { kind: 'hero', uid: heroUid };
          } else {
            const hitB = app.renderer.hitTestBuilding(pos.x, pos.y, app.state.buildings);
            if (hitB) {
              const downGrid = app.renderer.screenToGrid(pos.x, pos.y);
              const grabOffsetGx = downGrid.gx - hitB.x;
              const grabOffsetGy = downGrid.gy - hitB.y;
              const wasSelected = app.selectedBuildingId === hitB.id;
              gesture.villageHit = { kind: 'building', building: hitB, wasSelected, grabOffsetGx, grabOffsetGy };
              if (!wasSelected) {
                longPressTimer = setTimeout(() => {
                  longPressTimer = null;
                  if (
                    app.scene !== 'village' ||
                    app.placement ||
                    pointers.size !== 1 ||
                    gesture.moved ||
                    gesture.mode !== 'pending' ||
                    app.ui.isModalOpen()
                  ) {
                    return;
                  }
                  const liveB = (app.state.buildings || []).find((x) => x.id === hitB.id);
                  if (!liveB) return;
                  app.selectedBuildingId = liveB.id;
                  audio.play('tap');
                  app.renderer.triggerBuildingTap(liveB.id);
                  startBuildingDrag(liveB, grabOffsetGx, grabOffsetGy, gesture.lastX, gesture.lastY);
                  syncVillageUiNow();
                }, 220);
              }
            }
          }
        }
      }

      // 攻城模式：若未选法术卡且命中未摧毁防御塔，不启动 150ms 连发洒兵定时器
      if (
        app.scene === 'battle' &&
        app.battle &&
        !app.battle.finished &&
        app.battle.mode === 'attack'
      ) {
        if (app.selectedBattleCard?.kind !== 'spell') {
          const hitDef = app.renderer.hitTestBattleBuilding(pos.x, pos.y, app.battle.buildings);
          if (hitDef && !hitDef.destroyed && hitDef.isDefense) {
            gesture.battleHitDefenseId = hitDef.id;
          }
        }
        if (!gesture.battleHitDefenseId && app.selectedBattleCard?.kind === 'troop') {
          stopContinuousDeploy();
          deployHold.pointerId = e.pointerId;
          deployHold.troopId = app.selectedBattleCard.id;
          deployHold.sx = pos.x;
          deployHold.sy = pos.y;
          deployHold.startTimer = setTimeout(() => {
            if (
              pointers.size !== 1 ||
              gesture.moved ||
              app._sceneTransitioning ||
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
              if (!deployHold.active || pointers.size !== 1 || app._sceneTransitioning || app.ui.isModalOpen()) {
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
            }, 115);
          }, e.pointerType === 'touch' ? 155 : 135);
        }
      }
    } else if (pointers.size >= 2) {
      stopContinuousDeploy();
      clearLongPressTimer();
      if (app.dragMove) {
        app.dragMove = null;
        syncVillageUiNow();
      }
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

    if (!pointers.has(e.pointerId)) {
      if (app.scene === 'battle' && app.battle && app.battle.mode === 'attack') {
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
      if (
        app.scene === 'village' &&
        app.placement?.mode === 'build' &&
        app.placement?.type === 'wall' &&
        gesture.villageHit?.kind === 'wallBrush'
      ) {
        const totalDistW = Math.hypot(pos.x - gesture.startX, pos.y - gesture.startY);
        if (gesture.mode === 'paintWall' || totalDistW > 12) {
          gesture.mode = 'paintWall';
          gesture.moved = true;
          const { gx, gy } = app.renderer.screenToGrid(pos.x, pos.y);
          const tx = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(gx - 0.5)));
          const ty = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(gy - 0.5)));
          const key = `${tx},${ty}`;
          if (key !== gesture.villageHit.lastTileKey) {
            gesture.villageHit.lastTileKey = key;
            const valid = canPlaceBuilding(app.state.buildings, tx, ty, 1, null, app.state.obstacles);
            app.placement.gx = tx;
            app.placement.gy = ty;
            app.placement.valid = valid;
            if (valid) {
              confirmPlacement();
            } else {
              syncVillageUiNow();
            }
          }
          gesture.lastX = pos.x;
          gesture.lastY = pos.y;
          return;
        }
      }

      if (app.scene === 'village' && gesture.mode === 'dragBuilding' && app.dragMove) {
        const dm = app.dragMove;
        const curGrid = app.renderer.screenToGrid(pos.x, pos.y);
        const maxCoord = GRID_SIZE - dm.size;
        const gx = Math.max(0, Math.min(maxCoord, Math.round(curGrid.gx - gesture.grabOffsetGx)));
        const gy = Math.max(0, Math.min(maxCoord, Math.round(curGrid.gy - gesture.grabOffsetGy)));
        if (gx !== dm.gx || gy !== dm.gy) {
          dm.gx = gx;
          dm.gy = gy;
          dm.valid = canPlaceBuilding(app.state.buildings, gx, gy, dm.size, dm.buildingId, app.state.obstacles);
          audio.play('tap');
        }
        gesture.lastX = pos.x;
        gesture.lastY = pos.y;
        return;
      }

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
      if (
        gesture.mode === 'pending' &&
        app.scene === 'village' &&
        !app.placement &&
        gesture.villageHit?.kind === 'building' &&
        gesture.villageHit.wasSelected &&
        totalDist > 7
      ) {
        clearLongPressTimer();
        const liveB = (app.state.buildings || []).find((x) => x.id === gesture.villageHit.building.id);
        if (liveB) {
          startBuildingDrag(liveB, gesture.villageHit.grabOffsetGx, gesture.villageHit.grabOffsetGy, pos.x, pos.y);
          syncVillageUiNow();
          gesture.lastX = pos.x;
          gesture.lastY = pos.y;
          return;
        }
      }

      const panThreshold = e.pointerType === 'touch' ? 11 : 8;
      if (!gesture.moved && totalDist > panThreshold) {
        clearLongPressTimer();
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
    clearLongPressTimer();

    if (gesture.mode === 'dragBuilding') {
      const dm = app.dragMove;
      app.dragMove = null;
      pointers.delete(e.pointerId);
      gesture.mode = 'idle';
      gesture.moved = false;
      gesture.villageHit = null;
      if (dm) {
        if (!cancelled && dm.valid && (dm.gx !== dm.origX || dm.gy !== dm.origY)) {
          const res = readResult(moveBuilding(app.state, dm.buildingId, dm.gx, dm.gy));
          if (res.ok) {
            saveState(app.state);
            audio.play('build');
            app.renderer.triggerBuildingLand(dm.buildingId, dm.gx, dm.gy, dm.size);
            app.selectedBuildingId = dm.buildingId;
          } else {
            app.selectedBuildingId = dm.buildingId;
            showErrorThrottled(res.reason || '该位置与其他建筑或边界冲突，已返回原位');
          }
        } else if (!cancelled && !dm.valid) {
          app.selectedBuildingId = dm.buildingId;
          showErrorThrottled('该位置与其他建筑或边界冲突，已返回原位');
        }
        syncVillageUiNow();
      }
      return;
    }

    if (gesture.mode === 'paintWall') {
      pointers.delete(e.pointerId);
      gesture.mode = 'idle';
      gesture.moved = false;
      gesture.villageHit = null;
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
      gesture.villageHit = null;
      gesture.battleHitDefenseId = null;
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
      if (app.ui.isModalOpen()) return;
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
  isBgmEnabled: () => audio.isBgmActive(),
  isSfxEnabled: () => audio.isSfxActive(),
  onUiTap: () => {
    audio.unlock();
    audio.play('tap');
  },
  onPlayStarSfx: () => audio.play('star'),
  onPlayTransitionHorn: () => audio.play('horn'),
  onPlayCloudWhoosh: () => audio.play('cloudWhoosh'),
  onSplashEnter: () => enterGameFromSplash(),
  onStartIntroDemo: () => enterIntroDemoSandbox({ fromBoot: false }),
  onExitIntroDemo: () => exitIntroDemoSandbox(),
  onStartIntroRevenge: () => startIntroRevengeBattle(),
  onOpenNamingCeremony: () => {
    app.namingPromptShown = false;
    openNamingCeremonyIfReady();
  },
  onIntroAdvanceCta: () => {
    if (!app.state) return;
    audio.play('tap');
    if (app.state.tutorialStep === 0 && (!app.introPhase || app.introPhase === 'welcome')) {
      triggerIntroAlarmAct1();
    } else if (app.state.tutorialStep === 0 && app.introPhase === 'alarm') {
      clearIntroTimers();
      app.state.tutorialStep = 1;
      app.introPhase = '';
      saveState(app.state);
      syncVillageUiNow();
    } else if (app.state.tutorialStep === 1 && app.introPhase === 'raid_won') {
      clearIntroTimers();
      app.state.tutorialStep = 2;
      app.introPhase = '';
      app.introRaid = null;
      saveState(app.state);
      syncVillageUiNow();
    } else if (app.state.tutorialStep === 4 && (app.state.heroBench || []).length >= 2) {
      // 第 5 幕酒馆凑羁绊教学完成 -> 进入第 6 幕布阵城墙+清障碍赚宝石
      app.state.tutorialStep = 5;
      app.tut6ObsPanned = false;
      saveState(app.state);
      app.ui.closeModal(true);
      syncVillageUiNow();
    } else if (app.state.tutorialStep === 5) {
      // 第 6 幕清障碍跳过/完成 -> 进入第 7 幕立碑起名
      app.state.tutorialStep = 6;
      app.placement = null;
      app.selectedObstacleId = null;
      saveState(app.state);
      syncVillageUiNow();
      setTimeout(() => openNamingCeremonyIfReady(), 250);
    }
  },
  onExecuteGuideAction: (actionId) => executeGuideAction(actionId),
  onToggleNextStepCollapsed: () => {
    if (!app.state) return;
    const cur = Boolean(app.state.guidesSeen?._nextCollapsed);
    markGuideSeen(app.state, '_nextCollapsed', !cur);
    audio.play('tap');
    syncVillageUiNow();
  },
  onMarkGuideSeen: (key) => {
    if (!app.state || !key) return;
    markGuideSeen(app.state, key, true);
    if (app.ui.activeModal) app.ui.renderActiveModal(true);
  },

  onToggleAudio: () => {
    audio.unlock();
    audio.setEnabled(!audio.enabled);
    app.ui.updateAudioButton(audio.enabled);
    if (audio.enabled) audio.play('tap');
    app.ui.showToast(audio.enabled ? '声音已开启' : '声音已总静音');
  },

  onToggleBgm: () => {
    audio.unlock();
    audio.setBgmEnabled(!audio.bgmEnabled);
    app.ui.updateAudioButton(audio.enabled);
    if (audio.isSfxActive()) audio.play('tap');
    app.ui.showToast(audio.isBgmActive() ? '背景音乐已开启' : '背景音乐已关闭');
  },

  onToggleSfx: () => {
    audio.unlock();
    audio.setSfxEnabled(!audio.sfxEnabled);
    app.ui.updateAudioButton(audio.enabled);
    if (audio.isSfxActive()) audio.play('tap');
    app.ui.showToast(audio.isSfxActive() ? '游戏音效已开启' : '游戏音效已关闭');
  },

  onRecenter: () => {
    audio.play('tap');
    app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
  },

  onBuilderPillClick: () => {
    if (!app.state || app.scene !== 'village') return;
    audio.unlock();
    audio.play('tap');
    const now = Date.now();
    const busyList = (app.state.buildings || []).filter(
      (b) => (b.status === 'building' || b.status === 'upgrading') && (b.finishAt || 0) > now
    );
    if (busyList.length > 0) {
      const target = busyList[app.builderFocusIdx % busyList.length];
      app.builderFocusIdx = (app.builderFocusIdx + 1) % busyList.length;
      const sz = BUILDINGS[target.type]?.size || 2;
      app.selectedBuildingId = target.id;
      app.selectedObstacleId = null;
      app.ui.closeModal(true);
      app.renderer.centerOnGrid(target.x + sz * 0.5, target.y + sz * 0.5, Math.max(app.renderer.camera.zoom, 1.55));
      app.renderer.triggerBuildingTap(target.id);
      syncVillageUiNow();
      return;
    }
    app.ui.showToast('建筑工人全部空闲，快去建造新设施吧！', 'info');
    app.ui.openModal('shop', 'resource');
  },

  onRenameVillage: (rawName) => {
    if (!app.state) return;
    const res = readResult(setVillageName(app.state, rawName));
    if (!res.ok) {
      showErrorThrottled(res.reason || '请输入有效的部落名称');
      return;
    }
    audio.play('tap');
    app.ui.showToast(`部落名称已更新为「${res.data.villageName}」`, 'success');
    syncVillageUiNow();
    if (app.ui.activeModal?.kind === 'settings') {
      app.ui.renderActiveModal(true);
    }
  },

  onClearSelection: () => {
    app.selectedBuildingId = null;
    app.selectedObstacleId = null;
    audio.play('tap');
    syncVillageUiNow();
  },

  onClearObstacle: (obstacleId) => {
    const res = readResult(clearObstacle(app.state, obstacleId));
    if (!res.ok) {
      showErrorThrottled(res.reason || '金币不足，无法清理障碍物');
      return;
    }
    const obs = res.data?.obstacle;
    const cfg = res.data?.cfg || OBSTACLES[obs?.kind];
    const gems = res.data?.gemsGained || 1;
    app.selectedObstacleId = null;
    audio.play('clearObstacle');
    if (obs) {
      const sz = obs.size || cfg?.size || 1;
      app.renderer.spawnVillageEffect('clearObstacle', obs.x + sz * 0.5, obs.y + sz * 0.5, `+${gems} 宝石`);
    }
    const xpRes = res.data?.xpResult;
    if (xpRes?.leveledUp) {
      app.ui.showLevelUpBanner(xpRes.newLevel, xpRes);
    } else {
      app.ui.showToast(`清理了「${cfg?.name || '障碍物'}」，发现 ${gems} 颗宝石！`, 'success');
    }
    if (app.state.tutorialStep === 5 && getBuildingCount(app.state, 'wall') >= 2) {
      app.state.tutorialStep = 6;
      saveState(app.state);
      syncVillageUiNow();
      setTimeout(() => openNamingCeremonyIfReady(), 550);
      return;
    }
    syncVillageUiNow();
  },

  onSkipTutorial: () => {
    clearIntroTimers();
    app.introPhase = '';
    app.introRaid = null;
    app.namingPromptShown = false;
    app.ui.hideOverlay();
    app.state.tutorialStep = 99;
    saveState(app.state);
    audio.play('tap');
    app.ui.showToast('已跳过新手引导，随时可在「设置」里体验新开场剧情！', 'info');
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
        ? '欢迎回到烽火部落，快升级 2 级大本营进化为【合金要塞】！'
        : '首领拓荒大礼包已入库！攒资源升级 2 级大本营，进化为【合金要塞】！',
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

  // ---- 弈子酒馆（刷牌 / 锁店 / 按需加载胸像与动作表） ----
  onToggleShopLock: () => {
    const res = readResult(toggleHeroShopLock(app.state));
    if (!res.ok) return;
    audio.play('tap');
    app.ui.showToast(res.data?.locked ? '已锁定当前商店卡池（防误刷）' : '已解锁商店卡池，可自由刷新', 'info');
    app.ui.renderActiveModal(true);
  },

  onEnsureHeroPortraits: (heroIds = []) => {
    if (!Array.isArray(heroIds)) return;
    for (const hid of heroIds) {
      app.renderer?.ensureHeroAssets?.(hid, { includeSheet: false });
    }
  },

  onRollHeroShop: (useChip) => {
    const res = readResult(rollHeroShop(app.state, useChip));
    if (!res.ok) {
      showErrorThrottled(res.reason || '刷新商店失败');
      return;
    }
    audio.play('shopRoll');
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  onBuyHeroOffer: (index) => {
    const res = readResult(buyHeroOffer(app.state, index));
    if (!res.ok) {
      showErrorThrottled(res.reason || '无法招募该弈子');
      return;
    }
    const boughtHid = res.data?.hero?.heroId;
    if (boughtHid) {
      // 按需异步加载刚招募英雄的 8×12 真 3D 动作表，主城巡逻与攻城即刻流畅播放！
      app.renderer?.ensureHeroAssets?.(boughtHid, { includeSheet: true });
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
    syncTutorialAutoAdvance(true);
    app.ui.renderActiveModal(true);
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

  onQuickWallRow: (buildingId) => {
    const b = app.state.buildings.find((x) => x.id === buildingId);
    app.selectedBuildingId = null;
    beginBuildPlacement('wall');
    if (b && app.placement) {
      // 优先沿着已有城墙延伸方向继续连铺（如横排续横、竖排续竖），再兜底相邻空位
      const baseDirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      const hasWallAt = (x, y) => app.state.buildings.some((w) => w.type === 'wall' && w.x === x && w.y === y);
      const dirs = [
        ...baseDirs.filter(([dx, dy]) => hasWallAt(b.x - dx, b.y - dy)),
        ...baseDirs.filter(([dx, dy]) => !hasWallAt(b.x - dx, b.y - dy)),
      ];
      for (const [dx, dy] of dirs) {
        const nx = b.x + dx;
        const ny = b.y + dy;
        if (canPlaceBuilding(app.state.buildings, nx, ny, 1, null, app.state.obstacles)) {
          app.placement.gx = nx;
          app.placement.gy = ny;
          app.placement.valid = true;
          app.placement.lastWallPos = { gx: b.x, gy: b.y };
          break;
        }
      }
      app.ui.showToast('已进入城墙连铺：直接点按或滑动草坪连续摆放！', 'info');
      syncVillageUiNow();
    }
  },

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
      if (getBusyBuilders(app.state) >= (app.state.builders || 1)) {
        maybeTriggerMilestone('first_builder_limit', 250);
      }
      return;
    }
    saveState(app.state);
    audio.play('build');
    if (b) {
      const cfg = BUILDINGS[b.type];
      const sz = cfg?.size || 2;
      const isInstantUp = b.status === 'idle';
      if (isInstantUp) {
        app.renderer.triggerBuildingComplete(b.id, b.x, b.y, sz);
        const xpAdd = Number(res.data?.xpGained || res.data?.xpResult?.xpAdded || 0);
        app.ui.showToast(`${cfg?.name || '建筑'} 升至 ${b.level}级！${xpAdd > 0 ? ` 经验+${xpAdd}` : ''}`, 'success');
        if (res.data?.xpResult?.leveledUp) {
          app.ui.showLevelUpBanner(res.data.xpResult.newLevel, res.data.xpResult);
        }
      } else {
        app.renderer.triggerBuildingTap(b.id);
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
      app.renderer.triggerBuildingComplete(b.id, b.x, b.y, sz);
      if (app.state.tutorialStep === 1 && b.type === 'cannon' && !wasUpgrade) {
        triggerIntroRaidCharge();
      }
      if (b.type === 'townhall' && wasUpgrade) {
        app.ui.showTownhallEvoBanner(b.level);
        maybeTriggerMilestone(`th${b.level}_unlock`, 2500);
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
      const caps = getStorageCaps(app.state);
      if ((app.state.gold || 0) >= caps.gold * 0.96 || (app.state.elixir || 0) >= caps.elixir * 0.96) {
        maybeTriggerMilestone('first_storage_limit', 250);
      }
      return;
    }
    saveState(app.state);
    audio.play('collect');
    const gained = res.data?.amount ?? 0;
    const isGold = b.type === 'goldmine';
    const effectType = isGold ? 'collectGold' : 'collectElixir';
    app.renderer.spawnVillageEffect(effectType, b.x + 1, b.y + 1, gained > 0 ? `+${formatNum(gained)}` : '已收取');
    if (gained > 0) {
      launchCollectFlyTokens(b.x + 1, b.y + 1, isGold ? 'gold' : 'elixir', gained);
    }
    syncTutorialAutoAdvance(true);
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
      maybeTriggerMilestone('first_storage_limit', 250);
      return;
    }
    saveState(app.state);
    audio.play('collect');
    const collectedList = Array.isArray(res.data?.collectedBuildings) ? res.data.collectedBuildings : [];
    for (const cb of collectedList) {
      const isGold = cb.resourceType === 'gold';
      app.renderer.spawnVillageEffect(
        isGold ? 'collectGold' : 'collectElixir',
        cb.x + 1,
        cb.y + 1,
        `+${formatNum(cb.amount)}`
      );
      launchCollectFlyTokens(cb.x + 1, cb.y + 1, isGold ? 'gold' : 'elixir', cb.amount);
    }
    const parts = [];
    if (g > 0) parts.push(`金币 +${formatNum(g)}`);
    if (e > 0) parts.push(`圣水 +${formatNum(e)}`);
    app.ui.showToast(`已收取 ${parts.join('，')}`, 'success');
    syncTutorialAutoAdvance(true);
    syncVillageUiNow();
  },

  // ---- 兵营与科技 ----
  onTrainTroop: (troopId, count) => {
    const fastOpts = app.state.tutorialStep === 3 ? { fastTrainSec: 1 } : {};
    const res = readResult(trainTroop(app.state, troopId, count, fastOpts));
    if (!res.ok) {
      showErrorThrottled(res.reason || '圣水不足或兵营已满');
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
      showErrorThrottled(res.reason || '兵营已满或圣水不足');
      return;
    }
    if (app.state.tutorialStep === 3 && Array.isArray(app.state.trainingQueue)) {
      for (const q of app.state.trainingQueue) {
        q.durationSec = Math.min(q.durationSec || 1, 1);
        q.remainingSec = Math.min(q.remainingSec || 1, 1);
      }
    }
    saveState(app.state);
    audio.play('build');
    const added = res.data?.queuedCount ?? 0;
    app.ui.showToast(added > 0 ? `已加入 ${added} 名部落士兵开始训练！` : '已补满均衡作战编队！', 'success');
    app.ui.renderActiveModal(true);
    syncVillageUiNow();
  },

  onInstantFillArmy: () => {
    const res = readResult(instantFillArmyTroops(app.state));
    if (!res.ok) {
      showErrorThrottled(res.reason || '无法补满常规兵');
      return;
    }
    saveState(app.state);
    audio.play('build');
    app.ui.showToast(`已火速补满 ${res.data?.addedCount || 0} 名常规兵，花费圣水 ${formatNum(res.data?.totalCost || 0)}！`, 'success');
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

  // ---- 出征模式（闯关 / 掠夺 / 守城） ----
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
  onRerollRaidInBattle: () => {
    if (app._sceneTransitioning || !app.battle || app.battle.finished) return;
    const snap = app.battle.getSnapshot();
    if (snap.mode !== 'attack' || !snap.isRaid || snap.battleStarted || snap.hasDeployedAny) return;
    if ((app.state.gold || 0) < RAID_REROLL_COST) {
      showErrorThrottled(`金币不足，更换对手需要 ${RAID_REROLL_COST} 金币`);
      return;
    }
    app.state.gold -= RAID_REROLL_COST;
    saveState(app.state);
    audio.play('tap');
    const nextTarget = generateRaidBase(getTHLevel(app.state), app.state.trophies || 0);
    app.raidTarget = null;
    startRaidBattle(nextTarget);
  },
  getDefenseWavePreview: () => getFreshDefensePreview(),
  onStartDefense: () => startDefenseBattle(),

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
    saveState(app.state, { flushIdb: true });
    app.selectedBuildingId = null;
    app.placement = null;
    app.dragMove = null;
    app.raidTarget = null;
    app.renderer.clearVillageVisuals();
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
    app.dragMove = null;
    app.raidTarget = null;
    app.renderer.clearVillageVisuals();
    audio.play('tap');
    app.ui.closeModal(true);
    app.ui.showToast('部落存档已重置，欢迎重新起航！', 'success');
    app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5);
    syncVillageUiNow();
  },

  // ---- 战斗内控制 ----
  onSelectBattleCard: (card) => {
    if (!app.battle || app.battle.mode !== 'attack') return;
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
    if (!app.battle || app.battle.finished || app._sceneTransitioning) return;
    const snap = app.battle.getSnapshot();
    if (snap.mode === 'attack' && !snap.hasDeployedAny) {
      audio.play('tap');
      returnToVillage();
      return;
    }
    const isDef = app.battle.mode === 'defense';
    app.ui.showConfirmDialog({
      title: isDef ? '结束防线演练？' : '确认撤退？',
      message: isDef
        ? '提前结束将按未守住结算，不会损失你金库原有资源。'
        : '立即撤退将按当前已掠夺资源与摧毁星数进行结算。',
      confirmText: isDef ? '确认结束' : '确认撤退',
      confirmStyle: 'btn-red',
      onConfirm: () => {
        if (app.battle && !app.battle.finished) {
          app.battle.surrender();
        }
      },
    });
  },

  onReturnVillage: () => returnToVillage(),

  // v17 守城主动城防应急技能 & 英雄手点大招 & 自动放大招开关
  onCastDefenseSkill: (skillId, gx = null, gy = null) => {
    if (!app.battle || app.battle.mode !== 'defense' || app.battle.finished) return;
    const res = app.battle.castDefenseSkill(skillId, gx, gy);
    if (!res.ok) {
      showErrorThrottled(res.reason || '技能冷却中');
      return;
    }
    if (skillId === 'emp') app.renderer.triggerImpactVfx(5.2, 0.24, true);
    else if (skillId === 'overclock') app.renderer.triggerImpactVfx(3.2, 0.16, false);
    for (const sfx of app.battle.consumeSfx()) audio.play(sfx);
    app.ui.updateBattleHud(app.battle.getSnapshot(), app.selectedBattleCard);
  },

  onTriggerDefenseHeroUlt: (uid) => {
    if (!app.battle || app.battle.mode !== 'defense' || app.battle.finished) return;
    const res = app.battle.triggerDefenseHeroUlt(uid);
    if (!res.ok) {
      showErrorThrottled(res.reason || '怒气未满');
      return;
    }
    app.renderer.triggerImpactVfx(4.8, 0.22, true);
    audio.play('ultImpact');
    for (const sfx of app.battle.consumeSfx()) audio.play(sfx);
    app.ui.updateBattleHud(app.battle.getSnapshot(), app.selectedBattleCard);
  },

  onToggleDefenseAutoUlt: () => {
    if (!app.battle || app.battle.mode !== 'defense') return;
    const next = app.battle.toggleDefenseAutoUlt();
    audio.play('tap');
    app.ui.showToast(next ? '已开启满怒 2.5s 自动兜底释放大招' : '已切换为纯手动释放英雄大招', 'info');
    app.ui.updateBattleHud(app.battle.getSnapshot(), app.selectedBattleCard);
  },

  onHeroUltBurst: (isHighTier = false) => {
    app.renderer.triggerImpactVfx(isHighTier ? 5.4 : 3.8, 0.20, true);
    audio.play('ultImpact');
  },
};

// ==================== 主循环 ====================

function mainLoop(perfNow) {
  requestAnimationFrame(mainLoop);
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
              // 统一由 triggerBuildingComplete 触发弹性放大、单次光柱与星火，避免双倍光柱与震屏
              app.renderer.triggerBuildingComplete(b.id, b.x, b.y, sz);
              // 第 2 幕加农炮落成瞬间立刻进入守家战，不弹多余绿条避免与顶部守家横幅叠字
              if (app.state.tutorialStep === 1 && b.type === 'cannon' && !isUpgrade) {
                triggerIntroRaidCharge();
              } else if (app.state.tutorialStep === 3 && b.type === 'barracks' && !isUpgrade) {
                app.ui.showToast('赛博兵营落成！点兵营亲手训练第一批部落士兵！', 'success');
              } else if (app.state.tutorialStep === 4 && b.type === 'tavern' && !isUpgrade) {
                app.ui.showToast('英雄酒馆落成！快点开招募你的第一位赛博英雄！', 'success');
              } else {
                app.ui.showToast(toastText, 'success');
              }
              if (b.type === 'townhall' && isUpgrade) {
                app.ui.showTownhallEvoBanner(b.level);
                maybeTriggerMilestone(`th${b.level}_unlock`, 2500);
                shownSpecialBanner = true;
              }
            }
          }
          const levelUps = Array.isArray(tickRes.commanderLevelUps) ? tickRes.commanderLevelUps : [];
          if (levelUps.length > 0 && !shownSpecialBanner) {
            const topUp = levelUps[levelUps.length - 1];
            app.ui.showLevelUpBanner(topUp.level ?? app.state.commanderLevel, topUp);
          }
          syncTutorialAutoAdvance(true);
          if (app.ui.activeModal) app.ui.renderActiveModal(true);
          syncVillageUiNow();
        }
        if (tickRes.completedTroops && tickRes.completedTroops.length > 0) {
          const prevTut = app.state.tutorialStep;
          const tutAdvanced = syncTutorialAutoAdvance(true);
          if (tutAdvanced && prevTut === 3 && app.state.tutorialStep === 4) {
            audio.play('star');
            app.ui.closeModal(true);
            app.ui.showToast('第一批小兵已在兵营旁列阵！快建造英雄酒馆招将！', 'success');
            syncVillageUiNow();
          } else if (app.ui.activeModal && app.ui.activeModal.kind === 'army') {
            app.ui.renderActiveModal(true);
          }
        }
        if (tickRes.changed) {
          saveState(app.state);
        }
      }
    }

    updateIntroRaid(dtSec);

    const viewCtx = getVillageViewCtx(nowMs);
    app.renderer.renderVillage(app.state, viewCtx);

    if (nowMs - app.lastHudSyncMs >= 120) {
      app.lastHudSyncMs = nowMs;
      app.ui.updateVillageHud(app.state, viewCtx);
    }
  } else if (app.scene === 'battle' && app.battle) {
    if (!app.battle.finished) {
      app.battle.update(dtSec);
    }

    const sfxList = app.battle.consumeSfx();
    for (const sfx of sfxList) {
      audio.play(sfx);
    }

    const snap = app.battle.getSnapshot();
    if (app.selectedBattleBuildingId) {
      const stillAlive = (snap.buildings || []).some(
        (b) => b.id === app.selectedBattleBuildingId && !b.destroyed
      );
      if (!stillAlive) app.selectedBattleBuildingId = null;
    }
    const showForbidden =
      snap.mode === 'attack' &&
      !snap.finished &&
      (snap.phase === 'scout' || Boolean(app.selectedBattleCard && app.selectedBattleCard.kind !== 'spell'));

    const deployGuideMode =
      snap.mode === 'attack' && !snap.finished
        ? (app.state?.tutorialStep === 2 && app.battle?.isIntroRevenge
            ? (app.tutBattleStage === 1 ? 'tank' : app.tutBattleStage === 2 ? 'dps' : null)
            : (nowMs < (app.battleGreenPulseUntil || 0) ? 'outerPulse' : null))
        : null;

    app.renderer.renderBattle(snap, {
      selectedCard: app.selectedBattleCard,
      selectedBattleBuildingId: app.selectedBattleBuildingId,
      hoverTile: app.hoverTile,
      showForbidden,
      deployGuideMode,
      nowMs,
    });

    app.ui.updateBattleHud(snap, app.selectedBattleCard);
    app.ui.updateTutorial(app.state, false, false, snap, {
      battleTutStage: app.tutBattleStage,
      battleTutStage3Until: app.tutBattleStage3Until,
    });

    if (snap.finished && !app.battleResultShown && snap.result) {
      handleBattleFinished(snap.result);
    }
  }
}

// ==================== 初始化启动 ====================

async function boot() {
  const canvas = document.getElementById('game-canvas');
  const hadLocal = hasAnyLocalSave();
  app.state = loadState();
  if (!hadLocal) {
    const recovered = await recoverStateFromIndexedDB(300);
    if (recovered) {
      app.state = recovered;
      saveState(app.state, { flushIdb: true });
    }
  }
  app.renderer = new GameRenderer(canvas, { deferPreload: true });
  app.ui = new UIController(actions);

  const initTick = tickState(app.state, Date.now());
  saveState(app.state, { flushIdb: true });
  app.pendingOfflineSummary = initTick && initTick.offlineSummary ? initTick.offlineSummary : null;

  syncForceLandscape();
  app.renderer.resize();
  app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5, undefined, true);

  let resizeTimer = null;
  const handleViewportChange = () => {
    // 软键盘弹出焦点保护：聚焦输入框时锁定横竖屏状态，并同步紧凑安全输入浮层尺寸让按钮 100% 留在可视区内
    if (isTextInputFocused()) {
      syncKeyboardCompactInput();
      return;
    }
    syncForceLandscape();
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (isTextInputFocused()) {
        syncKeyboardCompactInput();
        return;
      }
      syncForceLandscape();
      app.renderer.resize();
      if (app.scene === 'village' || app.scene === 'battle') {
        app.renderer.centerOnGrid(GRID_SIZE * 0.5, GRID_SIZE * 0.5, undefined, app.scene === 'battle', {
          battleView: app.scene === 'battle',
        });
      }
      app.ui.syncRotateHint();
      syncVillageUiNow();
    }, 80);
  };
  window.addEventListener('resize', handleViewportChange);
  window.addEventListener('orientationchange', handleViewportChange);
  window.visualViewport?.addEventListener('resize', handleViewportChange);
  document.addEventListener('focusin', (e) => {
    const tag = String(e.target?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) {
      syncKeyboardCompactInput();
      setTimeout(() => {
        syncKeyboardCompactInput();
        e.target?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
      }, 120);
    }
  });
  // 手机收起软键盘失焦后，延迟恢复视口自适应
  document.addEventListener('focusout', (e) => {
    const tag = String(e.target?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) {
      setTimeout(() => {
        if (!isTextInputFocused()) {
          syncKeyboardCompactInput();
          handleViewportChange();
        }
      }, 220);
    }
  });

  // 安全注册轻量 PWA Service Worker（仅在 http/https 下生效，弱网秒开且改版必生效）
  if (
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    (window.location.protocol === 'https:' || window.location.protocol === 'http:')
  ) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resetCanvasPointers();
      saveState(app.state, { flushIdb: true });
    } else if (app.scene === 'village') {
      const resumed = tickState(app.state, Date.now());
      saveState(app.state);
      if (resumed && resumed.offlineSummary) {
        if (app.splashOpen) {
          app.pendingOfflineSummary = resumed.offlineSummary;
        } else if (!app.ui.isModalOpen()) {
          app.ui.showOfflineSummary(resumed.offlineSummary);
        }
      }
      syncVillageUiNow();
    }
  });

  // 电脑端快捷键：封面按 Enter/Space 进入游戏；按 Esc 按层级依次关闭弹窗 / 取消放置 / 取消选中
  window.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || Boolean(e.target?.isContentEditable);

    if (app.splashOpen) {
      if (!isTyping && app.splashReady && (e.key === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        enterGameFromSplash();
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      if (app.ui.isOverlayOpen()) {
        if (!app.namingPromptShown) {
          app.ui.hideOverlay();
          audio.play('tap');
        }
        return;
      }
      if (app.ui.activeModal) {
        app.ui.closeModal();
        return;
      }
      if (app.scene === 'village') {
        if (app.placement) {
          cancelPlacement();
          return;
        }
        if (app.selectedBuildingId || app.selectedObstacleId) {
          app.selectedBuildingId = null;
          app.selectedObstacleId = null;
          audio.play('tap');
          syncVillageUiNow();
        }
        return;
      }
      if (app.scene === 'battle') {
        if (app.selectedBattleCard || app.selectedBattleBuildingId) {
          app.selectedBattleCard = null;
          app.selectedBattleBuildingId = null;
          audio.play('tap');
          if (app.battle) {
            app.ui.updateBattleHud(app.battle.getSnapshot(), null);
          }
        }
      }
    }
  });

  window.addEventListener('beforeunload', () => {
    resetCanvasPointers();
    saveState(app.state, { flushIdb: true });
  });
  window.addEventListener('pagehide', () => {
    resetCanvasPointers();
    saveState(app.state, { flushIdb: true });
  });

  setupCanvasInput(canvas);
  app.ui.updateAudioButton(audio.enabled);
  app.ui.setSceneMode('village');
  syncVillageUiNow();

  // 检查是否携带 ?demoIntro=1 试玩新开场参数（100% 保护原有本地存档绝不覆盖！）
  let wantsDemoIntro = false;
  try {
    wantsDemoIntro = new URLSearchParams(window.location.search).get('demoIntro') === '1';
  } catch {}

  if (wantsDemoIntro) {
    enterIntroDemoSandbox({ fromBoot: true });
  } else {
    startSplashSequence({ forceManualEnter: false, isDemo: false, instantReady: false });
  }

  window.__CLASH_APP__ = {
    getState: () => app.state,
    getScene: () => app.scene,
    isSplashOpen: () => app.splashOpen,
    isSplashReady: () => app.splashReady,
    getRenderer: () => app.renderer,
    getBattle: () => app.battle,
    getBattleSnapshot: () => (app.battle ? app.battle.getSnapshot() : null),
    startCampaign: (lv) => startCampaignBattle(lv),
    setIntroRaid: (r) => { app.introRaid = r; },
    openModal: (k, t) => app.ui.openModal(k, t),
    syncUi: () => syncVillageUiNow(),
    enterIntroDemo: () => enterIntroDemoSandbox({ fromBoot: false }),
    exitIntroDemo: () => exitIntroDemoSandbox(),
    selectBuilding: (id) => {
      app.selectedBuildingId = id || null;
      app.selectedObstacleId = null;
      syncVillageUiNow();
    },
    selectObstacle: (id) => {
      app.selectedObstacleId = id || null;
      app.selectedBuildingId = null;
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
