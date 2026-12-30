/**
 * 《烽火部落 · 赛博之城》5.0 单主线 UI 控制器
 * 100% 简体中文 · 阳光毛玻璃青金细边质感 · 1~5 级赛博城堡进化 / 英雄酒馆 / 打怪攻城闯关
 */

import {
  GRID_SIZE,
  BUILDINGS,
  OBSTACLES,
  TOWNHALL_TIERS,
  MONSTERS,
  TROOPS,
  SPELLS,
  HEROES,
  HERO_ORDER,
  HERO_INTERACT_LINES,
  TRAITS,
  TRAIT_ORDER,
  ROLES,
  ROLE_ORDER,
  LEAGUES,
  QUESTS,
  CAMPAIGN_LEVELS,
  RAID_REROLL_COST,
  getLeague,
} from './config.js';
import {
  isForceLandscape,
  getStageElement,
  getStageSize,
  mapViewportRectToStage,
} from './viewport.js';
import {
  BENCH_MAX_SIZE,
  getTHLevel,
  getCommanderXpProgress,
  getMaxBuildingLevelForTH,
  getStorageCaps,
  getArmyCapacity,
  getArmyUsed,
  getTotalArmyUsed,
  estimateInstantFillArmyCost,
  getSpellCapacity,
  getSpellUsed,
  getBusyBuilders,
  getBuildingCount,
  hasBuiltBuilding,
  getNextBuildCost,
  getGemCostForSeconds,
  getQuestProgress,
  getClaimableQuestCount,
  getHeroSquadLimit,
  getSquadHeroes,
  getActiveSquadTraits,
  getShopRollCost,
  getHeroSellValue,
  canAnyShopOfferMerge,
  exportSaveCode,
  getSaveMeta,
  isGuideSeen,
  getPoppyNextStep,
} from './state.js';
import {
  COST_META,
  getHeroPortraitSvg,
  getMonsterPortraitSvg,
  getGuidePortraitSvg,
  getRoleIconSvg,
  getRoleBadgeHtml,
  getTraitIconSvg,
  getTroopIconSvg,
  getSpellIconSvg,
  getBuildingIconSvg,
  getIconSvg,
  getLeagueBadgeSvg,
} from './portraits.js';

export {
  getHeroPortraitSvg,
  getMonsterPortraitSvg,
  getTraitIconSvg,
  getTroopIconSvg,
  getSpellIconSvg,
  getBuildingIconSvg,
  getIconSvg,
  getLeagueBadgeSvg,
};

// ==================== 格式化工具 ====================

export function formatNum(n) {
  const val = Math.max(0, Math.floor(Number(n) || 0));
  if (val >= 100000) return `${(val / 10000).toFixed(1)}万`;
  return val.toLocaleString('zh-CN');
}

export function formatCompact(n) {
  const val = Math.max(0, Math.floor(Number(n) || 0));
  if (val >= 10000) {
    const w = val / 10000;
    return `${w >= 10 ? Math.floor(w) : w.toFixed(1)}万`;
  }
  return String(val);
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  if (s <= 0) return '秒建';
  if (s < 60) return `${s}秒`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}分${rem}秒` : `${m}分钟`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? `${h}小时${rm}分` : `${h}小时`;
}

export function formatTimer(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function starString(star) {
  const n = Math.max(1, Math.min(3, Math.floor(Number(star) || 1)));
  return '★'.repeat(n);
}

function isBuildingBusy(b, nowMs = Date.now()) {
  if (!b) return false;
  if (b.status === 'building' || b.status === 'upgrading') {
    return (b.finishAt || 0) > nowMs;
  }
  return false;
}

function getBuildingStored(b) {
  return Math.floor(Number(b?.stored) || 0);
}

function getBuildingLevelConfig(type, level) {
  const cfg = BUILDINGS[type];
  if (!cfg || !cfg.levels) return null;
  return cfg.levels.find((l) => l.level === level) || cfg.levels[Math.max(0, level - 1)] || cfg.levels[0];
}

function getTroopLevelConfig(troopId, level) {
  const cfg = TROOPS[troopId];
  if (!cfg || !cfg.levels) return null;
  return cfg.levels.find((l) => l.level === level) || cfg.levels[Math.max(0, level - 1)] || cfg.levels[0];
}

const FALLBACK_TH_TIERS = {
  1: { level: 1, name: '赛博前哨', tagline: '阳光绿野的赛博建城起点', unlocks: ['赛博金矿', '赛博兵营', '赛博加农炮'] },
  2: { level: 2, name: '合金要塞', tagline: '白钛合金要塞与全息战旗', unlocks: ['激光箭塔', '爆破拆墙兵', '3人英雄编队'] },
  3: { level: 3, name: '能源堡垒', tagline: '双层立体要塞与青蓝晶塔', unlocks: ['脉冲迫击炮', '奥术科技所', '4人英雄编队'] },
  4: { level: 4, name: '鎏金晶堡', tagline: '三层白钛鎏金主堡与悬浮晶核', unlocks: ['奥术法师塔', '5人英雄编队', '高阶英雄卡池'] },
  5: { level: 5, name: '霓虹王城', tagline: '宏伟霓虹王殿与四翼能量光翼', unlocks: ['全设施满编', '终阶传说战力', '6人王牌编队'] },
};

function getTownhallTierInfo(level) {
  const lv = Math.max(1, Math.min(5, Math.floor(Number(level) || 1)));
  return (TOWNHALL_TIERS && TOWNHALL_TIERS[lv]) || FALLBACK_TH_TIERS[lv];
}

function readCommanderXp(state) {
  const raw = typeof getCommanderXpProgress === 'function' ? getCommanderXpProgress(state) : null;
  const level = Math.max(1, Number(raw?.level ?? state?.commanderLevel ?? 1));
  const current = Math.max(0, Math.floor(Number(raw?.xp ?? raw?.current ?? raw?.currentXp ?? state?.commanderXp ?? 0)));
  const required = Math.max(1, Math.floor(Number(raw?.xpForNext ?? raw?.required ?? raw?.nextLevelXp ?? 100)));
  const pctRaw = raw?.pct ?? raw?.progressPct ?? (current / required) * 100;
  const pct = Math.max(0, Math.min(100, Math.round(Number(pctRaw) || 0)));
  const auraPct = Math.max(0, Math.round(Number(raw?.auraPct ?? raw?.buffPct ?? (level - 1) * 3)));
  return { level, current, required, pct, auraPct };
}

const TUTORIAL_STEPS = [
  {
    act: '第1幕',
    title: '欢迎接管赛博前哨！',
    desc: '首领，欢迎接管这片阳光绿野领地！快看看你的 1 级小城堡和建筑工人小屋吧。',
  },
  {
    act: '第2幕',
    title: '紧急修建赛博加农炮守家！',
    desc: '点右下「建造」修建第 1 座赛博加农炮（新手送 2 秒快建），轰飞来犯侦察小怪！',
  },
  {
    act: '第3幕',
    title: '借盟友援军反击复仇首战！',
    desc: '联盟先遣援军临时助阵，点左下「进攻！」学会红线外放兵、肉盾扛炮与三星拆城法则！',
  },
  {
    act: '第4幕',
    title: '战利品建家、收菜与亲手练兵',
    desc: '修建金矿、圣水井并点气泡收菜，再建赛博兵营亲手训练第一批真正属于自己的部落小兵！',
  },
  {
    act: '第5幕',
    title: '赛博英雄酒馆 · 招将刷牌凑羁绊',
    desc: '建起英雄酒馆招 2 位主力英雄，体验免费刷牌、点亮 2 人羁绊与三合一升星！',
  },
  {
    act: '第6幕',
    title: '布阵守家：城墙连铺与清障碍赚宝石',
    desc: '顺手连铺 2 段能量石墙护城，再认识草坪边缘灌木岩石清理白捡 1~3 颗宝石！',
  },
  {
    act: '第7幕',
    title: '立碑起名 · 领拓荒大礼包正式出师！',
    desc: '为你的部落刻下响亮的名号，领取丰厚拓荒礼包并解锁右上「？」全阶段玩法宝典！',
  },
];

// ==================== UIController 主类 ====================

export class UIController {
  constructor(actions) {
    this.actions = actions;
    this.activeModal = null; // { kind, tab }
    this.selectedTraitDetailId = null;
    this.tavernRoleFilter = 'all';
    this.codexCostFilter = 'all';
    this.codexTraitFilter = 'all';
    this._rotateHintDismissed = false;
    this._sceneTransitionTimer = null;
    this.lastBattleCardSig = '';
    this.lastBattleStars = -1;
    this.lastBattleTraitSig = '';
    this.seenSkillBannerIds = new Set();
    this.battleTipTimer = null;
    this.starupTimer = null;
    this._bannerQueue = [];
    this._bannerShowing = false;
    this._saveImportOpen = false;
    this.modalRefreshTimer = null;
    this._cacheDom();
    this._injectStaticIcons();
    this._bindStaticEvents();
    this.syncRotateHint();
  }

  _cacheDom() {
    this.el = {
      sceneTransition: document.getElementById('scene-transition'),
      cloudTransitionLabel: document.getElementById('cloud-transition-label'),
      splashCover: document.getElementById('splash-cover'),
      btnSplashAudio: document.getElementById('btn-splash-audio'),
      splashDemoBadge: document.getElementById('splash-demo-badge'),
      splashSaveBadge: document.getElementById('splash-save-badge'),
      splashProgressWrap: document.getElementById('splash-progress-wrap'),
      splashProgressFill: document.getElementById('splash-progress-fill'),
      splashStatus: document.getElementById('splash-status'),
      splashActions: document.getElementById('splash-actions'),
      btnSplashEnter: document.getElementById('btn-splash-enter'),
      btnSplashReplayIntro: document.getElementById('btn-splash-replay-intro'),
      demoSandboxBar: document.getElementById('demo-sandbox-bar'),
      btnExitDemoSandbox: document.getElementById('btn-exit-demo-sandbox'),
      rotateHintBar: document.getElementById('rotate-hint-bar'),
      btnTryLandscape: document.getElementById('btn-try-landscape'),
      btnCloseRotateHint: document.getElementById('btn-close-rotate-hint'),
      toastContainer: document.getElementById('toast-container'),
      starupBanner: document.getElementById('starup-banner'),
      placementBar: document.getElementById('placement-bar'),
      placementTitle: document.getElementById('placement-title'),
      placementSub: document.getElementById('placement-sub'),
      btnPlaceCancel: document.getElementById('btn-place-cancel'),
      btnPlaceConfirm: document.getElementById('btn-place-confirm'),

      villageHud: document.getElementById('village-hud'),
      btnPlayerStatus: document.getElementById('btn-player-status'),
      leagueShield: document.getElementById('league-shield'),
      hudVillageName: document.getElementById('hud-village-name'),
      hudCommanderLv: document.getElementById('hud-commander-lv'),
      hudXpWrap: document.getElementById('hud-xp-wrap'),
      hudXpFill: document.getElementById('hud-xp-fill'),
      hudTrophies: document.getElementById('hud-trophies'),
      hudLeagueName: document.getElementById('hud-league-name'),
      hudThBadge: document.getElementById('hud-th-badge'),
      barGoldFill: document.getElementById('bar-gold-fill'),
      hudGoldText: document.getElementById('hud-gold-text'),
      barElixirFill: document.getElementById('bar-elixir-fill'),
      hudElixirText: document.getElementById('hud-elixir-text'),
      hudChips: document.getElementById('hud-chips'),
      hudGems: document.getElementById('hud-gems'),
      btnBuilders: document.getElementById('btn-builders'),
      hudBuilders: document.getElementById('hud-builders'),
      btnGuide: document.getElementById('btn-guide'),
      btnAudio: document.getElementById('btn-audio'),
      btnSettings: document.getElementById('btn-settings'),
      poppyNextWrap: document.getElementById('poppy-next-wrap'),
      poppyNextPill: document.getElementById('poppy-next-pill'),
      poppyNextAvatar: document.getElementById('poppy-next-avatar'),
      poppyNextTag: document.getElementById('poppy-next-tag'),
      poppyNextText: document.getElementById('poppy-next-text'),
      btnPoppyNextToggle: document.getElementById('btn-poppy-next-toggle'),
      milestoneGuideCard: document.getElementById('milestone-guide-card'),
      btnCollectAll: document.getElementById('btn-collect-all'),
      collectFabAmount: document.getElementById('collect-fab-amount'),
      btnRecenter: document.getElementById('btn-recenter'),

      tutorialSpotlightLayer: document.getElementById('tutorial-spotlight-layer'),
      tutorialHole: document.getElementById('tutorial-hole'),
      tutorialPointer: document.getElementById('tutorial-pointer'),
      tutorialGuideAvatar: document.getElementById('tutorial-guide-avatar'),
      tutorialBanner: document.getElementById('tutorial-banner'),
      tutorialStepNum: document.getElementById('tutorial-step-num'),
      tutorialTitle: document.getElementById('tutorial-title'),
      tutorialDesc: document.getElementById('tutorial-desc'),
      tutorialCtaRow: document.getElementById('tutorial-cta-row'),
      btnTutorialSkip: document.getElementById('btn-tutorial-skip'),

      buildingCard: document.getElementById('building-card'),
      bcardIcon: document.getElementById('bcard-icon'),
      bcardName: document.getElementById('bcard-name'),
      bcardLevel: document.getElementById('bcard-level'),
      bcardStatus: document.getElementById('bcard-status'),
      bcardStats: document.getElementById('bcard-stats'),
      bcardThEvo: document.getElementById('bcard-th-evo'),
      btnBcardClose: document.getElementById('btn-bcard-close'),
      bcardProgressWrap: document.getElementById('bcard-progress-wrap'),
      bcardProgressFill: document.getElementById('bcard-progress-fill'),
      bcardProgressText: document.getElementById('bcard-progress-text'),
      bcardActions: document.getElementById('bcard-actions'),

      btnAttack: document.getElementById('btn-attack'),
      btnTavern: document.getElementById('btn-tavern'),
      btnShop: document.getElementById('btn-shop'),
      btnArmy: document.getElementById('btn-army'),
      btnQuests: document.getElementById('btn-quests'),
      badgeSquad: document.getElementById('badge-squad'),
      dotTavern: document.getElementById('dot-tavern'),
      dotShop: document.getElementById('dot-shop'),
      badgeArmy: document.getElementById('badge-army'),
      dotQuests: document.getElementById('dot-quests'),

      battleHud: document.getElementById('battle-hud'),
      battleOpponentName: document.getElementById('battle-opponent-name'),
      battleLootNums: document.getElementById('battle-loot-nums'),
      battleLootTagG: document.getElementById('battle-loot-tag-g'),
      battleLootTagE: document.getElementById('battle-loot-tag-e'),
      battleLootGold: document.getElementById('battle-loot-gold'),
      battleLootElixir: document.getElementById('battle-loot-elixir'),
      battleTimerLabel: document.getElementById('battle-timer-label'),
      battleTimer: document.getElementById('battle-timer'),
      battleStars: document.getElementById('battle-stars'),
      battlePctLabel: document.getElementById('battle-pct-label'),
      battlePct: document.getElementById('battle-pct'),
      btnRaidNext: document.getElementById('btn-raid-next'),
      btnBattleSpeed: document.getElementById('btn-battle-speed'),
      btnSurrender: document.getElementById('btn-surrender'),
      battleTraitsBar: document.getElementById('battle-traits-bar'),
      skillBannerStack: document.getElementById('skill-banner-stack'),
      battleTip: document.getElementById('battle-tip'),
      battleDeployWrap: document.getElementById('battle-deploy-wrap'),
      battleDeployCards: document.getElementById('battle-deploy-cards'),
      btnDeployScrollL: document.getElementById('btn-deploy-scroll-l'),
      btnDeployScrollR: document.getElementById('btn-deploy-scroll-r'),
      battleDefenseBar: document.getElementById('battle-defense-bar'),
      defenseStatusText: document.getElementById('defense-status-text'),
      defenseHeroesRow: document.getElementById('defense-heroes-row'),
      btnDefSkillOverclock: document.getElementById('btn-def-skill-overclock'),
      btnDefSkillEmp: document.getElementById('btn-def-skill-emp'),
      btnDefSkillRepair: document.getElementById('btn-def-skill-repair'),
      defCdOverclock: document.getElementById('def-cd-overclock'),
      defCdEmp: document.getElementById('def-cd-emp'),
      defCdRepair: document.getElementById('def-cd-repair'),
      btnDefAutoUlt: document.getElementById('btn-def-auto-ult'),
      defenseBaseFill: document.getElementById('defense-base-fill'),
      defenseBasePct: document.getElementById('defense-base-pct'),
      defenseWaveFill: document.getElementById('defense-wave-fill'),
      defenseWavePct: document.getElementById('defense-wave-pct'),

      battleBossBar: document.getElementById('battle-boss-bar'),
      bossBarAvatar: document.getElementById('boss-bar-avatar'),
      bossBarName: document.getElementById('boss-bar-name'),
      bossBarHpText: document.getElementById('boss-bar-hp-text'),
      bossBarFill: document.getElementById('boss-bar-fill'),
      bossSlamWarn: document.getElementById('boss-slam-warn'),
      bossSlamFill: document.getElementById('boss-slam-fill'),
      starupCeremony: document.getElementById('starup-ceremony'),

      modalBackdrop: document.getElementById('modal-backdrop'),
      modalPanel: document.getElementById('modal-panel'),
      modalTitleIcon: document.getElementById('modal-title-icon'),
      modalTitle: document.getElementById('modal-title'),
      btnModalClose: document.getElementById('btn-modal-close'),
      modalTabs: document.getElementById('modal-tabs'),
      modalBody: document.getElementById('modal-body'),
      modalFooter: document.getElementById('modal-footer'),

      overlayBackdrop: document.getElementById('overlay-backdrop'),
      overlayCard: document.getElementById('overlay-card'),
    };
  }

  _injectStaticIcons() {
    document.querySelectorAll('[data-icon]').forEach((node) => {
      const iconName = node.getAttribute('data-icon');
      let size = 18;
      if (node.classList.contains('mini-icon')) size = 13;
      else if (node.classList.contains('res-icon')) size = 20;
      else if (node.classList.contains('attack-cta-icon')) size = 28;
      else if (node.classList.contains('dock-icon')) size = 22;
      else if (node.classList.contains('collect-fab-icon')) size = 17;
      node.innerHTML = getIconSvg(iconName, size);
    });
    if (this.el.btnGuide) this.el.btnGuide.innerHTML = getIconSvg('guide', 20);
    this.el.btnSettings.innerHTML = getIconSvg('settings', 19);
    this.el.btnRecenter.innerHTML = getIconSvg('recenter', 19);
    if (this.el.tutorialGuideAvatar) {
      this.el.tutorialGuideAvatar.innerHTML = getGuidePortraitSvg(58);
    }
    if (this.el.poppyNextAvatar) {
      this.el.poppyNextAvatar.innerHTML = getGuidePortraitSvg(24);
    }
    this.updateAudioButton(true);
  }

  _bindStaticEvents() {
    const on = (el, evt, fn) => el && el.addEventListener(evt, fn);

    on(this.el.btnGuide, 'click', () => this.openModal('guide', 'overview'));
    on(this.el.btnAudio, 'click', () => this.actions.onToggleAudio());
    on(this.el.btnSplashAudio, 'click', () => this.actions.onToggleAudio());
    on(this.el.btnBuilders, 'click', () => this.actions.onBuilderPillClick?.());
    on(this.el.btnSettings, 'click', () => this.openModal('settings'));
    on(this.el.poppyNextPill, 'click', () => {
      if (this._nextStepAction) this.actions.onExecuteGuideAction?.(this._nextStepAction);
    });
    on(this.el.btnPoppyNextToggle, 'click', (e) => {
      e.stopPropagation();
      this.actions.onToggleNextStepCollapsed?.();
    });
    on(this.el.milestoneGuideCard, 'click', (e) => {
      const actBtn = e.target.closest('[data-mguide-action]');
      if (actBtn) {
        const act = actBtn.getAttribute('data-mguide-action');
        if (act === 'close') this.hideMilestoneCard();
        else this.actions.onExecuteGuideAction?.(act);
      }
    });
    on(this.el.btnPlayerStatus, 'click', () => this.openModal('leagues'));
    on(this.el.btnCollectAll, 'click', () => this.actions.onCollectAll());
    on(this.el.btnRecenter, 'click', () => this.actions.onRecenter());

    on(this.el.btnTutorialSkip, 'click', () => this.actions.onSkipTutorial());
    on(this.el.btnSplashEnter, 'click', () => this.actions.onSplashEnter?.());
    on(this.el.btnSplashReplayIntro, 'click', () => this.actions.onStartIntroDemo?.());
    on(this.el.btnExitDemoSandbox, 'click', () => this.actions.onExitIntroDemo?.());
    on(this.el.tutorialCtaRow, 'click', (e) => {
      if (e.target.closest('[data-tut-claim]')) {
        this.actions.onClaimTutorialReward?.();
      } else if (e.target.closest('[data-tut-next-intro]')) {
        this.actions.onIntroAdvanceCta?.();
      } else if (e.target.closest('[data-tut-open-naming]')) {
        this.actions.onOpenNamingCeremony?.();
      }
    });
    on(this.el.btnCloseRotateHint, 'click', () => {
      this._rotateHintDismissed = true;
      this.el.rotateHintBar?.classList.add('hidden');
    });
    on(this.el.btnTryLandscape, 'click', async () => {
      try {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
        if (screen.orientation && screen.orientation.lock) {
          await screen.orientation.lock('landscape');
        }
        this.showToast('已切换横屏全屏模式！', 'success');
      } catch {
        this.showToast('请旋转手机至横屏以获得最佳宽屏体验', 'info');
      }
    });
    on(this.el.btnBcardClose, 'click', () => this.actions.onClearSelection());

    on(this.el.btnPlaceCancel, 'click', () => this.actions.onCancelPlacement());
    on(this.el.btnPlaceConfirm, 'click', () => this.actions.onConfirmPlacement());

    on(this.el.btnAttack, 'click', () => {
      const st = this.actions.getState?.();
      if (st?.tutorialStep === 2) {
        this.actions.onStartIntroRevenge?.();
        return;
      }
      this.openModal('attack', 'campaign');
    });
    on(this.el.btnTavern, 'click', () => {
      const st = this.actions.getState?.();
      if (st && !hasBuiltBuilding(st, 'tavern') && (st.heroBench || []).length === 0) {
        this.showToast('请先在「建造 → 军事」修建英雄酒馆，再招募英雄！', 'info');
        this.openModal('shop', 'army');
        return;
      }
      this.openModal('tavern');
    });
    on(this.el.btnShop, 'click', () => {
      const st = this.actions.getState();
      const step = st?.tutorialStep;
      let targetTab = 'resource';
      if (step === 1) {
        targetTab = 'defense';
      } else if (step === 3) {
        const hasMine = getBuildingCount(st, 'goldmine') >= 1;
        const hasCol = getBuildingCount(st, 'collector') >= 1;
        targetTab = hasMine && hasCol ? 'army' : 'resource';
      } else if (step === 4 && !hasBuiltBuilding(st, 'tavern')) {
        targetTab = 'army';
      }
      this.openModal('shop', targetTab);
    });
    on(this.el.btnArmy, 'click', () => {
      const st = this.actions.getState?.();
      if (st && !hasBuiltBuilding(st, 'barracks') && getArmyUsed(st) === 0) {
        this.showToast('请先在「建造 → 军事」修建赛博兵营，再训练小兵！', 'info');
        this.openModal('shop', 'army');
        return;
      }
      this.openModal('army', 'train');
    });
    on(this.el.btnQuests, 'click', () => this.openModal('quests'));

    on(this.el.btnRaidNext, 'click', () => this.actions.onRerollRaidInBattle?.());
    on(this.el.btnBattleSpeed, 'click', () => this.actions.onToggleBattleSpeed());
    on(this.el.btnSurrender, 'click', () => this.actions.onRequestSurrender());

    on(this.el.btnModalClose, 'click', () => this.closeModal());
    on(this.el.modalBackdrop, 'click', (e) => {
      if (e.target === this.el.modalBackdrop) this.closeModal();
    });

    on(this.el.modalBody, 'click', (e) => this._handleModalClick(e));
    on(this.el.modalFooter, 'click', (e) => this._handleModalClick(e));
    on(this.el.modalTabs, 'click', (e) => {
      const tabBtn = e.target.closest('[data-tab]');
      if (!tabBtn || !this.activeModal) return;
      this.activeModal.tab = tabBtn.getAttribute('data-tab');
      this.actions.onUiTap();
      this.renderActiveModal();
    });

    on(this.el.bcardActions, 'click', (e) => {
      const btn = e.target.closest('[data-baction]');
      if (!btn || btn.disabled) return;
      const act = btn.getAttribute('data-baction');
      const bid = btn.getAttribute('data-bid');
      if (act === 'upgrade') this.actions.onUpgradeBuilding(bid);
      else if (act === 'move') this.actions.onStartMoveBuilding(bid);
      else if (act === 'finish') this.actions.onInstantFinish(bid);
      else if (act === 'collect') this.actions.onCollectOne(bid);
      else if (act === 'removeWall') this.actions.onRemoveWall(bid);
      else if (act === 'quickWallRow') this.actions.onQuickWallRow?.(bid);
      else if (act === 'clearObstacle') this.actions.onClearObstacle?.(bid);
      else if (act === 'openArmy') this.openModal('army', 'train');
      else if (act === 'openLab') this.openModal('army', 'research');
      else if (act === 'openTavern') this.openModal('tavern');
    });

    on(this.el.battleDeployCards, 'click', (e) => {
      const card = e.target.closest('[data-card-kind]');
      if (!card) return;
      const kind = card.getAttribute('data-card-kind');
      const id = card.getAttribute('data-card-id');
      const uid = card.getAttribute('data-card-uid') || '';
      this.actions.onSelectBattleCard({ kind, id, uid });
    });

    on(this.el.battleDeployCards, 'scroll', () => this._syncDeployScrollHints());

    // v17 守城驻守英雄点击放大招 + 3 主动城防应急技能 + 自动大招切换 + 升星仪式点击秒跳
    on(this.el.defenseHeroesRow, 'click', (e) => {
      const btn = e.target.closest('[data-def-hero-uid]');
      if (!btn) return;
      this.actions.onTriggerDefenseHeroUlt?.(btn.getAttribute('data-def-hero-uid'));
    });
    on(this.el.btnDefSkillOverclock, 'click', () => this.actions.onCastDefenseSkill?.('overclock'));
    on(this.el.btnDefSkillEmp, 'click', () => this.actions.onCastDefenseSkill?.('emp'));
    on(this.el.btnDefSkillRepair, 'click', () => this.actions.onCastDefenseSkill?.('repair'));
    on(this.el.btnDefAutoUlt, 'click', () => this.actions.onToggleDefenseAutoUlt?.());
    on(this.el.starupCeremony, 'click', () => {
      if (this._starupTimer) { clearTimeout(this._starupTimer); this._starupTimer = null; }
      this.el.starupCeremony?.classList.add('hidden');
      if (this.el.starupCeremony) this.el.starupCeremony.innerHTML = '';
    });
    on(this.el.btnDeployScrollL, 'click', () => {
      this.el.battleDeployCards?.scrollBy({ left: -170, behavior: 'smooth' });
    });
    on(this.el.btnDeployScrollR, 'click', () => {
      this.el.battleDeployCards?.scrollBy({ left: 170, behavior: 'smooth' });
    });
  }

  // ==================== 场景切换、提示与特效横幅 ====================

  setSceneMode(mode) {
    const isVillage = mode === 'village';
    document.body.classList.toggle('scene-battle', !isVillage);
    this.el.villageHud.classList.toggle('hidden', !isVillage);
    this.el.battleHud.classList.toggle('hidden', isVillage);
    if (!isVillage) {
      this.el.placementBar.classList.add('hidden');
      this.el.buildingCard.classList.add('hidden');
      this.el.btnRaidNext?.classList.add('hidden');
      this.closeModal(true);
      this.lastBattleCardSig = '';
      this.lastBattleStars = -1;
      this.lastBattleTraitSig = '';
      this.seenSkillBannerIds.clear();
      this.el.skillBannerStack.innerHTML = '';
      this.el.battleStars?.querySelectorAll('.bstar').forEach((el) => el.classList.remove('lit'));
      this.el.battleTraitsBar.classList.add('hidden');
      this.el.battleTraitsBar.innerHTML = '';
    }
    this.syncRotateHint();
  }

  updateAudioButton(enabled) {
    const svg = getIconSvg(enabled ? 'audioOn' : 'audioOff', 19);
    if (this.el.btnAudio) {
      this.el.btnAudio.innerHTML = svg;
      this.el.btnAudio.classList.toggle('is-muted', !enabled);
    }
    if (this.el.btnSplashAudio) {
      this.el.btnSplashAudio.innerHTML = svg;
      this.el.btnSplashAudio.classList.toggle('is-muted', !enabled);
    }
  }

  showToast(message, type = 'info') {
    if (!this.el.overlayBackdrop.classList.contains('hidden')) return;
    if (this._bannerShowing) return;
    this._syncToastPosition();
    // 同一时刻仅保留最新 1 条轻盈横幅，杜绝多层叠字
    this.el.toastContainer.innerHTML = '';
    const item = document.createElement('div');
    item.className = `toast-item ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;
    item.textContent = message;
    this.el.toastContainer.appendChild(item);

    setTimeout(() => {
      item.classList.add('toast-leave');
      setTimeout(() => item.remove(), 220);
    }, 1850);
  }

  _enqueueBanner(html, durationMs = 2800) {
    this._bannerQueue.push({ html, durationMs });
    if (!this._bannerShowing) {
      this._flushNextBanner();
    }
  }

  _flushNextBanner() {
    if (this._bannerQueue.length === 0) {
      this._bannerShowing = false;
      this.el.starupBanner.classList.add('hidden');
      return;
    }
    this._bannerShowing = true;
    this.clearToasts();
    const next = this._bannerQueue.shift();
    this.el.starupBanner.innerHTML = next.html;
    this.el.starupBanner.classList.remove('hidden');
    if (this.starupTimer) clearTimeout(this.starupTimer);
    this.starupTimer = setTimeout(() => {
      this.el.starupBanner.classList.add('hidden');
      this.starupTimer = setTimeout(() => this._flushNextBanner(), 140);
    }, next.durationMs);
  }

  _syncToastPosition() {
    if (!this.el.toastContainer) return;
    const isModal = Boolean(this.activeModal);
    const isPlacement = !this.el.placementBar.classList.contains('hidden');
    const isTopTut = document.body.classList.contains('has-tutorial-top-bar');
    this.el.toastContainer.classList.toggle('is-modal-open', isModal);
    this.el.toastContainer.classList.toggle('is-below-placement', !isModal && isPlacement);
    this.el.toastContainer.classList.toggle('is-below-tutorial', !isModal && !isPlacement && isTopTut);
    if (!isModal && isTopTut && this.el.tutorialBanner && !this.el.tutorialBanner.classList.contains('hidden')) {
      const stageEl = getStageElement();
      const stage = getStageSize();
      const rawRect = this.el.tutorialBanner.getBoundingClientRect();
      const bRect = stageEl ? mapViewportRectToStage(rawRect, stageEl.getBoundingClientRect()) : rawRect;
      if (bRect && bRect.height > 0 && bRect.bottom > 0 && bRect.bottom < stage.height * 0.5) {
        document.documentElement.style.setProperty('--tut-toast-top', `${Math.max(96, Math.round(bRect.bottom + 8))}px`);
      }
    }
  }

  clearToasts() {
    if (this.el.toastContainer) this.el.toastContainer.innerHTML = '';
  }

  showStarUpBanner(heroId, newStar) {
    const h = HEROES[heroId];
    if (!h) return;
    const oldStar = Math.max(1, (Number(newStar) || 2) - 1);
    const oldSt = h.stars?.[oldStar - 1] || h.stars?.[0] || { hp: 500, dps: 45 };
    const newSt = h.stars?.[Math.min(2, (Number(newStar) || 2) - 1)] || oldSt;
    const hpPct = oldSt.hp > 0 ? Math.round(((newSt.hp - oldSt.hp) / oldSt.hp) * 100) : 80;
    const dpsPct = oldSt.dps > 0 ? Math.round(((newSt.dps - oldSt.dps) / oldSt.dps) * 100) : 80;
    const isMax = Number(newStar) >= 3;

    // v17 1.1s 全屏高多巴胺升星高光仪式（点任意处秒跳）
    if (this.el.starupCeremony) {
      if (this._starupTimer) clearTimeout(this._starupTimer);
      this.el.starupCeremony.innerHTML = `
        <div class="suc-rays" aria-hidden="true"></div>
        <div class="suc-sparkles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <div class="suc-burst ${isMax ? 'is-tier3' : ''}">
          <div class="suc-shockwave"></div>
          <div class="suc-badge">${isMax ? '👑 终极三星觉醒！' : '⚡ 三合一升星突破！'}</div>
          <div class="suc-portrait-wrap cost-${h.cost || 1} ${isMax ? 'is-crown' : ''}">
            ${getHeroPortraitSvg(heroId, 132)}
          </div>
          <div class="suc-stars">${'★'.repeat(Math.min(3, Math.max(1, Number(newStar) || 2)))}</div>
          <div class="suc-name">${escapeHtml(h.name)}</div>
          <div class="suc-stats">
            <div class="suc-stat-row"><span>生命</span><b>${oldSt.hp}</b><span class="suc-arrow">→</span><strong class="suc-new">${newSt.hp}</strong><em class="suc-gain">+${hpPct}%</em></div>
            <div class="suc-stat-row"><span>攻击</span><b>${oldSt.dps}</b><span class="suc-arrow">→</span><strong class="suc-new">${newSt.dps}</strong><em class="suc-gain">+${dpsPct}%</em></div>
          </div>
          <div class="suc-skip-hint">点击任意处继续</div>
        </div>
      `;
      this.el.starupCeremony.classList.remove('hidden');
      this._starupTimer = setTimeout(() => {
        this.el.starupCeremony?.classList.add('hidden');
        if (this.el.starupCeremony) this.el.starupCeremony.innerHTML = '';
        this._starupTimer = null;
      }, 1650);
    } else {
      this._enqueueBanner(
        `<div style="width:48px;height:48px;border-radius:7px;overflow:hidden;border:2px solid #f59e0b;flex-shrink:0;">${getHeroPortraitSvg(heroId, 48)}</div>
         <div><div class="starup-title">三合一升星突破 · ${starString(newStar)}！</div>
         <div class="starup-sub">${escapeHtml(h.name)} 生命 ${oldSt.hp}→${newSt.hp} (+${hpPct}%)</div></div>`,
        2600
      );
    }
  }

  showLevelUpBanner(newLevel, reward = null) {
    const lv = Math.max(2, Math.floor(Number(newLevel) || 2));
    const aura = Number(reward?.progress?.auraPct ?? lv * 3);
    const rewardParts = [];
    const rGold = reward?.rewardGold ?? reward?.gold ?? 0;
    const rElixir = reward?.rewardElixir ?? reward?.elixir ?? 0;
    const rGems = reward?.rewardGems ?? reward?.gems ?? 0;
    if (rGold > 0) rewardParts.push(`金币+${formatCompact(rGold)}`);
    if (rElixir > 0) rewardParts.push(`圣水+${formatCompact(rElixir)}`);
    if (rGems > 0) rewardParts.push(`宝石+${rGems}`);
    const rewardText = rewardParts.length ? ` · 赏金 ${rewardParts.join(' ')}` : '';
    this._enqueueBanner(
      `
      <div style="width:44px;height:44px;border-radius:10px;background:linear-gradient(135deg,#d97706,#92400e);border:2px solid #fde047;display:flex;align-items:center;justify-content:center;color:#fffbeb;font-weight:900;font-size:14px;flex-shrink:0;">
        Lv.${lv}
      </div>
      <div>
        <div class="starup-title">首领晋升 Lv.${lv}！统帅光环增强</div>
        <div class="starup-sub">全军血量与攻击永久 +${aura}%${rewardText}</div>
      </div>
    `,
      3100
    );
  }

  showTownhallEvoBanner(newLevel) {
    const lv = Math.max(2, Math.min(5, Math.floor(Number(newLevel) || 2)));
    const tier = getTownhallTierInfo(lv);
    const unlockStr = Array.isArray(tier.unlocks) && tier.unlocks.length ? tier.unlocks.slice(0, 3).join(' · ') : tier.tagline;
    this._enqueueBanner(
      `
      <div style="width:48px;height:48px;border-radius:10px;background:#fef3c7;border:2px solid #d97706;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">
        ${getBuildingIconSvg('townhall', 42, lv)}
      </div>
      <div>
        <div class="starup-title">大本营进化 · ${lv}级【${escapeHtml(tier.name)}】！</div>
        <div class="starup-sub">全新立体建筑建模解锁：${escapeHtml(unlockStr)}</div>
      </div>
    `,
      3300
    );
  }

  hideBattleTip() {
    if (this.battleTipTimer) {
      clearTimeout(this.battleTipTimer);
      this.battleTipTimer = null;
    }
    if (this.el.battleTip) {
      this.el.battleTip.classList.add('hidden');
      this.el.battleTip.classList.remove('fade-out');
    }
  }

  showBattleTip(text, durationMs = 3500) {
    this.el.battleTip.textContent = text;
    this.el.battleTip.classList.remove('hidden', 'fade-out');
    if (this.battleTipTimer) clearTimeout(this.battleTipTimer);
    this.battleTipTimer = setTimeout(() => {
      this.el.battleTip.classList.add('fade-out');
      setTimeout(() => this.el.battleTip.classList.add('hidden'), 360);
    }, durationMs);
  }

  // ==================== 主城 HUD 更新 ====================

  updateVillageHud(state, viewCtx) {
    const nowMs = viewCtx.nowMs || Date.now();
    const thLevel = getTHLevel(state);
    const caps = getStorageCaps(state);
    const armyCap = getArmyCapacity(state);
    const armyUsed = getArmyUsed(state);
    const busyBuilders = getBusyBuilders(state);
    const totalBuilders = state.builders || 1;
    const freeBuilders = Math.max(0, totalBuilders - busyBuilders);
    const league = getLeague(state.trophies || 0);
    const squadCount = getSquadHeroes(state).length;
    const squadLimit = getHeroSquadLimit(state);

    const xpInfo = readCommanderXp(state);
    const thTier = getTownhallTierInfo(thLevel);

    if (this.el.hudVillageName) {
      this.el.hudVillageName.textContent = state.villageName || '烽火部落';
    }
    if (this.el.demoSandboxBar) {
      const isDemo = Boolean(state.__isDemoSandbox);
      const splashVisible = Boolean(this.el.splashCover && !this.el.splashCover.classList.contains('hidden'));
      const showDemoBar = isDemo && !splashVisible;
      this.el.demoSandboxBar.classList.toggle('hidden', !showDemoBar);
      document.body.classList.toggle('has-demo-sandbox', showDemoBar);
    }
    if (this.el.hudCommanderLv) this.el.hudCommanderLv.textContent = `Lv.${xpInfo.level}`;
    if (this.el.hudXpFill) this.el.hudXpFill.style.width = `${xpInfo.pct}%`;
    if (this.el.hudXpWrap) {
      this.el.hudXpWrap.title = `首领 Lv.${xpInfo.level} · 经验 ${xpInfo.current}/${xpInfo.required}（全军血攻 +${xpInfo.auraPct}%）`;
    }
    this.el.hudTrophies.textContent = String(state.trophies || 0);
    this.el.hudLeagueName.textContent = league.name.replace('联赛', '');
    this.el.hudThBadge.textContent = `${thLevel}级·${thTier.name}`;
    const shieldKey = `${league.name}_${league.badgeColor}`;
    if (this._lastShieldKey !== shieldKey) {
      this._lastShieldKey = shieldKey;
      this.el.leagueShield.innerHTML = getLeagueBadgeSvg(league);
    }

    const goldCap = Math.max(1, caps.gold || 1000);
    const elixirCap = Math.max(1, caps.elixir || 1000);
    const goldVal = Math.floor(state.gold || 0);
    const elixirVal = Math.floor(state.elixir || 0);
    this.el.barGoldFill.style.width = `${Math.min(100, Math.round((goldVal / goldCap) * 100))}%`;
    this.el.barElixirFill.style.width = `${Math.min(100, Math.round((elixirVal / elixirCap) * 100))}%`;
    this.el.hudGoldText.textContent = `${formatCompact(goldVal)}/${formatCompact(goldCap)}`;
    this.el.hudElixirText.textContent = `${formatCompact(elixirVal)}/${formatCompact(elixirCap)}`;

    this.el.hudChips.textContent = formatCompact(state.chips || 0);
    this.el.hudGems.textContent = formatCompact(state.gems || 0);
    this.el.hudBuilders.textContent = `${freeBuilders}/${totalBuilders}`;

    this.el.badgeSquad.textContent = `${squadCount}/${squadLimit}`;
    this.el.badgeArmy.textContent = armyCap > 0 ? `${armyUsed}/${armyCap}` : (armyUsed > 0 ? `${armyUsed}兵` : '未建');

    // 酒馆红点：仅在已建英雄酒馆，且可三合一升星或出战未满且有可用英雄/免费刷新时提示
    const tavernBuilt = hasBuiltBuilding(state, 'tavern') || (state.heroBench || []).length > 0;
    const shopInfo = getShopRollCost(state);
    const hasTavernDot =
      tavernBuilt &&
      (canAnyShopOfferMerge(state) ||
        (squadCount < squadLimit && ((state.heroBench || []).length > squadCount || shopInfo.freeRerolls > 0)));
    this.el.dotTavern.classList.toggle('hidden', !hasTavernDot);

    // 一键收菜
    let totalCollectable = 0;
    for (const b of state.buildings || []) {
      if (b.type === 'goldmine' || b.type === 'collector') {
        totalCollectable += getBuildingStored(b);
      }
    }
    const showCollect = totalCollectable >= 10 && !viewCtx.isPlacing && !viewCtx.isMoving;
    this.el.btnCollectAll.classList.toggle('hidden', !showCollect);
    if (showCollect) {
      this.el.collectFabAmount.textContent = `+${formatCompact(totalCollectable)}`;
    }

    // 任务红点
    this.el.dotQuests.classList.toggle('hidden', getClaimableQuestCount(state) <= 0);

    // 建造红点
    const hasAffordableNew = Object.values(BUILDINGS).some((cfg) => {
      if (cfg.id === 'townhall' || cfg.id === 'wall') return false;
      const maxCount = cfg.maxCountByTH?.[thLevel - 1] ?? 0;
      const curCount = getBuildingCount(state, cfg.id);
      if (curCount >= maxCount) return false;
      const cost = getNextBuildCost(cfg.id, state);
      return goldVal >= (cost.costGold || 0) && elixirVal >= (cost.costElixir || 0) && freeBuilders > 0;
    });
    this.el.dotShop.classList.toggle('hidden', !hasAffordableNew);

    this.updatePlacementBar(viewCtx, state);

    const selectedB =
      !viewCtx.isPlacing && !viewCtx.isMoving && !viewCtx.dragMove && viewCtx.selectedId
        ? (state.buildings || []).find((b) => b.id === viewCtx.selectedId) || null
        : null;
    const selectedObs =
      !selectedB && !viewCtx.isPlacing && !viewCtx.isMoving && !viewCtx.dragMove && viewCtx.selectedObstacleId
        ? (state.obstacles || []).find((o) => o.id === viewCtx.selectedObstacleId) || null
        : null;
    if (selectedObs) {
      this.updateObstacleCard(state, selectedObs);
    } else {
      this.updateBuildingCard(state, selectedB, nowMs);
    }
    this.updatePoppyNextStep(state);
    this.updateTutorial(
      state,
      Boolean(selectedB || selectedObs),
      Boolean(viewCtx.isPlacing || viewCtx.isMoving),
      null,
      viewCtx.introMeta || null
    );
  }

  updatePoppyNextStep(state) {
    const wrap = this.el.poppyNextWrap;
    if (!wrap || !state) return;
    const splashVisible = Boolean(this.el.splashCover && !this.el.splashCover.classList.contains('hidden'));
    const inTutorial = typeof state.tutorialStep === 'number' && state.tutorialStep >= 0 && state.tutorialStep < TUTORIAL_STEPS.length;
    const scene = this.actions.getCurrentScene ? this.actions.getCurrentScene() : 'village';
    if (splashVisible || inTutorial || scene !== 'village') {
      wrap.classList.add('hidden');
      return;
    }
    const next = getPoppyNextStep(state, Date.now());
    if (!next) {
      wrap.classList.add('hidden');
      return;
    }
    wrap.classList.remove('hidden');
    const collapsed = Boolean(state.guidesSeen?._nextCollapsed);
    wrap.classList.toggle('is-collapsed', collapsed);
    this._nextStepAction = next.action;
    if (this.el.poppyNextTag) this.el.poppyNextTag.textContent = next.tag || '下一步';
    if (this.el.poppyNextText) this.el.poppyNextText.textContent = next.text || '';
    if (this.el.btnPoppyNextToggle) {
      this.el.btnPoppyNextToggle.textContent = collapsed ? '▾' : '▴';
      this.el.btnPoppyNextToggle.title = collapsed ? '展开波比下一步建议' : '收起波比下一步建议';
    }
  }

  showMilestoneCard(cfg) {
    const card = this.el.milestoneGuideCard;
    if (!card || !cfg) return;
    const pts = (cfg.points || [])
      .map((p) => `<li>${escapeHtml(p)}</li>`)
      .join('');
    const pAct = cfg.primaryAction
      ? `<button type="button" class="game-btn btn-amber btn-xs" data-mguide-action="${escapeHtml(cfg.primaryAction.action)}">${escapeHtml(cfg.primaryAction.label)}</button>`
      : '';
    const sAct = cfg.secondaryAction
      ? `<button type="button" class="game-btn btn-blue btn-xs" data-mguide-action="${escapeHtml(cfg.secondaryAction.action)}">${escapeHtml(cfg.secondaryAction.label)}</button>`
      : '';
    card.innerHTML = `
      <div class="mguide-head">
        <div class="mguide-avatar">${getGuidePortraitSvg(36)}</div>
        <div class="mguide-titles">
          <span class="mguide-badge">${escapeHtml(cfg.badge || '波比战术提示')}</span>
          <div class="mguide-title">${escapeHtml(cfg.title || '')}</div>
        </div>
        <button type="button" class="mguide-close" data-mguide-action="close" aria-label="关闭提示">✕</button>
      </div>
      <ul class="mguide-points">${pts}</ul>
      <div class="mguide-actions">
        ${pAct}${sAct}
        <button type="button" class="game-btn btn-slate btn-xs" data-mguide-action="close">我知道了</button>
      </div>
    `;
    card.classList.remove('hidden');
  }

  hideMilestoneCard() {
    this.el.milestoneGuideCard?.classList.add('hidden');
  }

  updateObstacleCard(state, obs) {
    if (!obs) {
      this.el.buildingCard.classList.add('hidden');
      this._lastCardSig = '';
      return;
    }
    const cfg = OBSTACLES[obs.kind];
    if (!cfg) return;
    this.el.buildingCard.classList.remove('hidden');
    this.el.bcardProgressWrap.classList.add('hidden');
    if (this.el.bcardThEvo) {
      this.el.bcardThEvo.classList.add('hidden');
      this.el.bcardThEvo.innerHTML = '';
    }
    const canAfford = (state.gold || 0) >= cfg.costGold;
    const sig = `obs|${obs.id}|${obs.kind}|${canAfford ? 1 : 0}`;
    this.el.bcardName.textContent = cfg.name;
    this.el.bcardLevel.textContent = `${cfg.size}×${cfg.size} 障碍物`;
    this.el.bcardLevel.classList.add('is-obs-badge');
    this.el.bcardStatus.classList.add('hidden');
    this.el.bcardStats.textContent = `清理腾出草坪并随机掉落 ${cfg.minGems}~${cfg.maxGems} 颗宝石 · 经验 +${cfg.xpReward || 10}`;
    if (this._lastCardSig === sig) return;
    this._lastCardSig = sig;
    const obsImgSrc = `./assets/obstacles/${obs.kind}.webp`;
    this.el.bcardIcon.innerHTML = `<div class="hd-art-thumb bld-art-thumb" style="width:40px;height:40px"><img src="${obsImgSrc}" alt="${escapeHtml(cfg.name)}" decoding="async"/></div>`;
    this.el.bcardActions.innerHTML = `
      <button class="game-btn btn-green ${canAfford ? '' : 'is-disabled'}" data-baction="clearObstacle" data-bid="${obs.id}" type="button">
        清理 ${getIconSvg('gold', 13)} ${formatNum(cfg.costGold)}
      </button>
    `;
  }

  updatePlacementBar(viewCtx, state) {
    const active = Boolean(viewCtx.isPlacing || viewCtx.isMoving);
    this.el.placementBar.classList.toggle('hidden', !active);
    this._syncToastPosition();
    if (!active) return;

    const valid = Boolean(viewCtx.ghostPos && viewCtx.ghostPos.valid);
    this.el.btnPlaceConfirm.disabled = !valid;

    if (viewCtx.isMoving) {
      const b = (state.buildings || []).find((x) => x.id === viewCtx.movingBuildingId);
      const cfg = b ? BUILDINGS[b.type] : null;
      this.el.placementTitle.textContent = `移动：${cfg ? cfg.name : '设施'}`;
      this.el.placementSub.textContent = valid ? '位置可用，点确认完成迁移' : '当前位置冲突，请点选空闲甲板';
      this.el.btnPlaceCancel.textContent = '✕ 取消';
      this.el.btnPlaceConfirm.textContent = '✓ 确认';
    } else if (viewCtx.placingType === 'wall') {
      const th = getTHLevel(state);
      const cur = getBuildingCount(state, 'wall');
      const max = BUILDINGS.wall?.maxCountByTH?.[th - 1] ?? 16;
      const cost = getNextBuildCost('wall', state);
      this.el.placementTitle.textContent = `连续铺设赛博城墙 (${cur}/${max})`;
      this.el.placementSub.textContent = `每段 ${cost.costGold || 0} 金币 · 秒建！点草坪连续铺设`;
      this.el.btnPlaceCancel.textContent = '完成铺设';
      this.el.btnPlaceConfirm.textContent = '✓ 放此处';
    } else {
      const cfg = BUILDINGS[viewCtx.placingType];
      this.el.placementTitle.textContent = `建造：${cfg ? cfg.name : '建筑'} (${cfg?.size || 2}×${cfg?.size || 2})`;
      this.el.placementSub.textContent = valid ? '点草坪调整位置，确认后工人立即动工' : '当前位置被占用，请点选空闲草坪';
      this.el.btnPlaceCancel.textContent = '✕ 取消';
      this.el.btnPlaceConfirm.textContent = '✓ 确认建造';
    }
  }

  updateBuildingCard(state, b, nowMs) {
    if (!b) {
      this.el.buildingCard.classList.add('hidden');
      this._lastCardSig = '';
      return;
    }

    this.el.buildingCard.classList.remove('hidden');
    const cfg = BUILDINGS[b.type];
    if (!cfg) return;

    const lv = b.level || 1;
    const lvCfg = getBuildingLevelConfig(b.type, lv);
    const nextCfg = cfg.levels.find((l) => l.level === lv + 1) || null;
    const busy = isBuildingBusy(b, nowMs);
    const finishMs = b.finishAt || 0;
    const remSec = busy ? Math.max(1, Math.ceil((finishMs - nowMs) / 1000)) : 0;
    const stored = getBuildingStored(b);
    const thLevel = getTHLevel(state);
    const maxAllowedLv = getMaxBuildingLevelForTH(b.type, thLevel);
    const freeBuilders = Math.max(0, (state.builders || 1) - getBusyBuilders(state));

    this.el.bcardProgressWrap.classList.toggle('hidden', !busy);
    if (busy) {
      const totalMs = Math.max(1000, (b.buildDurationSec || 1) * 1000);
      const remMs = Math.max(0, finishMs - nowMs);
      const pct = Math.max(4, Math.min(100, Math.round(((totalMs - remMs) / totalMs) * 100)));
      this.el.bcardProgressFill.style.width = `${pct}%`;
      this.el.bcardProgressText.textContent = `剩余 ${formatDuration(remSec)}`;
    }

    const gemFinishCost = busy ? getGemCostForSeconds(remSec) : 0;
    const sig = [
      b.id,
      lv,
      b.status || 'idle',
      gemFinishCost,
      Math.floor(stored),
      Math.floor((state.gold || 0) / 10),
      Math.floor((state.elixir || 0) / 10),
      state.gems || 0,
      freeBuilders,
      thLevel,
    ].join('|');

    this.el.bcardName.textContent = b.type === 'townhall' ? `${cfg.name} · ${getTownhallTierInfo(lv).name}` : cfg.name;
    this.el.bcardLevel.textContent = `${lv}级`;
    this.el.bcardLevel.classList.remove('is-obs-badge');
    this.el.bcardStatus.classList.toggle('hidden', !busy);
    this.el.bcardStatus.textContent = b.status === 'building' ? '建造中' : '升级中';
    this.el.bcardStats.textContent = this._formatBuildingStats(b, cfg, lvCfg, stored);

    if (this._lastCardSig === sig) return;
    this._lastCardSig = sig;
    this.el.bcardIcon.innerHTML = getBuildingIconSvg(b.type, 36, lv);

    if (this.el.bcardThEvo) {
      if (b.type === 'townhall') {
        const curTier = getTownhallTierInfo(lv);
        const nextTier = lv < 5 ? getTownhallTierInfo(lv + 1) : null;
        const stepsHtml = [1, 2, 3, 4, 5]
          .map((tLv) => {
            const tInfo = getTownhallTierInfo(tLv);
            const cls = tLv < lv ? 'is-done' : tLv === lv ? 'is-current' : tLv === lv + 1 ? 'is-next' : '';
            return `<span class="th-evo-node ${cls}">${tLv}·${escapeHtml(tInfo.name.slice(0, 2))}</span>`;
          })
          .join('<span class="th-evo-arrow">→</span>');
        const headlineHtml = nextTier
          ? `<span class="evo-cur">当前 ${lv}级·${escapeHtml(curTier.name)}</span><span>→</span><span class="evo-next">下一级 ${lv + 1}级·${escapeHtml(nextTier.name)}</span>`
          : `<span class="evo-next">巅峰终阶 5级·${escapeHtml(curTier.name)} · 已解锁全部赛博建筑与 5 人编队！</span>`;
        const unlockList = nextTier && Array.isArray(nextTier.unlocks) && nextTier.unlocks.length
          ? `升级解锁：${nextTier.unlocks.join(' · ')}`
          : curTier.tagline || '赛博生态绿洲最高阶王者主城';
        this.el.bcardThEvo.innerHTML = `
          <div class="th-evo-steps">${stepsHtml}</div>
          <div class="th-evo-headline">${headlineHtml}</div>
          <div class="th-evo-unlocks">${escapeHtml(unlockList)}</div>
        `;
        this.el.bcardThEvo.classList.remove('hidden');
      } else {
        this.el.bcardThEvo.classList.add('hidden');
        this.el.bcardThEvo.innerHTML = '';
      }
    }

    const buttons = [];

    if ((b.type === 'goldmine' || b.type === 'collector') && stored >= 1) {
      const rIcon = b.type === 'goldmine' ? 'gold' : 'elixir';
      buttons.push(`
        <button class="game-btn btn-gold-outline" data-baction="collect" data-bid="${b.id}" type="button">
          ${getIconSvg(rIcon, 14)} 收取 ${formatCompact(stored)}
        </button>
      `);
    }

    if (b.type === 'tavern' && !busy) {
      buttons.push(`<button class="game-btn btn-amber" data-baction="openTavern" data-bid="${b.id}" type="button">招募英雄</button>`);
    } else if (b.type === 'townhall' && (hasBuiltBuilding(state, 'tavern') || (state.heroBench || []).length > 0)) {
      buttons.push(`<button class="game-btn btn-amber" data-baction="openTavern" data-bid="${b.id}" type="button">英雄酒馆</button>`);
    } else if (b.type === 'barracks' && !busy) {
      buttons.push(`<button class="game-btn btn-green" data-baction="openArmy" data-bid="${b.id}" type="button">训练士兵</button>`);
    } else if (b.type === 'lab' && !busy) {
      buttons.push(`<button class="game-btn btn-amber" data-baction="openLab" data-bid="${b.id}" type="button">科技升级</button>`);
    }

    if (busy) {
      const canAffordGems = (state.gems || 0) >= gemFinishCost;
      buttons.push(`
        <button class="game-btn btn-green ${canAffordGems ? '' : 'is-disabled'}" data-baction="finish" data-bid="${b.id}" type="button">
          立即完工 ${getIconSvg('gem', 13)}${gemFinishCost}
        </button>
      `);
    } else if (nextCfg) {
      const needGold = nextCfg.costGold || 0;
      const needElixir = nextCfg.costElixir || 0;
      const thLocked = lv + 1 > maxAllowedLv;
      const needBuilder = (nextCfg.buildTimeSec || 0) > 0;
      const afford = (state.gold || 0) >= needGold && (state.elixir || 0) >= needElixir;
      const needIcon = needElixir > 0 && needGold === 0 ? 'elixir' : 'gold';
      const needAmount = needElixir > 0 && needGold === 0 ? needElixir : needGold;
      const timeLabel = nextCfg.buildTimeSec > 0 ? `·${formatDuration(nextCfg.buildTimeSec)}` : '';

      if (thLocked) {
        buttons.push(`<button class="game-btn btn-blue is-disabled" data-baction="upgrade" data-bid="${b.id}" type="button">需${lv}级大本营</button>`);
      } else {
        const upLabel = b.type === 'townhall' ? `进化${lv + 1}级` : '升级设施';
        buttons.push(`
          <button class="game-btn btn-blue btn-upgrade-stack ${afford && (!needBuilder || freeBuilders > 0) ? '' : 'is-disabled'}" data-baction="upgrade" data-bid="${b.id}" type="button">
            <span class="up-title">${upLabel}</span>
            <span class="up-cost">${getIconSvg(needIcon, 12)}${formatCompact(needAmount)}${timeLabel}</span>
          </button>
        `);
      }
    } else if (b.type !== 'builderhut') {
      buttons.push(`<button class="game-btn btn-amber is-disabled" disabled type="button">已达满级</button>`);
    }

    buttons.push(`<button class="game-btn btn-slate" data-baction="move" data-bid="${b.id}" type="button">移动</button>`);

    if (b.type === 'wall' && !busy) {
      buttons.push(`<button class="game-btn btn-green" data-baction="quickWallRow" data-bid="${b.id}" type="button">连铺城墙</button>`);
      buttons.push(`<button class="game-btn btn-red" data-baction="removeWall" data-bid="${b.id}" type="button">拆除</button>`);
    }

    this.el.bcardActions.innerHTML = buttons.join('');
  }

  _formatBuildingStats(b, cfg, lvCfg, stored) {
    if (!lvCfg) return cfg.desc || '';
    if (b.type === 'builderhut') {
      return `耐久 ${lvCfg.hp} · 驻扎 1 名建筑小工人，施工时自动前往工地焊接建造`;
    }
    if (b.type === 'tavern') {
      return `耐久 ${lvCfg.hp} · 解锁赛博自走棋英雄招募，上阵英雄驻守周边巡逻`;
    }
    const parts = [`耐久 ${lvCfg.hp}`];
    if (lvCfg.prodPerHour) {
      parts.push(`产出 ${lvCfg.prodPerHour}/时`);
      parts.push(`待收 ${stored}/${lvCfg.capacity || 0}`);
    } else if (lvCfg.capacity) {
      parts.push(`容量 ${formatNum(lvCfg.capacity)}`);
    }
    if (lvCfg.campSpace) parts.push(`人口 +${lvCfg.campSpace}`);
    if (lvCfg.damage) {
      const dps = lvCfg.fireRate ? Math.round(lvCfg.damage * lvCfg.fireRate) : lvCfg.damage;
      parts.push(`秒伤 ${dps}`);
      if (lvCfg.range) parts.push(`射程 ${lvCfg.range}`);
    }
    // v17 真 3D 跨代外观解锁期待提示
    const lvNow = b.level || 1;
    if (['cannon', 'archertower', 'mortar', 'wizardtower', 'wall'].includes(b.type)) {
      if (lvNow < 3) parts.push('★3级解锁紫晶重装外观');
      else if (lvNow < 5) parts.push('★5级解锁鎏金满阶外观');
    } else if (['goldmine', 'collector'].includes(b.type) && lvNow < 4) {
      parts.push('★4级解锁满溢精炼外观');
    }
    return parts.join(' · ');
  }

  showSplashCover({ isDemo = false, showReplayBtn = false } = {}) {
    const el = this.el.splashCover;
    if (!el) return;
    el.classList.remove('hidden', 'is-leaving');
    if (this.el.splashDemoBadge) {
      this.el.splashDemoBadge.classList.toggle('hidden', !isDemo);
    }
    if (this.el.splashSaveBadge) {
      this.el.splashSaveBadge.classList.add('hidden');
      this.el.splashSaveBadge.textContent = '';
    }
    if (this.el.splashProgressWrap) {
      this.el.splashProgressWrap.classList.remove('hidden', 'is-done');
    }
    if (this.el.splashActions) this.el.splashActions.classList.add('hidden');
    if (this.el.btnSplashReplayIntro) {
      this.el.btnSplashReplayIntro.classList.toggle('hidden', !showReplayBtn || isDemo);
    }
    if (this.el.demoSandboxBar) this.el.demoSandboxBar.classList.add('hidden');
    document.body.classList.remove('has-demo-sandbox');
  }

  updateSplashProgress(pct, statusText) {
    if (this.el.splashProgressFill) {
      this.el.splashProgressFill.style.width = `${Math.max(8, Math.min(100, Math.round(pct)))}%`;
    }
    if (this.el.splashStatus && statusText) {
      this.el.splashStatus.textContent = statusText;
    }
  }

  showSplashReady({ buttonText = '开始游戏', saveBadgeText = '', showReplayBtn = false, isDemo = false } = {}) {
    if (this.el.splashProgressFill) {
      this.el.splashProgressFill.style.width = '100%';
    }
    if (this.el.splashProgressWrap) {
      this.el.splashProgressWrap.classList.add('is-done');
    }
    if (this.el.splashSaveBadge) {
      if (saveBadgeText && !isDemo) {
        this.el.splashSaveBadge.textContent = saveBadgeText;
        this.el.splashSaveBadge.classList.remove('hidden');
      } else {
        this.el.splashSaveBadge.classList.add('hidden');
      }
    }
    if (this.el.btnSplashEnter) {
      this.el.btnSplashEnter.textContent = buttonText;
    }
    if (this.el.btnSplashReplayIntro) {
      this.el.btnSplashReplayIntro.classList.toggle('hidden', !showReplayBtn || isDemo);
    }
    if (this.el.splashActions) {
      this.el.splashActions.classList.remove('hidden');
    }
  }

  setDemoSandboxBar(show) {
    if (!this.el.demoSandboxBar) return;
    this.el.demoSandboxBar.classList.toggle('hidden', !show);
    document.body.classList.toggle('has-demo-sandbox', Boolean(show));
  }

  hideSplashCover() {
    const el = this.el.splashCover;
    if (!el || el.classList.contains('hidden')) return;
    el.classList.add('is-leaving');
    setTimeout(() => {
      el.classList.add('hidden');
      el.classList.remove('is-leaving');
    }, 380);
  }

  playSceneTransition(onMidpoint, opts = {}) {
    const el = this.el.sceneTransition;
    if (!el) {
      if (onMidpoint) onMidpoint();
      if (opts?.onRevealed) opts.onRevealed();
      return;
    }
    if (this._sceneTransitionTimer) {
      clearTimeout(this._sceneTransitionTimer);
      this._sceneTransitionTimer = null;
    }
    if (this._sceneRevealTimer) {
      clearTimeout(this._sceneRevealTimer);
      this._sceneRevealTimer = null;
    }

    const label = opts?.label || '号角吹响 · 云雾散开';
    if (this.el.cloudTransitionLabel) {
      this.el.cloudTransitionLabel.textContent = label;
    }

    if (opts?.revealOnly) {
      el.classList.remove('is-opening');
      el.classList.add('is-active', 'is-closed');
      if (onMidpoint) onMidpoint();
      this._sceneTransitionTimer = setTimeout(() => {
        if (opts?.playHorn) this.actions.onPlayTransitionHorn?.();
        else this.actions.onPlayCloudWhoosh?.();
        el.classList.remove('is-closed');
        el.classList.add('is-opening');
        this._sceneRevealTimer = setTimeout(() => {
          el.classList.remove('is-active', 'is-opening');
          this._sceneRevealTimer = null;
          if (opts?.onRevealed) opts.onRevealed();
        }, 560);
        this._sceneTransitionTimer = null;
      }, 90);
      return;
    }

    this.actions.onPlayCloudWhoosh?.();
    el.classList.remove('is-opening');
    el.classList.add('is-active');
    requestAnimationFrame(() => {
      el.classList.add('is-closed');
    });

    this._sceneTransitionTimer = setTimeout(() => {
      if (onMidpoint) onMidpoint();
      if (opts?.playHorn) this.actions.onPlayTransitionHorn?.();
      this._sceneRevealTimer = setTimeout(() => {
        el.classList.remove('is-closed');
        el.classList.add('is-opening');
        this._sceneRevealTimer = setTimeout(() => {
          el.classList.remove('is-active', 'is-opening');
          this._sceneRevealTimer = null;
          if (opts?.onRevealed) opts.onRevealed();
        }, 560);
      }, 140);
      this._sceneTransitionTimer = null;
    }, 390);
  }

  syncRotateHint() {
    if (!this.el.rotateHintBar) return;
    const scene = this.actions.getCurrentScene ? this.actions.getCurrentScene() : 'village';
    // 手机竖握已直接强制横屏渲染，无需再弹“请横屏”遮挡提示
    if (isForceLandscape()) {
      this.el.rotateHintBar.classList.add('hidden');
      return;
    }
    const isNarrowPhonePortrait = window.innerWidth <= 560 && window.innerHeight > window.innerWidth * 1.15;
    const blocked = scene !== 'village' || this.isModalOpen();
    this.el.rotateHintBar.classList.toggle('hidden', this._rotateHintDismissed || blocked || !isNarrowPhonePortrait);
  }

  _positionSpotlightRect(rect, preferAbove = false, preferLeft = false, preferRight = false) {
    const hole = this.el.tutorialHole;
    const ptr = this.el.tutorialPointer;
    if (!hole || !ptr) return;
    const stageEl = getStageElement();
    const mappedRect = rect && stageEl ? mapViewportRectToStage(rect, stageEl.getBoundingClientRect()) : rect;
    if (!mappedRect || mappedRect.width <= 0 || mappedRect.height <= 0) {
      hole.classList.add('hidden');
      ptr.classList.add('hidden');
      return;
    }
    const stage = getStageSize();
    const pad = 6;
    const left = Math.max(4, mappedRect.left - pad);
    const top = Math.max(4, mappedRect.top - pad);
    const w = Math.min(stage.width - 8, mappedRect.width + pad * 2);
    const h = Math.min(stage.height - 8, mappedRect.height + pad * 2);
    hole.classList.remove('hidden');
    hole.style.left = `${Math.round(left)}px`;
    hole.style.top = `${Math.round(top)}px`;
    hole.style.width = `${Math.round(w)}px`;
    hole.style.height = `${Math.round(h)}px`;

    ptr.classList.remove('hidden', 'is-pointing-down', 'is-pointing-right', 'is-pointing-left');
    if (preferLeft && left > 48) {
      ptr.classList.add('is-pointing-right');
      ptr.style.left = `${Math.round(left - 38)}px`;
      ptr.style.top = `${Math.round(top + h * 0.5 - 17)}px`;
      return;
    }
    if (preferRight && left + w + 44 < stage.width) {
      ptr.classList.add('is-pointing-left');
      ptr.style.left = `${Math.round(left + w + 6)}px`;
      ptr.style.top = `${Math.round(top + h * 0.5 - 17)}px`;
      return;
    }
    const pointUp = !preferAbove && top + h + 46 < stage.height;
    ptr.classList.toggle('is-pointing-down', !pointUp);
    ptr.style.left = `${Math.round(left + w * 0.5 - 17)}px`;
    ptr.style.top = `${Math.round(pointUp ? top + h + 6 : Math.max(6, top - 40))}px`;
  }

  _syncIntroHudLocks(state, scene, splashVisible) {
    const cls = document.body.classList;
    cls.remove(
      'intro-lock-act1',
      'intro-lock-act2',
      'intro-lock-act3',
      'intro-lock-act4-build',
      'intro-lock-act4-tavern',
      'intro-hide-army',
      'intro-hide-tavern'
    );
    if (!state || scene !== 'village' || splashVisible) return;
    const step = state.tutorialStep;
    if (typeof step !== 'number' || step < 0 || step >= TUTORIAL_STEPS.length) return;
    if (step === 0) {
      cls.add('intro-lock-act1');
    } else if (step === 1) {
      cls.add('intro-lock-act2');
    } else if (step === 2) {
      cls.add('intro-lock-act3');
    } else if (step === 3) {
      cls.add('intro-lock-act4-build');
      if (!hasBuiltBuilding(state, 'barracks')) {
        cls.add('intro-hide-army');
      }
    } else if (step === 4) {
      cls.add('intro-lock-act4-tavern');
      if (!hasBuiltBuilding(state, 'tavern')) {
        cls.add('intro-hide-tavern');
      }
    }
  }

  updateTutorial(state, hasBottomOverlay = false, isPlacementMode = false, battleSnapshot = null, introMeta = null) {
    const layer = this.el.tutorialSpotlightLayer;
    if (!layer || !state) return;
    const step = state.tutorialStep;
    const scene = this.actions.getCurrentScene ? this.actions.getCurrentScene() : 'village';
    document.body.classList.toggle('is-battle-scene', scene === 'battle');
    const overlayOpen = !this.el.overlayBackdrop.classList.contains('hidden');
    const splashVisible = Boolean(this.el.splashCover && !this.el.splashCover.classList.contains('hidden'));
    this._syncIntroHudLocks(state, scene, splashVisible);

    if (typeof step !== 'number' || step < 0 || step >= TUTORIAL_STEPS.length || splashVisible) {
      layer.classList.add('hidden');
      this.el.tutorialBanner.classList.add('hidden');
      this.el.btnTutorialSkip?.classList.add('hidden');
      this.el.tutorialHole?.classList.add('hidden');
      this.el.tutorialPointer?.classList.add('hidden');
      document.body.classList.remove('is-tutorial-active', 'has-tutorial-modal-bar', 'has-tutorial-modal-cta', 'has-tutorial-top-bar');
      this._syncToastPosition();
      return;
    }

    // 只要引导未结束：正常新号在右上角显示「跳过引导」；沙盒试玩左上已有绿色「返回原档」，隐藏重复退出键
    document.body.classList.add('is-tutorial-active');
    layer.classList.remove('hidden');
    this.el.btnTutorialSkip?.classList.toggle('hidden', Boolean(state.__isDemoSandbox));

    if (overlayOpen) {
      this.el.tutorialBanner.classList.add('hidden');
      this.el.tutorialHole?.classList.add('hidden');
      this.el.tutorialPointer?.classList.add('hidden');
      document.body.classList.remove('has-tutorial-modal-bar', 'has-tutorial-top-bar');
      this._syncToastPosition();
      return;
    }

    // 第 3 幕复仇首战三连微步教学：1(放波比扛炮) -> 2(放金克丝/小兵侧面输出) -> 3(亮 2.4 秒三星法则再收起)
    const battleTutStage = introMeta?.battleTutStage || 1;
    const battleTutStage3Until = introMeta?.battleTutStage3Until || 0;
    if (scene === 'battle' && step === 2) {
      if (battleTutStage >= 3 && Date.now() >= battleTutStage3Until) {
        this.el.tutorialBanner.classList.add('hidden');
        this.el.tutorialHole?.classList.add('hidden');
        this.el.tutorialPointer?.classList.add('hidden');
        document.body.classList.remove('has-tutorial-modal-bar', 'has-tutorial-top-bar');
        this._syncToastPosition();
        return;
      }
    }

    this.el.tutorialBanner.classList.remove('hidden');
    const info = TUTORIAL_STEPS[step];
    let stepTag = info.act || `${step + 1}/7`;
    let dynamicTitle = info.title;
    let dynamicDesc = info.desc;
    let targetRect = null;
    let preferAbove = false;
    let preferLeft = false;
    let preferRight = false;
    let ctaHtml = '';

    this.el.tutorialBanner.classList.remove(
      'is-top-compact',
      'is-modal-open',
      'is-step1-dock',
      'is-gift-center',
      'is-bottom-center-safe',
      'is-story-bubble',
      'is-alarm'
    );

    const phase = introMeta?.phase || '';
    const raidState = introMeta?.raidState || '';

    if (scene === 'battle' && step === 2) {
      if (battleTutStage === 1) {
        stepTag = '第3幕 · 1/3';
        dynamicTitle = '先派蓝色【肉盾·波比】扛大炮！';
        dynamicDesc = '红线里面不能放兵！点击红线外闪烁绿圈的草地，先派波比顶上去吸引大炮火力！';
        const tankCard = document.querySelector('#battle-deploy-cards .deploy-card.card-hero:not(.is-empty)')
          || document.querySelector('#battle-deploy-cards .deploy-card:not(.is-empty)');
        if (tankCard) {
          targetRect = tankCard.getBoundingClientRect();
          preferAbove = true;
        }
      } else if (battleTutStage === 2) {
        stepTag = '第3幕 · 2/3';
        dynamicTitle = '波比扛住火力了！快放后排输出！';
        dynamicDesc = '趁大炮打波比，点选底部【金克丝】或小兵，在侧面绿草地放下一起猛拆敌塔！';
        const dpsCard = document.querySelector('#battle-deploy-cards .deploy-card.is-selected:not(.is-empty)')
          || document.querySelector('#battle-deploy-cards .deploy-card:not(.is-empty)');
        if (dpsCard) {
          targetRect = dpsCard.getBoundingClientRect();
          preferAbove = true;
        }
      } else {
        stepTag = '第3幕 · 3/3';
        dynamicTitle = '三星拆城法则（马上自动收起）';
        dynamicDesc = '拆掉 50% 拿 1★ · 拆掉城堡拿 2★ · 全部推平拿 3★！右上角可切 2× 加速观战！';
      }
      this.el.tutorialBanner.classList.add('is-top-compact');
    } else if (step === 0) {
      // 第 1 幕：欢迎接管 -> 突然拉响警报！
      this.el.tutorialBanner.classList.add('is-story-bubble');
      if (phase === 'alarm') {
        stepTag = '警报！';
        dynamicTitle = '敌方侦察小怪冲上草坪了！';
        dynamicDesc = '不好！几只矮小敏捷的赛博侦察小怪正朝 1 级小城堡扑来！首领，快架起防御大炮守住家园！';
        this.el.tutorialBanner.classList.add('is-alarm');
        ctaHtml = `<button type="button" class="game-btn btn-red btn-sm" data-tut-next-intro="1">立即建炮迎敌</button>`;
      } else {
        stepTag = '第1幕';
        dynamicTitle = '向导波比：欢迎首领接管领地！';
        dynamicDesc = '眼下草坪上只有 1 座小城堡和建筑工人小屋，待开荒的灌木岩石都在边缘……等等，东边树林有动静！';
        ctaHtml = `<button type="button" class="game-btn btn-amber btn-sm" data-tut-next-intro="1">查看动静</button>`;
      }
    } else if (step === 1) {
      // 第 2 幕：紧急建炮 -> 亲眼守家轰飞敌军！
      if (raidState === 'charging' || raidState === 'firing') {
        stepTag = '守家战！';
        dynamicTitle = '赛博加农炮落成！全火力轰飞侦察小怪！';
        dynamicDesc = '赛博侦察小怪冲进射程了！看你的赛博加农炮开火把它们逐个轰飞！';
        this.el.tutorialBanner.classList.add('is-top-compact', 'is-alarm');
      } else if (phase === 'raid_won' || raidState === 'won') {
        stepTag = '守家大捷';
        dynamicTitle = '来犯赛博侦察小怪全数歼灭！';
        dynamicDesc = '干得漂亮首领！赛博加农炮立下首功！联盟已派先遣军前来助阵，咱们顺藤摸瓜反击敌方侦察据点！';
        this.el.tutorialBanner.classList.add('is-story-bubble');
        ctaHtml = `<button type="button" class="game-btn btn-green btn-sm" data-tut-next-intro="1">准备反击</button>`;
      } else if (getBuildingCount(state, 'cannon') >= 1) {
        stepTag = '第2幕';
        dynamicTitle = '建筑工人正在加急建炮…';
        dynamicDesc = '新手引导送极速完工，2 秒落成后马上转向开火迎敌！';
        this.el.tutorialBanner.classList.add('is-top-compact');
      } else if (isPlacementMode) {
        stepTag = '第2幕';
        dynamicTitle = '放好赛博加农炮，准备迎敌！';
        dynamicDesc = '点上方绿色「确认建造」（新手送 2 秒快速完工），马上开火守家！';
        targetRect = this.el.btnPlaceConfirm?.getBoundingClientRect() || null;
        this.el.tutorialBanner.classList.add('is-top-compact');
      } else if (this.activeModal?.kind === 'shop') {
        if (this.activeModal.tab !== 'defense') {
          dynamicDesc = '点上方「防御」标签，找到赛博加农炮！';
          targetRect = document.querySelector('#modal-tabs [data-tab="defense"]')?.getBoundingClientRect() || null;
        } else {
          dynamicDesc = '点「赛博加农炮」右侧的绿色「建造」按钮，紧急架炮守家！';
          const btn = document.querySelector('#modal-body [data-action="startBuild"][data-type="cannon"]');
          targetRect = btn?.getBoundingClientRect() || null;
          preferLeft = true;
        }
      } else {
        stepTag = '第2幕';
        dynamicTitle = '紧急建炮！击退来犯侦察小怪';
        dynamicDesc = '点右下刚亮起的「建造」按钮，立刻在草坪建起第 1 座赛博加农炮！';
        targetRect = this.el.btnShop?.getBoundingClientRect() || null;
        preferAbove = !hasBottomOverlay;
        preferLeft = hasBottomOverlay;
        this.el.tutorialBanner.classList.add('is-top-compact', 'is-alarm');
      }
    } else if (step === 2) {
      // 第 3 幕：借盟友援军复仇首战
      stepTag = '第3幕';
      dynamicTitle = '借联盟援军复仇！点左下「进攻！」';
      dynamicDesc = '联盟先遣援军（波比+金克丝+11名士兵）临时助阵，战后归队！点「进攻！」夺回第一桶战利品！';
      targetRect = this.el.btnAttack?.getBoundingClientRect() || null;
      preferAbove = !hasBottomOverlay;
      preferRight = hasBottomOverlay;
      this.el.tutorialBanner.classList.add('is-top-compact');
    } else if (step === 3) {
      // 第 4 幕：建金矿 -> 建圣水井 -> 亲手点 1 次收菜 -> 建赛博兵营 -> 亲手练第一批小兵
      const hasMineCount = getBuildingCount(state, 'goldmine') >= 1;
      const hasColCount = getBuildingCount(state, 'collector') >= 1;
      const mineReady = hasBuiltBuilding(state, 'goldmine');
      const colReady = hasBuiltBuilding(state, 'collector');
      const hasHarvested = (state.stats?.resourcesCollected || 0) >= 1;
      const hasBarracksCount = getBuildingCount(state, 'barracks') >= 1;
      const barracksReady = hasBuiltBuilding(state, 'barracks');

      if (hasMineCount && hasColCount && (!mineReady || !colReady)) {
        stepTag = '第4幕 · 2/5';
        dynamicTitle = '小工人正在加急搭建资源设施…';
        dynamicDesc = '2 秒落成后马上会出现资源泡泡，亲手点一下收菜吧！';
        this.el.tutorialBanner.classList.add('is-top-compact');
      } else if (mineReady && colReady && !hasHarvested) {
        stepTag = '第4幕 · 3/5';
        dynamicTitle = '金矿和圣水井产好啦！亲手收一波菜';
        dynamicDesc = '点草坪建筑头顶的资源泡泡，或者直接点右侧金色「一键收取」体验飞币入库！';
        if (this.el.btnCollectAll && !this.el.btnCollectAll.classList.contains('hidden')) {
          targetRect = this.el.btnCollectAll.getBoundingClientRect();
          preferLeft = true;
        }
        this.el.tutorialBanner.classList.add('is-top-compact');
      } else if (hasMineCount && hasColCount && hasHarvested && hasBarracksCount && !barracksReady) {
        stepTag = '第4幕 · 4/5';
        dynamicTitle = '迷你小工人正在搭建赛博兵营…';
        dynamicDesc = '稍等 2 秒兵营落成，就能亲手训练第一批真正属于自己的部落小兵！';
        this.el.tutorialBanner.classList.add('is-top-compact');
      } else if (hasMineCount && hasColCount && hasHarvested && barracksReady) {
        stepTag = '第4幕 · 5/5';
        if (this.activeModal?.kind === 'army') {
          dynamicTitle = '亲手训练你的第一批部落小兵！';
          dynamicDesc = '点「近战能源兵」右侧的「+1」或「+5」，快速练好就会走出兵营列阵待命！';
          const trainBtn = document.querySelector('#modal-body [data-action="trainTroop"]:not(.is-disabled)');
          targetRect = trainBtn?.getBoundingClientRect() || null;
          preferLeft = true;
        } else {
          dynamicTitle = '兵营已落成！亲手训练第一批小兵';
          dynamicDesc = '点右下「兵营」亲手练出第一批真正属于自己的部落士兵！';
          targetRect = this.el.btnArmy?.getBoundingClientRect() || null;
          preferAbove = !hasBottomOverlay;
          preferLeft = hasBottomOverlay;
          this.el.tutorialBanner.classList.add('is-top-compact');
        }
      } else {
        const nextGuide = !hasMineCount
          ? { tab: 'resource', tabLabel: '资源', type: 'goldmine', name: '赛博金矿', subIdx: '1/5' }
          : !hasColCount
            ? { tab: 'resource', tabLabel: '资源', type: 'collector', name: '圣水收集井', subIdx: '2/5' }
            : { tab: 'army', tabLabel: '军事', type: 'barracks', name: '赛博兵营', subIdx: '4/5' };
        stepTag = `第4幕 · ${nextGuide.subIdx}`;
        dynamicTitle = `战利品建家：修建第 1 座${nextGuide.name}`;
        if (isPlacementMode) {
          dynamicDesc = `位置已挑好！点上方绿色「确认建造」极速建起${nextGuide.name}！`;
          targetRect = this.el.btnPlaceConfirm?.getBoundingClientRect() || null;
          this.el.tutorialBanner.classList.add('is-top-compact');
        } else if (this.activeModal?.kind === 'shop') {
          if (this.activeModal.tab !== nextGuide.tab) {
            dynamicDesc = `点上方「${nextGuide.tabLabel}」标签，找到${nextGuide.name}！`;
            targetRect = document.querySelector(`#modal-tabs [data-tab="${nextGuide.tab}"]`)?.getBoundingClientRect() || null;
          } else {
            dynamicDesc = `点「${nextGuide.name}」右侧的「建造」按钮，落在草坪上！`;
            const btn = document.querySelector(`#modal-body [data-action="startBuild"][data-type="${nextGuide.type}"]`);
            targetRect = btn?.getBoundingClientRect() || null;
            preferLeft = true;
          }
        } else {
          dynamicDesc = `用战利品点右下「建造」→「${nextGuide.tabLabel}」修建${nextGuide.name}！`;
          targetRect = this.el.btnShop?.getBoundingClientRect() || null;
          preferAbove = !hasBottomOverlay;
          preferLeft = hasBottomOverlay;
          this.el.tutorialBanner.classList.add('is-top-compact');
        }
      }
    } else if (step === 4) {
      // 第 5 幕：赛博英雄酒馆核心教学（建酒馆 -> 招第1人 -> 免费刷牌凑2人羁绊并招第2人 -> 点亮羁绊+科普升星/锁店/图鉴）
      const tavernCount = getBuildingCount(state, 'tavern');
      const tavernReady = hasBuiltBuilding(state, 'tavern');
      const heroCount = (state.heroBench || []).length;
      const hasRolled = Boolean(state.guidesSeen?.tut5_synergy_rolled);

      if (tavernCount >= 1 && !tavernReady) {
        stepTag = '第5幕 · 1/4';
        dynamicTitle = '小工人正在加急搭建英雄酒馆…';
        dynamicDesc = '2 秒后酒馆落成，即可体验赛博自走棋英雄招募与羁绊搭配！';
        this.el.tutorialBanner.classList.add('is-top-compact');
      } else if (!tavernReady) {
        stepTag = '第5幕 · 1/4';
        dynamicTitle = '修建「英雄酒馆」，解锁 20 位赛博英雄！';
        if (isPlacementMode) {
          dynamicDesc = '点上方绿色「确认建造」，2 秒在草坪立起英雄酒馆！';
          targetRect = this.el.btnPlaceConfirm?.getBoundingClientRect() || null;
          this.el.tutorialBanner.classList.add('is-top-compact');
        } else if (this.activeModal?.kind === 'shop') {
          if (this.activeModal.tab !== 'army') {
            dynamicDesc = '点上方「军事」标签，找到「英雄酒馆」！';
            targetRect = document.querySelector('#modal-tabs [data-tab="army"]')?.getBoundingClientRect() || null;
          } else {
            dynamicDesc = '点「英雄酒馆」右侧绿色「建造」按钮，在草坪立起酒馆！';
            const btn = document.querySelector('#modal-body [data-action="startBuild"][data-type="tavern"]');
            targetRect = btn?.getBoundingClientRect() || null;
            preferLeft = true;
          }
        } else {
          dynamicDesc = '点右下「建造」→「军事」建起实体英雄酒馆！';
          targetRect = this.el.btnShop?.getBoundingClientRect() || null;
          preferAbove = !hasBottomOverlay;
          preferLeft = hasBottomOverlay;
          this.el.tutorialBanner.classList.add('is-top-compact');
        }
      } else if (this.activeModal?.kind === 'tavern') {
        if (heroCount < 1) {
          stepTag = '第5幕 · 2/4';
          dynamicTitle = '招募你的第 1 位主力赛博英雄！';
          dynamicDesc = '点右侧任一英雄的招募按钮，招进小队后他会自动在主城巡逻并随你攻城！';
          const buyBtn = document.querySelector('#modal-body [data-action="buyHero"]:not(.is-disabled)');
          targetRect = buyBtn?.getBoundingClientRect() || null;
          preferLeft = true;
        } else if (!hasRolled && heroCount < 2) {
          stepTag = '第5幕 · 3/4';
          dynamicTitle = '点底部「免费刷新」体验 D 牌凑羁绊！';
          dynamicDesc = '点击右下「免费刷新」换一批英雄（新手首次刷牌必出能凑 2 人同羁绊的搭档哦）！';
          const rollBtn = document.querySelector('#modal-footer [data-action="rollShop"]');
          targetRect = rollBtn?.getBoundingClientRect() || null;
          preferAbove = true;
        } else if (heroCount < 2) {
          stepTag = '第5幕 · 3/4';
          dynamicTitle = '招募第 2 位搭档英雄，激活 2 人羁绊！';
          dynamicDesc = '第 1 格已刷出同羁绊搭档！点招募凑齐 2 位英雄上阵，马上点亮强力羁绊！';
          const buyBtn = document.querySelector('#modal-body [data-action="buyHero"]:not(.is-disabled)');
          targetRect = buyBtn?.getBoundingClientRect() || null;
          preferLeft = true;
        } else {
          stepTag = '第5幕 · 4/4';
          dynamicTitle = '同羁绊已点亮！酒馆 3 大秘籍秒懂';
          dynamicDesc = '① 2人同羁绊攻城触发全队加成；② 买 3 张同名英雄自动升 2★；③ 底部可「锁定商店」，点上方「20 英雄图鉴」可查全阵容！';
          const activeTrait = document.querySelector('#modal-body .trait-badge-btn.is-active');
          if (activeTrait) {
            targetRect = activeTrait.getBoundingClientRect();
            preferRight = true;
          }
          ctaHtml = `<button type="button" class="game-btn btn-green btn-sm" data-tut-next-intro="1">明白了，去学布防 →</button>`;
        }
      } else if (heroCount >= 2) {
        stepTag = '第5幕 · 4/4';
        dynamicTitle = '2 位赛博英雄已就位！准备学习布防';
        dynamicDesc = '3 张同名英雄能自动升 2★、凑齐同羁绊打架超猛！点下方进入城墙布防与赚宝石教学！';
        this.el.tutorialBanner.classList.add('is-story-bubble');
        ctaHtml = `<button type="button" class="game-btn btn-green btn-sm" data-tut-next-intro="1">去学布阵守家 →</button>`;
      } else {
        stepTag = '第5幕 · 招将';
        dynamicTitle = '英雄酒馆已落成！进去招满 2 位英雄';
        dynamicDesc = '点右下刚亮起的「英雄酒馆」，招募 2 位英雄点亮第一个赛博羁绊！';
        targetRect = this.el.btnTavern?.getBoundingClientRect() || null;
        preferAbove = !hasBottomOverlay;
        preferLeft = hasBottomOverlay;
        this.el.tutorialBanner.classList.add('is-top-compact');
      }
    } else if (step === 5) {
      // 第 6 幕：布阵守家（连铺 2 段能量石墙 + 认识清理边缘灌木白赚 1~3 颗宝石）
      const wallCount = getBuildingCount(state, 'wall');
      if (wallCount < 2) {
        stepTag = `第6幕 · 1/2 (${wallCount}/2)`;
        dynamicTitle = '连铺 2 段能量石墙保护大本营！';
        if (isPlacementMode) {
          dynamicDesc = `点上方「放此处」或直接点草坪，秒建能量石墙（还差 ${2 - wallCount} 段）！`;
          targetRect = this.el.btnPlaceConfirm?.getBoundingClientRect() || null;
          this.el.tutorialBanner.classList.add('is-top-compact');
        } else if (this.activeModal?.kind === 'shop') {
          if (this.activeModal.tab !== 'defense') {
            dynamicDesc = '点上方「防御」标签，找到「能量石墙」！';
            targetRect = document.querySelector('#modal-tabs [data-tab="defense"]')?.getBoundingClientRect() || null;
          } else {
            dynamicDesc = '点「能量石墙」右侧建造按钮（1 级秒建），体验顺手连铺护城！';
            const btn = document.querySelector('#modal-body [data-action="startBuild"][data-type="wall"]');
            targetRect = btn?.getBoundingClientRect() || null;
            preferLeft = true;
          }
        } else {
          dynamicDesc = '点右下「建造」→「防御」连铺 2 段能量石墙护住大本营和加农炮！';
          targetRect = this.el.btnShop?.getBoundingClientRect() || null;
          preferAbove = !hasBottomOverlay;
          preferLeft = hasBottomOverlay;
          this.el.tutorialBanner.classList.add('is-top-compact');
        }
      } else {
        stepTag = '第6幕 · 2/2';
        dynamicTitle = '边缘灌木和岩石清理能白捡宝石！';
        dynamicDesc = '草坪边缘的灌木、岩石花少量金币就能清理，腾出地盘还能白捡 1~3 颗宝石！点下方「清理」试试，或直接去立碑起名！';
        const clearBtn = document.querySelector('#bcard-actions [data-baction="clearObstacle"]');
        if (clearBtn) {
          targetRect = clearBtn.getBoundingClientRect();
          preferAbove = true;
        }
        this.el.tutorialBanner.classList.add('is-top-compact');
        ctaHtml = `<button type="button" class="game-btn btn-amber btn-sm" data-tut-next-intro="1">我懂了，去立碑起名 →</button>`;
      }
    } else if (step === 6) {
      // 第 7 幕：立碑起名仪式 · 正式出师
      stepTag = '第7幕';
      dynamicTitle = '7 幕入门大成！立碑为部落起名';
      dynamicDesc = '刻下部落名号领取拓荒礼包，出师后右上角「？」宝典与左上波比建议随时护航！';
      this.el.tutorialBanner.classList.add('is-story-bubble');
      ctaHtml = `<button type="button" class="game-btn btn-amber btn-sm" data-tut-open-naming="1">为我的部落起名！</button>`;
    }

    this.el.tutorialStepNum.textContent = stepTag;
    this.el.tutorialTitle.textContent = dynamicTitle;
    this.el.tutorialDesc.textContent = dynamicDesc;

    const isModalTut = Boolean(this.activeModal);
    const isStoryBubble = this.el.tutorialBanner.classList.contains('is-story-bubble');
    const isTopTut = !isModalTut && !isStoryBubble && this.el.tutorialBanner.classList.contains('is-top-compact');
    this.el.tutorialBanner.classList.toggle('shifted-up', Boolean(hasBottomOverlay && !isModalTut && !isTopTut && !isStoryBubble));
    this.el.tutorialBanner.classList.toggle('is-modal-open', isModalTut);
    document.body.classList.toggle('has-tutorial-modal-bar', isModalTut);
    document.body.classList.toggle('has-tutorial-modal-cta', Boolean(isModalTut && ctaHtml));
    document.body.classList.toggle('has-tutorial-top-bar', isTopTut);

    if (this.el.tutorialCtaRow) {
      if (ctaHtml) {
        this.el.tutorialCtaRow.classList.remove('hidden');
        this.el.tutorialCtaRow.innerHTML = ctaHtml;
      } else {
        this.el.tutorialCtaRow.classList.add('hidden');
        this.el.tutorialCtaRow.innerHTML = '';
      }
    }

    this._syncToastPosition();
    this._positionSpotlightRect(targetRect, preferAbove, preferLeft, preferRight);
  }

  // ==================== 实时攻城 & 守城战斗 HUD ====================

  updateBattleHud(snapshot, selectedCard) {
    if (!snapshot) return;
    const isDefense = snapshot.mode === 'defense';

    this.el.btnBattleSpeed.classList.remove('hidden');
    this.el.btnSurrender.classList.remove('hidden');
    this.el.battleStars?.classList.remove('hidden');
    this.el.battleOpponentName.textContent =
      snapshot.opponentName || (isDefense ? '家园防线演练' : '敌方赛博据点');

    if (isDefense && (snapshot.elapsedSec || 0) >= 1.6) {
      this.hideBattleTip();
    }

    this.el.battleLootNums.classList.remove('hidden');
    if (this.el.battleLootTagG) this.el.battleLootTagG.classList.toggle('hidden', !isDefense);
    if (isDefense) {
      this.el.battleLootGold.textContent = formatNum(snapshot.totalLootGold || 0);
      this.el.battleLootElixir.textContent = formatNum(snapshot.totalLootElixir || 0);
    } else {
      const totG = Math.max(0, Math.floor(snapshot.totalLootGold || 0));
      const totE = Math.max(0, Math.floor(snapshot.totalLootElixir || 0));
      const gotG = Math.max(0, Math.floor(snapshot.lootedGold || 0));
      const gotE = Math.max(0, Math.floor(snapshot.lootedElixir || 0));
      this.el.battleLootGold.textContent = totG > 0 ? `${formatCompact(gotG)}/${formatCompact(totG)}` : formatNum(gotG);
      this.el.battleLootElixir.textContent = totE > 0 ? `${formatCompact(gotE)}/${formatCompact(totE)}` : formatNum(gotE);
    }

    const isScout = snapshot.mode === 'attack' && !snapshot.battleStarted;
    if (isScout) {
      const scoutRem = Math.max(0, snapshot.scoutRemainingSec ?? 0);
      this.el.battleTimerLabel.textContent = '侦察准备';
      this.el.battleTimer.textContent = formatTimer(scoutRem);
      this.el.battleTimer.classList.toggle('is-urgent', scoutRem <= 5);
      this.el.battleTimer.parentElement?.classList.add('is-scout');
    } else {
      const remSec = Math.max(0, (snapshot.durationSec || 150) - (snapshot.elapsedSec || 0));
      this.el.battleTimerLabel.textContent = '剩余时间';
      this.el.battleTimer.textContent = formatTimer(remSec);
      this.el.battleTimer.classList.toggle('is-urgent', remSec <= 20);
      this.el.battleTimer.parentElement?.classList.remove('is-scout');
    }

    const showRaidNext =
      snapshot.mode === 'attack' &&
      Boolean(snapshot.isRaid) &&
      !snapshot.battleStarted &&
      !snapshot.hasDeployedAny &&
      !snapshot.finished;
    if (this.el.btnRaidNext) {
      this.el.btnRaidNext.classList.toggle('hidden', !showRaidNext);
      if (showRaidNext) {
        const rerollCost = this.actions.getRaidRerollCost ? this.actions.getRaidRerollCost() : RAID_REROLL_COST;
        this.el.btnRaidNext.textContent = `换对手 (${rerollCost}金)`;
      }
    }

    this.el.battlePctLabel.textContent = isDefense ? '防线完好' : '摧毁';
    if (isDefense) {
      this.el.battlePct.textContent = `${Math.max(0, Math.min(100, Math.round(100 - (snapshot.destructionPct || 0))))}%`;
    } else {
      this.el.battlePct.textContent = `${Math.floor(snapshot.destructionPct || 0)}%`;
    }

    // 三星严格比对同步（50%、大本营、100% 依次清脆弹亮 + 音效）
    const stars = snapshot.stars || 0;
    if (stars !== this.lastBattleStars) {
      const prevStars = this.lastBattleStars;
      this.lastBattleStars = stars;
      const starEls = this.el.battleStars.querySelectorAll('.bstar');
      starEls.forEach((el, idx) => {
        const shouldLit = idx < stars;
        el.classList.toggle('lit', shouldLit);
        if (shouldLit && prevStars >= 0 && idx >= prevStars) {
          el.classList.remove('star-pop');
          void el.offsetWidth;
          el.classList.add('star-pop');
        }
      });
      if (prevStars >= 0 && stars > prevStars && !isDefense) {
        this.actions.onPlayStarSfx?.();
      }
    }

    const spd = snapshot.speed || 1;
    this.el.btnBattleSpeed.textContent = `${spd}倍速`;
    this.el.btnBattleSpeed.classList.toggle('btn-amber', spd > 1);
    this.el.btnBattleSpeed.classList.toggle('btn-blue', spd <= 1);
    if (isDefense) {
      this.el.btnSurrender.textContent = '结束';
    } else if (snapshot.mode === 'attack' && !snapshot.hasDeployedAny) {
      this.el.btnSurrender.textContent = '返回主城';
    } else {
      this.el.btnSurrender.textContent = '撤退';
    }

    // 羁绊栏与英雄大招播报横幅 + v17 顶部 BOSS 专属压迫感大血条
    this._renderBattleTraitsBar(snapshot.activeTraits || []);
    this._syncSkillBanners(snapshot.skillBanners || []);
    if (this.el.battleBossBar) {
      const bi = snapshot.bossInfo;
      if (bi && !isDefense) {
        this.el.battleBossBar.classList.remove('hidden');
        this.el.battleBossBar.classList.toggle('is-defeated', Boolean(bi.defeated));
        if (this.el.bossBarAvatar && !this.el.bossBarAvatar.dataset.init) {
          this.el.bossBarAvatar.innerHTML = getMonsterPortraitSvg('boss_mech', 38);
          this.el.bossBarAvatar.dataset.init = '1';
        }
        if (bi.defeated) {
          const dp = bi.defeatedProgress || 0;
          this.el.battleBossBar.style.opacity = dp > 0.78 ? String(Math.max(0, (1 - dp) / 0.22).toFixed(2)) : '1';
          if (this.el.bossBarName) this.el.bossBarName.textContent = `👑 首领已被击溃！${bi.name || ''}`;
          if (this.el.bossBarHpText) this.el.bossBarHpText.textContent = '凯旋!';
          if (this.el.bossBarFill) this.el.bossBarFill.style.width = '100%';
          if (this.el.bossSlamWarn) this.el.bossSlamWarn.classList.add('hidden');
        } else {
          this.el.battleBossBar.style.opacity = '1';
          if (this.el.bossBarName) this.el.bossBarName.textContent = bi.name || '熔核首领';
          if (this.el.bossBarHpText) this.el.bossBarHpText.textContent = `${formatNum(bi.hp)}/${formatNum(bi.maxHp)}`;
          const pct = Math.max(0, Math.min(100, (bi.hp / Math.max(1, bi.maxHp)) * 100));
          if (this.el.bossBarFill) this.el.bossBarFill.style.width = `${pct.toFixed(1)}%`;
          if (this.el.bossSlamWarn) {
            this.el.bossSlamWarn.classList.toggle('hidden', !bi.slamActive);
            if (bi.slamActive && this.el.bossSlamFill) {
              this.el.bossSlamFill.style.width = `${Math.round((bi.slamProgress || 0) * 100)}%`;
            }
          }
        }
      } else {
        this.el.battleBossBar.classList.add('hidden');
        this.el.battleBossBar.classList.remove('is-defeated');
        this.el.battleBossBar.style.opacity = '1';
      }
    }
    if (!isDefense) {
      const curState = this.actions.getState?.();
      if (curState && curState.tutorialStep === 2) {
        this.updateTutorial(curState, false, false, snapshot);
      }
    }

    // 底部区域双态切换
    this.el.battleDeployWrap.classList.toggle('hidden', isDefense);
    this.el.battleDefenseBar.classList.toggle('hidden', !isDefense);

    if (isDefense) {
      const aliveEnemies = (snapshot.troops || []).filter((t) => t.team === 'enemy' && t.state !== 'dead' && t.hp > 0).length;
      const totalWave = Math.max(1, snapshot.totalWaveTroops || aliveEnemies || 1);
      const remWave = snapshot.remainingWaveTroops ?? aliveEnemies;
      const pending = Math.max(0, remWave - aliveEnemies);
      const baseIntact = Math.max(0, Math.min(100, Math.round(100 - (snapshot.destructionPct || 0))));
      const waveElimPct = Math.max(0, Math.min(100, Math.round(((totalWave - remWave) / totalWave) * 100)));
      if (this.el.defenseBaseFill) this.el.defenseBaseFill.style.width = `${baseIntact}%`;
      if (this.el.defenseBasePct) this.el.defenseBasePct.textContent = `${baseIntact}%`;
      if (this.el.defenseWaveFill) this.el.defenseWaveFill.style.width = `${waveElimPct}%`;
      if (this.el.defenseWavePct) this.el.defenseWavePct.textContent = `${waveElimPct}%`;
      this.el.defenseStatusText.textContent =
        pending > 0
          ? `场上敌军 ${aliveEnemies} · 增援 ${pending}（余 ${remWave}/${totalWave}）`
          : `余敌 ${aliveEnemies} 名 · 全歼告捷！`;

      // v17 守城驻守英雄实时头像/血条/怒气条（满怒脉冲亮金框可手点秒放！）
      if (this.el.defenseHeroesRow) {
        const dHeroes = snapshot.defenseHeroes || [];
        const hSig = dHeroes.map((h) => `${h.uid}:${Math.round(h.hp/10)}:${Math.round(h.mana/5)}:${h.ready?1:0}:${h.alive?1:0}`).join(',');
        if (hSig !== this._lastDefHeroSig) {
          this._lastDefHeroSig = hSig;
          this.el.defenseHeroesRow.innerHTML = dHeroes.length
            ? dHeroes
                .map((h) => {
                  const hpPct = Math.max(0, Math.min(100, (h.hp / Math.max(1, h.maxHp)) * 100));
                  const mpPct = Math.max(0, Math.min(100, (h.mana / Math.max(1, h.maxMana)) * 100));
                  const shortNm = String(h.name || '').includes('·') ? String(h.name).split('·').pop() : (h.name || '');
                  return `
                    <button type="button" class="def-hero-card cost-${h.cost || 1} ${h.ready ? 'is-ready' : ''} ${h.alive ? '' : 'is-dead'}" data-def-hero-uid="${h.uid}" title="${escapeHtml(h.name || '')}（满怒点击放大招）">
                      <span class="def-hero-pic">${getHeroPortraitSvg(h.heroId, 34)}</span>
                      <span class="def-hero-bars">
                        <span class="dh-track"><i class="dh-hp" style="width:${hpPct.toFixed(0)}%"></i></span>
                        <span class="dh-track"><i class="dh-mp" style="width:${mpPct.toFixed(0)}%"></i></span>
                      </span>
                      <span class="def-hero-name">${escapeHtml(shortNm)}</span>
                      ${h.ready ? '<span class="def-ult-tag">大招!</span>' : ''}
                    </button>
                  `;
                })
                .join('')
            : `<span class="def-no-hero">未编入驻守英雄 · 仅防御塔迎敌</span>`;
        }
      }
      // 3 大主动城防技能 CD 同步
      const dSkills = snapshot.defenseSkills || {};
      const syncSk = (btn, cdEl, key) => {
        if (!btn || !cdEl) return;
        const sk = dSkills[key];
        const cd = sk?.cd || 0;
        const active = sk?.active || 0;
        btn.classList.toggle('is-cd', cd > 0.05);
        btn.classList.toggle('is-active', active > 0.05);
        if (cd > 0.05) {
          cdEl.textContent = `${Math.ceil(cd)}s`;
          cdEl.classList.remove('hidden');
        } else {
          cdEl.classList.add('hidden');
        }
      };
      syncSk(this.el.btnDefSkillOverclock, this.el.defCdOverclock, 'overclock');
      syncSk(this.el.btnDefSkillEmp, this.el.defCdEmp, 'emp');
      syncSk(this.el.btnDefSkillRepair, this.el.defCdRepair, 'repair');
      if (this.el.btnDefAutoUlt) {
        this.el.btnDefAutoUlt.classList.toggle('is-on', Boolean(snapshot.defenseAutoUlt));
        this.el.btnDefAutoUlt.textContent = snapshot.defenseAutoUlt ? '自动大招:开' : '自动大招:关';
      }
      return;
    }

    // attack 攻城模式：赛博英雄卡 + 3 种轻科技部落士兵卡 + 协议法术卡
    const remHeroes = snapshot.remainingHeroes || [];
    const usedHeroes = snapshot.usedHeroes || [];
    const remArmy = snapshot.remainingArmy || {};
    const remSpells = snapshot.remainingSpells || {};
    const troopLevels = snapshot.troopLevels || {};
    const selKey = selectedCard
      ? selectedCard.kind === 'hero'
        ? `hero:${selectedCard.uid || selectedCard.id}`
        : `${selectedCard.kind}:${selectedCard.id}`
      : '';

    const entries = [];
    for (const h of remHeroes) {
      const cfg = HEROES[h.heroId];
      if (!cfg) continue;
      entries.push({
        kind: 'hero',
        id: h.heroId,
        uid: h.uid,
        cost: cfg.cost || 1,
        star: h.star || 1,
        count: 1,
        name: cfg.name,
      });
    }
    for (const h of usedHeroes) {
      const cfg = HEROES[h.heroId];
      if (!cfg) continue;
      entries.push({
        kind: 'hero',
        id: h.heroId,
        uid: h.uid,
        cost: cfg.cost || 1,
        star: h.star || 1,
        count: 0,
        name: cfg.name,
      });
    }
    for (const id of Object.keys(TROOPS)) {
      const cnt = remArmy[id] || 0;
      const used = (snapshot.usedArmy && snapshot.usedArmy[id]) || 0;
      if (cnt > 0 || used > 0) {
        entries.push({ kind: 'troop', id, uid: '', count: cnt, level: troopLevels[id] || 1, name: TROOPS[id].name });
      }
    }
    for (const id of Object.keys(SPELLS)) {
      const cnt = remSpells[id] || 0;
      const used = (snapshot.usedSpells && snapshot.usedSpells[id]) || 0;
      if (cnt > 0 || used > 0) {
        entries.push({ kind: 'spell', id, uid: '', count: cnt, level: 1, name: SPELLS[id].name });
      }
    }

    const liveMap = new Map((snapshot.deployedHeroesLive || []).map((lh) => [lh.uid || lh.heroId, lh]));
    const liveSig = (snapshot.deployedHeroesLive || []).map((lh) => `${lh.uid}:${Math.round(lh.hp/20)}:${Math.round(lh.mana/10)}:${lh.alive?1:0}`).join(',');
    const sig = `${selKey}|${entries.map((e) => `${e.kind}:${e.uid || e.id}:${e.count}`).join(',')}|${liveSig}`;
    if (sig === this.lastBattleCardSig) return;
    this.lastBattleCardSig = sig;

    if (entries.length === 0) {
      this.el.battleDeployCards.innerHTML = `<div class="deploy-empty-hint">全军已投入战场！实时观战中…</div>`;
      return;
    }

    const shortDeployName = (e) => {
      if (e.kind === 'hero') {
        const parts = String(e.name || '').split('·');
        return parts.length > 1 ? parts[parts.length - 1] : e.name;
      }
      if (e.kind === 'troop') {
        const map = { barbarian: '能源兵', archer: '光箭兵', wallbreaker: '拆墙兵' };
        return map[e.id] || e.name;
      }
      if (e.kind === 'spell') {
        const map = { rage: '狂暴', heal: '治疗' };
        return map[e.id] || e.name;
      }
      return e.name;
    };

    this.el.battleDeployCards.innerHTML = entries
      .map((e) => {
        const myKey = e.kind === 'hero' ? `hero:${e.uid || e.id}` : `${e.kind}:${e.id}`;
        const isSel = selKey === myKey && e.count > 0;
        const label = shortDeployName(e);
        if (e.kind === 'hero') {
          const hRole = HEROES[e.id]?.roleClass || 'assassin';
          const live = e.count <= 0 ? (liveMap.get(e.uid) || liveMap.get(e.id) || null) : null;
          const hpPct = live ? Math.max(0, Math.min(100, (live.hp / Math.max(1, live.maxHp)) * 100)) : 100;
          const mpPct = live ? Math.max(0, Math.min(100, (live.mana / Math.max(1, live.maxMana)) * 100)) : 0;
          const isDead = Boolean(live && !live.alive);
          const isUltNear = Boolean(live && live.alive && mpPct >= 82);
          return `
            <button
              type="button"
              class="deploy-card card-hero cost-${e.cost} role-card-${hRole} ${isSel ? 'is-selected' : ''} ${live ? (isDead ? 'is-empty is-dead' : 'is-live-deployed') : ''} ${isUltNear ? 'is-ult-pulse' : ''}"
              data-card-kind="hero"
              data-card-id="${e.id}"
              data-card-uid="${e.uid}"
              title="${escapeHtml(e.name)}"
            >
              <span class="card-role-tag">${getRoleBadgeHtml(hRole, true)}</span>
              <span class="card-count">${e.count > 0 ? starString(e.star) : (isDead ? '阵亡' : '在战')}</span>
              ${isUltNear ? '<span class="live-ult-tag">大招!</span>' : ''}
              <span class="card-avatar">${getHeroPortraitSvg(e.id, 46)}</span>
              ${live
                ? `<span class="live-card-footer"><span class="card-name">${escapeHtml(label)}</span><span class="live-hero-bars"><span class="lhb-track"><i class="lhb-hp" style="width:${hpPct.toFixed(0)}%"></i></span><span class="lhb-track"><i class="lhb-mp" style="width:${mpPct.toFixed(0)}%"></i></span></span></span>`
                : `<span class="card-name">${escapeHtml(label)}</span>`}
            </button>
          `;
        }
        const isSpell = e.kind === 'spell';
        const tRole = !isSpell ? TROOPS[e.id]?.roleClass || 'assassin' : '';
        const icon = isSpell ? getSpellIconSvg(e.id, 44) : getTroopIconSvg(e.id, 44);
        const lvHtml = !isSpell ? `<span class="card-level card-lv-micro">Lv.${e.level}</span>` : `<span class="card-level card-lv-micro">法术</span>`;
        const roleTagHtml = !isSpell ? `<span class="card-role-tag">${getRoleBadgeHtml(tRole, true)}</span>` : '';
        return `
          <button
            type="button"
            class="deploy-card ${isSpell ? 'card-spell' : `role-card-${tRole}`} ${isSel ? 'is-selected' : ''} ${e.count <= 0 ? 'is-empty' : ''}"
            data-card-kind="${e.kind}"
            data-card-id="${e.id}"
            title="${escapeHtml(e.name)}"
          >
            ${roleTagHtml}
            ${lvHtml}
            <span class="card-count">×${e.count}</span>
            <span class="card-avatar">${icon}</span>
            <span class="card-name">${escapeHtml(label)}</span>
          </button>
        `;
      })
      .join('');
    requestAnimationFrame(() => this._syncDeployScrollHints());
  }

  _syncDeployScrollHints() {
    const sc = this.el.battleDeployCards;
    const btnL = this.el.btnDeployScrollL;
    const btnR = this.el.btnDeployScrollR;
    if (!sc || !btnL || !btnR) return;
    const overflow = sc.scrollWidth - sc.clientWidth;
    if (overflow <= 8) {
      btnL.classList.add('hidden');
      btnR.classList.add('hidden');
      return;
    }
    btnL.classList.toggle('hidden', sc.scrollLeft <= 6);
    btnR.classList.toggle('hidden', sc.scrollLeft >= overflow - 6);
  }

  _renderBattleTraitsBar(traits) {
    const traitList = (traits || []).filter((t) => t.count > 0).slice(0, 5);
    const sig = traitList.map((t) => `${t.id}:${t.count}:${t.active ? 1 : 0}`).join(',');
    if (sig === this.lastBattleTraitSig) return;
    this.lastBattleTraitSig = sig;
    if (traitList.length === 0) {
      this.el.battleTraitsBar.classList.add('hidden');
      this.el.battleTraitsBar.innerHTML = '';
      return;
    }
    this.el.battleTraitsBar.classList.remove('hidden');
    this.el.battleTraitsBar.innerHTML = `<div class="battle-traits-row">${traitList
      .map(
        (t) =>
          `<span class="trait-badge-compact ${t.active ? 'is-active' : 'is-pending'}" title="${escapeHtml(t.name)} (${t.count}/${t.nextThreshold})">
            <span class="trait-badge-ico">${getTraitIconSvg(t.id, 14)}</span>
            <span class="trait-badge-cnt">${t.count}/${t.nextThreshold}</span>
          </span>`
      )
      .join('')}</div>`;
  }

  _syncSkillBanners(banners) {
    if (!Array.isArray(banners) || banners.length === 0) return;
    for (const b of banners) {
      if (!b || !b.id || this.seenSkillBannerIds.has(b.id)) continue;
      this.seenSkillBannerIds.add(b.id);
      this.hideBattleTip();
      const hCfg = HEROES[b.heroId];
      const isHighTier = Boolean((hCfg?.cost || 1) >= 4);
      if (b.team === 'ally') this.actions.onHeroUltBurst?.(isHighTier);
      const themeCol = hCfg?.color || (b.team === 'enemy' ? '#fb7185' : '#22d3ee');
      const node = document.createElement('div');
      node.className = `skill-banner-item is-cutin ${b.team === 'enemy' ? 'is-enemy' : ''}`;
      node.style.borderLeftColor = themeCol;
      node.innerHTML = `
        <div class="cutin-avatar" style="border-color:${themeCol};">
          ${getHeroPortraitSvg(b.heroId, 38)}
        </div>
        <div class="skill-banner-text">
          <div class="cutin-hero-row">${b.team === 'enemy' ? '<span style="color:#fda4af;margin-right:3px;">[敌]</span>' : ''}${escapeHtml(b.heroName || '')}</div>
          <div class="skill-banner-skill" style="color:${themeCol};">【${escapeHtml(b.skillName || '终极技能')}】</div>
        </div>
      `;
      this.el.skillBannerStack.appendChild(node);
      while (this.el.skillBannerStack.children.length > 2) {
        this.el.skillBannerStack.firstChild.remove();
      }
      setTimeout(() => {
        node.style.opacity = '0';
        node.style.transition = 'opacity 0.25s ease';
        setTimeout(() => node.remove(), 260);
      }, 1550);
    }
  }

  // ==================== 弹窗系统 ====================

  openModal(kind, tab = null) {
    const defaultTabs = {
      tavern: 'shop',
      shop: 'resource',
      army: 'train',
      attack: 'campaign',
      guide: 'overview',
    };
    this.activeModal = { kind, tab: tab || defaultTabs[kind] || null };
    if (kind === 'settings') this._saveImportOpen = false;
    this.clearToasts();
    this.el.modalBackdrop.classList.remove('hidden');
    this.el.modalPanel?.classList.toggle('is-tavern-cyber', kind === 'tavern');
    document.body.classList.add('is-modal-open');
    this.syncRotateHint();
    this._syncToastPosition();
    this.actions.onUiTap();
    this.renderActiveModal();

    if (this.modalRefreshTimer) clearInterval(this.modalRefreshTimer);
    if (kind === 'army') {
      this._lastArmyQueueLen = (this.actions.getState()?.trainingQueue || []).length;
      this.modalRefreshTimer = setInterval(() => {
        if (!this.activeModal || this.activeModal.kind !== 'army' || this.activeModal.tab !== 'train') return;
        const st = this.actions.getState();
        const q = st?.trainingQueue || [];
        const prevLen = this._lastArmyQueueLen ?? 0;
        if (q.length === 0 && prevLen === 0) return;
        if (q.length !== prevLen) {
          this._lastArmyQueueLen = q.length;
          this.renderActiveModal(true);
          return;
        }
        // 队列数量未变时仅局部刷新倒计时，避免销毁按钮导致手机点不动或打断滑动
        const remEl = document.getElementById('army-queue-rem');
        if (remEl && q[0]) {
          remEl.textContent = `整备中(${Math.max(1, Math.ceil(q[0].remainingSec || 1))}秒 · 点可取消)：`;
        }
      }, 600);
    }
  }

  closeModal(silent = false) {
    if (!this.activeModal) return;
    this.activeModal = null;
    this.el.modalBackdrop.classList.add('hidden');
    this.el.modalPanel?.classList.remove('is-tavern-cyber');
    document.body.classList.toggle('is-modal-open', this.isModalOpen());
    this.syncRotateHint();
    this._syncToastPosition();
    if (this.modalRefreshTimer) {
      clearInterval(this.modalRefreshTimer);
      this.modalRefreshTimer = null;
    }
    if (!silent) this.actions.onUiTap();
    requestAnimationFrame(() => this.updateTutorial(this.actions.getState(), false, false));
  }

  isModalOpen() {
    return (
      Boolean(this.activeModal) ||
      !this.el.overlayBackdrop.classList.contains('hidden')
    );
  }

  renderActiveModal(preserveScroll = false) {
    if (!this.activeModal) return;
    const prevScroll = preserveScroll ? this.el.modalBody.scrollTop : 0;
    const state = this.actions.getState();
    const { kind, tab } = this.activeModal;

    this.el.modalTabs.classList.add('hidden');
    this.el.modalFooter.classList.add('hidden');
    this.el.modalFooter.innerHTML = '';

    if (kind === 'tavern') this._renderTavernModal(state, tab);
    else if (kind === 'shop') this._renderShopModal(state, tab);
    else if (kind === 'army') this._renderArmyModal(state, tab);
    else if (kind === 'attack') this._renderAttackModal(state, tab);
    else if (kind === 'quests') this._renderQuestsModal(state);
    else if (kind === 'settings') this._renderSettingsModal(state);
    else if (kind === 'leagues') this._renderLeaguesModal(state);
    else if (kind === 'guide') this._renderGuideModal(state, tab);

    this.el.modalBody.scrollTop = preserveScroll ? prevScroll : 0;
    if (!preserveScroll) {
      this.el.modalBody.classList.remove('tab-fade-in');
      void this.el.modalBody.offsetWidth;
      this.el.modalBody.classList.add('tab-fade-in');
    }
    requestAnimationFrame(() => this.updateTutorial(state, false, false));
  }

  _setModalHeader(title, iconName, tabs = null, activeTab = null) {
    this.el.modalTitle.textContent = title;
    this.el.modalTitleIcon.innerHTML = getIconSvg(iconName, 22);
    if (tabs && tabs.length) {
      this.el.modalTabs.classList.remove('hidden');
      this.el.modalTabs.innerHTML = tabs
        .map(
          (t) =>
            `<button type="button" class="modal-tab-btn ${t.id === activeTab ? 'is-active' : ''}" data-tab="${t.id}">${escapeHtml(t.label)}</button>`
        )
        .join('');
    } else {
      this.el.modalTabs.classList.add('hidden');
    }
  }

  // ---- 0. 英雄酒馆（20位金铲铲 S14 赛博之城英雄 · 5卡刷牌+锁店 + 20英雄图鉴） ----
  _renderTavernModal(state, tab = 'shop') {
    const activeTab = tab || 'shop';
    this._setModalHeader(
      '赛博英雄酒馆',
      'tavern',
      [
        { id: 'shop', label: '招募与编队' },
        { id: 'codex', label: '20英雄图鉴' },
      ],
      activeTab
    );
    if (activeTab === 'codex') {
      this._renderHeroCodexTab(state);
      return;
    }

    const squad = getSquadHeroes(state);
    const squadLimit = getHeroSquadLimit(state);
    const squadSet = new Set(state.heroSquad || []);
    const bench = state.heroBench || [];
    const traits = getActiveSquadTraits(state);
    const shop = state.shop || { offers: [], freeRerolls: 0, locked: false };
    const isLocked = Boolean(shop.locked);
    const rollCost = getShopRollCost(state);
    const curFilter = this.tavernRoleFilter || 'all';

    // 仅按需预加载当前酒馆中实际展示的英雄胸像（~45KB/张，绝不拉取未拥有动作表）
    const visibleHeroIds = new Set([
      ...bench.map((h) => h.heroId),
      ...(shop.offers || []).map((o) => o.heroId),
    ]);
    this.actions.onEnsureHeroPortraits?.(Array.from(visibleHeroIds));

    // 统计出战阵容四大职业分布，给出清晰直白的阵容诊断
    const roleCounts = { tank: 0, assassin: 0, marksman: 0, mage: 0 };
    for (const h of squad) {
      const rc = HEROES[h.heroId]?.roleClass || 'assassin';
      roleCounts[rc] = (roleCounts[rc] || 0) + 1;
    }
    const diagText =
      roleCounts.tank === 0
        ? '建议上阵 1 位【肉盾】站前排抗伤'
        : roleCounts.marksman + roleCounts.assassin === 0
          ? '前排已稳，再配【射手/突袭】输出更高'
          : `阵容均衡：盾${roleCounts.tank} · 袭${roleCounts.assassin} · 射${roleCounts.marksman} · 法${roleCounts.mage}`;

    // 1. 摘要 + 职业筛选条（全部 / 肉盾 / 突袭 / 射手 / 法师）
    const filterBtnsHtml = [
      { id: 'all', label: '全部职业' },
      ...ROLE_ORDER.map((rid) => ({ id: rid, label: ROLES[rid].name })),
    ]
      .map(
        (f) => `
        <button type="button" class="role-filter-btn ${curFilter === f.id ? 'is-active' : ''} ${f.id !== 'all' ? `role-${f.id}` : ''}" data-action="filterRole" data-role="${f.id}">
          ${f.id !== 'all' ? getRoleIconSvg(f.id, 13) : ''}
          <span>${f.label}</span>
        </button>
      `
      )
      .join('');

    const summaryHtml = `
      <div class="tavern-compact-head">
        <div class="tavern-top-row">
          <div class="tavern-summary-left">
            <span class="tavern-squad-stat">出战 <b>${squad.length}/${squadLimit}</b> · 备战 ${bench.length}/${BENCH_MAX_SIZE}</span>
            <span class="tavern-diag-pill">${escapeHtml(diagText)}</span>
          </div>
          <div class="tavern-res-nums">
            <span class="tavern-res-gold">${getIconSvg('gold', 13)} 金币 ${formatCompact(state.gold)}</span>
            <span class="tavern-res-chip">${getIconSvg('chip', 13)} 芯片 ${formatCompact(state.chips || 0)}</span>
          </div>
        </div>
        <div class="role-filter-strip">
          <span class="role-filter-label">筛选编队/大厅：</span>
          ${filterBtnsHtml}
        </div>
      </div>
    `;

    // 2. 激活羁绊条
    const traitsHtml = traits.length
      ? `<div class="traits-strip">${traits
          .map(
            (t) => `
            <button type="button" class="trait-badge-btn ${t.active ? 'is-active' : ''} ${this.selectedTraitDetailId === t.id ? 'is-selected' : ''}" data-action="toggleTraitTip" data-trait="${t.id}">
              ${getTraitIconSvg(t.id, 14)}
              <span>${escapeHtml(t.name)}</span>
              <span>${t.count}/${t.nextThreshold}</span>
            </button>
          `
          )
          .join('')}</div>`
      : `<div style="font-size:11px;color:#6b4e31;margin-bottom:6px;">上阵同羁绊英雄即可激活羁绊特效（街头恶魔、源计划、幻灵战队等）</div>`;

    let traitTipHtml = '';
    if (this.selectedTraitDetailId && TRAITS[this.selectedTraitDetailId]) {
      const td = TRAITS[this.selectedTraitDetailId];
      const tiersHtml = (td.tiers || [])
        .map((x) => `<span class="trait-tier-line"><b>[${x.label}人]</b> ${escapeHtml(x.effectDesc)}</span>`)
        .join('');
      traitTipHtml = `
        <div class="trait-tooltip-box">
          <div class="trait-tip-head">${getTraitIconSvg(td.id, 14)} <b style="color:#fbbf24;">${escapeHtml(td.name)}</b></div>
          <div class="trait-tip-tiers">${tiersHtml || escapeHtml(td.desc)}</div>
        </div>
      `;
    }

    // 3. 我的英雄网格（按职业过滤，已上阵排前面）
    const sortedBench = [...bench]
      .filter((h) => curFilter === 'all' || HEROES[h.heroId]?.roleClass === curFilter)
      .sort((a, b) => {
        const aIn = squadSet.has(a.uid) ? 0 : 1;
        const bIn = squadSet.has(b.uid) ? 0 : 1;
        if (aIn !== bIn) return aIn - bIn;
        if (b.star !== a.star) return b.star - a.star;
        return (HEROES[b.heroId]?.cost || 1) - (HEROES[a.heroId]?.cost || 1);
      });

    const benchCardsHtml = sortedBench.length
      ? sortedBench
          .map((h) => {
            const cfg = HEROES[h.heroId];
            if (!cfg) return '';
            const inSquad = squadSet.has(h.uid);
            const sellVal = getHeroSellValue(h);
            return `
              <div class="hero-unit-card cost-${cfg.cost} ${inSquad ? 'in-squad' : ''}">
                <div class="hero-unit-top">
                  <span class="hero-top-left">${getRoleBadgeHtml(cfg.roleClass, true)}<span class="hero-unit-stars">${starString(h.star)}</span></span>
                  ${inSquad ? '<span class="hero-squad-flag">出战</span>' : '<span class="hero-bench-flag">备战</span>'}
                </div>
                <div class="hero-unit-portrait">
                  ${getHeroPortraitSvg(h.heroId, 68)}
                </div>
                <div class="hero-unit-name">${escapeHtml(cfg.name)}</div>
                <div class="hero-unit-btns">
                  <button type="button" class="btn-mini-deploy ${inSquad ? 'is-on' : ''}" data-action="toggleSquad" data-uid="${h.uid}">
                    ${inSquad ? '下阵' : '上阵'}
                  </button>
                  <button type="button" class="btn-mini-sell" data-action="sellHero" data-uid="${h.uid}" title="出售返还 ${sellVal.gold} 金币">
                    售${sellVal.gold}
                  </button>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div style="grid-column:1/-1;text-align:center;padding:12px 8px;color:#785a3a;font-size:12px;">当前职业暂无英雄，可在右侧大厅招募或切回「全部职业」</div>`;

    // 4. 英雄招募大厅 5 卡刷牌商店
    const hackedBanner = '';

    const offersHtml = (shop.offers || [])
      .map((offer, idx) => {
        const cfg = HEROES[offer.heroId];
        if (!cfg) return '';
        const dimByFilter = curFilter !== 'all' && cfg.roleClass !== curFilter;
        const meta = COST_META[cfg.cost] || COST_META[1];
        const lv1 = cfg.stars?.[0] || { hp: 400, dps: 40 };
        const own1Count = bench.filter((h) => h.heroId === offer.heroId && h.star === 1).length;
        const own2Count = bench.filter((h) => h.heroId === offer.heroId && h.star === 2).length;
        const willMerge2 = !offer.purchased && own1Count >= 2;
        const willMerge3 = !offer.purchased && own1Count >= 2 && own2Count >= 2;
        const willMerge = willMerge2 || willMerge3;
        const canAfford = (state.gold || 0) >= offer.costGold && (state.chips || 0) >= (offer.costChips || 0);
        const isDiscount = offer.originalCostGold > offer.costGold;
        const traitTags = (cfg.traits || [])
          .map((tid) => `<span class="offer-trait-tag">${getTraitIconSvg(tid, 11)} ${escapeHtml(TRAITS[tid]?.name || tid)}</span>`)
          .join('');
        const pairBadge = willMerge3
          ? '<span class="merge-hint-tag is-tier3">👑 再买直冲3★!</span>'
          : willMerge2
            ? '<span class="merge-hint-tag is-hot">⚡ 再买即升2★!</span>'
            : own1Count === 1 && !offer.purchased
              ? '<span class="own-pair-tag">已有 1/3</span>'
              : '';

        return `
          <div class="shop-offer-card cost-${cfg.cost} ${offer.purchased ? 'is-sold' : ''} ${isDiscount ? 'is-discount' : ''} ${willMerge ? 'is-merge-glow' : ''} ${dimByFilter ? 'is-role-dim' : ''}">
            <div class="offer-portrait-box">${getHeroPortraitSvg(offer.heroId, 68)}</div>
            <div class="offer-info">
              <div class="offer-head">
                <span class="offer-name">${escapeHtml(cfg.name)}</span>
                ${getRoleBadgeHtml(cfg.roleClass, true)}
                ${pairBadge}
                <span class="cost-pill cost-pill-${cfg.cost}" style="color:${meta.color};border-color:${meta.color}88;">${cfg.cost}费</span>
              </div>
              <div class="offer-traits">
                ${traitTags}
              </div>
              <div class="offer-stats-row">
                <span class="offer-stat-mini">血${lv1.hp} · 攻${lv1.dps} · 距${cfg.range}</span>
              </div>
              <div class="offer-skill"><b class="offer-skill-name">${escapeHtml(cfg.skillName)}</b>：${escapeHtml(cfg.skillDesc)}</div>
            </div>
            ${
              offer.purchased
                ? `<button type="button" class="game-btn btn-slate btn-xs is-disabled" disabled>已招募</button>`
                : `<button type="button" class="game-btn btn-green btn-sm ${canAfford ? '' : 'is-disabled'}" data-action="buyHero" data-idx="${idx}">
                     ${getIconSvg('gold', 13)} ${offer.costGold}
                     ${isDiscount ? `<span style="text-decoration:line-through;opacity:0.65;font-size:10px;">${offer.originalCostGold}</span>` : ''}
                   </button>`
            }
          </div>
        `;
      })
      .join('');

    this.el.modalBody.innerHTML = `
      ${summaryHtml}
      <div class="tavern-dual-layout">
        <div class="tavern-col-left">
          <div class="tavern-section-title">
            <span>羁绊加成 · 点选查看</span>
            <span class="tavern-sec-sub">凑齐同羁绊激活特效</span>
          </div>
          ${traitsHtml}
          ${traitTipHtml}
          <div class="tavern-section-title">
            <span>我的英雄编队</span>
            <span class="tavern-sec-sub">升级大本营扩编</span>
          </div>
          <div class="bench-grid">${benchCardsHtml}</div>
        </div>
        <div class="tavern-col-right shop-offers-section ${isLocked ? 'is-shop-locked' : ''}">
          ${hackedBanner}
          <div class="tavern-section-title" style="margin-bottom:4px;">
            <span>招募大厅 · 5选1${isLocked ? ' <b class="shop-locked-pill">已锁定</b>' : ''}</span>
            <span class="tavern-sec-sub">3张同英雄自动升星</span>
          </div>
          <div class="shop-offers-list">${offersHtml}</div>
        </div>
      </div>
    `;

    this.el.modalFooter.classList.remove('hidden');
    const lockFooterBtn = `<button type="button" class="game-btn ${isLocked ? 'btn-amber' : 'btn-blue'} btn-sm btn-tavern-lock" data-action="toggleShopLock" title="${isLocked ? '点击解锁商店刷新' : '锁定商店防止误刷心仪高费卡'}">${isLocked ? '🔒 解锁商店' : '🔓 锁定商店'}</button>`;
    if (rollCost.freeRerolls > 0) {
      this.el.modalFooter.innerHTML = `
        ${lockFooterBtn}
        <div class="tavern-roll-group">
          <span class="tavern-roll-free">免费刷新剩余 <b>${rollCost.freeRerolls}</b> 次</span>
          <button type="button" class="game-btn btn-amber btn-sm btn-tavern-roll ${isLocked ? 'is-disabled' : ''}" data-action="rollShop" data-chip="0">
            ${getIconSvg('reroll', 14)} ${isLocked ? '商店已锁定' : '免费刷新卡池'}
          </button>
        </div>
      `;
    } else {
      const canGold = !isLocked && (state.gold || 0) >= rollCost.costGold;
      const canChip = !isLocked && (state.chips || 0) >= rollCost.costChips;
      this.el.modalFooter.innerHTML = `
        ${lockFooterBtn}
        <div class="tavern-roll-group" style="flex:1;">
          <button type="button" class="game-btn btn-amber btn-sm ${canGold ? '' : 'is-disabled'}" style="flex:1;" data-action="rollShop" data-chip="0">
            ${getIconSvg('reroll', 14)} 金币刷牌 (${rollCost.costGold})
          </button>
          <button type="button" class="game-btn btn-green btn-sm ${canChip ? '' : 'is-disabled'}" style="flex:1;" data-action="rollShop" data-chip="1">
            ${getIconSvg('chip', 14)} 芯片刷牌 (${rollCost.costChips})
          </button>
        </div>
      `;
    }
  }

  _renderHeroCodexTab(state) {
    const codex = state.heroCodex || {};
    const ownedMap = { ...codex };
    for (const h of state.heroBench || []) {
      if (HEROES[h.heroId]) ownedMap[h.heroId] = Math.max(ownedMap[h.heroId] || 0, h.star || 1);
    }
    const unlockedCount = HERO_ORDER.filter((hid) => (ownedMap[hid] || 0) > 0).length;
    const costFilter = this.codexCostFilter || 'all';
    const traitFilter = this.codexTraitFilter || 'all';

    const filteredIds = HERO_ORDER.filter((hid) => {
      const cfg = HEROES[hid];
      if (!cfg) return false;
      if (costFilter !== 'all' && String(cfg.cost) !== String(costFilter)) return false;
      if (traitFilter !== 'all' && !(cfg.traits || []).includes(traitFilter)) return false;
      return true;
    });

    // 仅按需拉取当前筛出的 512x512 胸像 WebP
    this.actions.onEnsureHeroPortraits?.(filteredIds);

    const costBtns = [
      { id: 'all', label: '全部费用' },
      { id: '1', label: '1费' },
      { id: '2', label: '2费' },
      { id: '3', label: '3费' },
      { id: '4', label: '4费' },
      { id: '5', label: '5费' },
    ]
      .map(
        (c) =>
          `<button type="button" class="codex-filter-chip ${String(costFilter) === c.id ? 'is-active' : ''} ${c.id !== 'all' ? `cost-chip-${c.id}` : ''}" data-action="filterCodexCost" data-cost="${c.id}">${c.label}</button>`
      )
      .join('');

    const traitBtns = [
      { id: 'all', label: '全部羁绊' },
      ...TRAIT_ORDER.map((tid) => ({ id: tid, label: TRAITS[tid]?.name || tid })),
    ]
      .map(
        (t) =>
          `<button type="button" class="codex-trait-chip ${traitFilter === t.id ? 'is-active' : ''}" data-action="filterCodexTrait" data-trait="${t.id}">
            ${t.id !== 'all' ? getTraitIconSvg(t.id, 12) : ''}<span>${escapeHtml(t.label)}</span>
          </button>`
      )
      .join('');

    const cardsHtml = filteredIds.length
      ? filteredIds
          .map((hid) => {
            const cfg = HEROES[hid];
            const bestStar = ownedMap[hid] || 0;
            const isUnlocked = bestStar > 0;
            const traitTags = (cfg.traits || [])
              .map((tid) => `<span class="codex-mini-trait">${getTraitIconSvg(tid, 10)}${escapeHtml(TRAITS[tid]?.name || tid)}</span>`)
              .join('');
            return `
              <button type="button" class="codex-hero-card cost-${cfg.cost} ${isUnlocked ? 'is-unlocked' : 'is-locked'}" data-action="inspectCodexHero" data-hero="${hid}">
                <div class="codex-card-top">
                  <span class="codex-cost-tag">${cfg.cost}费</span>
                  ${getRoleBadgeHtml(cfg.roleClass, true)}
                  ${isUnlocked ? `<span class="codex-star-tag">${starString(bestStar)}</span>` : `<span class="codex-unowned-tag">未招募</span>`}
                </div>
                <div class="codex-portrait-box">${getHeroPortraitSvg(hid, 74)}</div>
                <div class="codex-hero-name">${escapeHtml(cfg.name)}</div>
                <div class="codex-traits-row">${traitTags}</div>
              </button>
            `;
          })
          .join('')
      : `<div style="grid-column:1/-1;text-align:center;padding:18px;color:#64748b;font-size:12px;">该筛选条件下暂无英雄，可切回「全部」查看全部 20 位赛博英雄</div>`;

    this.el.modalBody.innerHTML = `
      <div class="codex-header-bar">
        <div class="codex-progress-title">赛博之城全英雄图鉴 · 已点亮 <b>${unlockedCount} / ${HERO_ORDER.length}</b> 位</div>
        <div class="codex-progress-sub">点击任一英雄卡片可查看专属大招、3 档星级属性与羁绊详情</div>
      </div>
      <div class="codex-filter-row">${costBtns}<span class="codex-inline-progress">已点亮 <b>${unlockedCount}/${HERO_ORDER.length}</b></span></div>
      <div class="codex-trait-row">${traitBtns}</div>
      <div class="codex-hero-grid">${cardsHtml}</div>
    `;
  }

  showHeroDetailOverlay(heroId, bestStar = 0) {
    const cfg = HEROES[heroId];
    if (!cfg) return;
    this.actions.onEnsureHeroPortraits?.([heroId]);
    const meta = COST_META[cfg.cost] || COST_META[1];
    const quotes = HERO_INTERACT_LINES[heroId] || [];
    const traitsHtml = (cfg.traits || [])
      .map((tid) => {
        const td = TRAITS[tid];
        if (!td) return '';
        return `
          <div class="codex-detail-trait">
            <div class="codex-detail-trait-head">${getTraitIconSvg(tid, 15)} <b>${escapeHtml(td.name)}</b> <span class="codex-trait-thresh">（${td.thresholds.join('/')}人激活）</span></div>
            <div class="codex-detail-trait-desc">${escapeHtml(td.desc)}</div>
          </div>
        `;
      })
      .join('');

    const starsRows = (cfg.stars || [])
      .map(
        (s) => `
        <tr class="${bestStar === s.star ? 'is-best-star' : ''}">
          <td class="star-gold-cell"><b>${starString(s.star)}</b></td>
          <td>${s.hp}</td>
          <td>${s.dps}</td>
          <td>${s.skillPower}</td>
          <td>${s.shield > 0 ? s.shield : '-'}</td>
        </tr>
      `
      )
      .join('');

    this.el.overlayCard.classList.remove('is-naming-stele');
    this.el.overlayCard.innerHTML = `
      <div class="codex-detail-card cost-${cfg.cost}">
        <button type="button" class="codex-detail-x" id="btn-codex-detail-x" aria-label="关闭详情">✕</button>
        <div class="codex-detail-head">
          <div class="codex-detail-avatar">${getHeroPortraitSvg(heroId, 96)}</div>
          <div class="codex-detail-meta">
            <div class="codex-detail-name-row">
              <h3>${escapeHtml(cfg.name)}</h3>
              <span class="cost-pill" style="color:${meta.color};border-color:${meta.color}66;">${cfg.cost}费</span>
              ${getRoleBadgeHtml(cfg.roleClass, false)}
            </div>
            <div class="codex-detail-sub">${escapeHtml(cfg.role || cfg.title || '')} · 射程 ${cfg.range} · 蓝条 ${cfg.startMana}/${cfg.maxMana} · ${bestStar > 0 ? `已达 <span class="star-gold-inline">${starString(bestStar)}</span>` : '尚未招募'}</div>
            ${quotes[0] ? `<div class="codex-detail-quote">“${escapeHtml(quotes[0])}”</div>` : ''}
          </div>
        </div>
        <div class="codex-detail-skill">
          <div class="codex-detail-skill-title">专属大招 · ${escapeHtml(cfg.skillName)}</div>
          <div class="codex-detail-skill-desc">${escapeHtml(cfg.skillDesc)}</div>
        </div>
        <table class="codex-star-table">
          <thead><tr><th>星级</th><th>生命值</th><th>秒伤</th><th>大招威力</th><th>护盾</th></tr></thead>
          <tbody>${starsRows}</tbody>
        </table>
        <div class="codex-detail-traits">${traitsHtml}</div>
        <div class="result-actions" style="margin-top:10px;">
          <button type="button" class="game-btn btn-amber" id="btn-codex-detail-close" style="min-width:140px;">返回图鉴</button>
        </div>
      </div>
    `;
    this.el.overlayBackdrop.classList.remove('hidden');
    document.body.classList.add('is-modal-open');
    this.el.overlayBackdrop.onclick = (e) => {
      if (e.target === this.el.overlayBackdrop) {
        this.actions.onUiTap?.();
        this.hideOverlay();
      }
    };
    const closeDetail = () => {
      this.actions.onUiTap?.();
      this.hideOverlay();
    };
    document.getElementById('btn-codex-detail-close')?.addEventListener('click', closeDetail);
    document.getElementById('btn-codex-detail-x')?.addEventListener('click', closeDetail);
  }

  // ---- 1. 建造商店 ----
  _renderShopModal(state, tab) {
    const activeTab = tab || 'resource';
    this._setModalHeader(
      '部落建造商店',
      'shop',
      [
        { id: 'resource', label: '资源' },
        { id: 'army', label: '军事' },
        { id: 'defense', label: '防御' },
        { id: 'wall', label: '赛博城墙' },
      ],
      activeTab
    );

    const thLevel = getTHLevel(state);
    const freeBuilders = Math.max(0, (state.builders || 1) - getBusyBuilders(state));

    const items = Object.values(BUILDINGS).filter((cfg) => {
      if (cfg.id === 'townhall') return false;
      if (activeTab === 'wall') return cfg.id === 'wall';
      if (activeTab === 'defense') return cfg.category === 'defense' && cfg.id !== 'wall';
      return cfg.category === activeTab;
    });

    const summaryHtml = `
      <div class="section-summary-bar">
        <div class="summary-strong-txt">
          ${thLevel}级大本营 · 空闲工人 <b>${freeBuilders}/${state.builders || 1}</b>
        </div>
        <div class="summary-hint-txt">点建造预览落位</div>
      </div>
    `;

    const cardsHtml = items
      .map((cfg) => {
        const curCount = getBuildingCount(state, cfg.id);
        const maxCount = cfg.maxCountByTH?.[thLevel - 1] ?? 0;
        const unlockIdx = (cfg.maxCountByTH || []).findIndex((c) => c > 0);
        const unlockTH = unlockIdx >= 0 ? unlockIdx + 1 : 1;
        const isLocked = maxCount <= 0;
        const isMaxed = !isLocked && curCount >= maxCount;
        const lv1 = cfg.levels[0];
        const cost = getNextBuildCost(cfg.id, state);
        const costGold = cost.costGold || 0;
        const costElixir = cost.costElixir || 0;
        const useElixir = costElixir > 0 && costGold === 0;
        const priceVal = useElixir ? costElixir : costGold;
        const canAfford = (state.gold || 0) >= costGold && (state.elixir || 0) >= costElixir;
        const canBuild = !isLocked && !isMaxed && canAfford && (cfg.id === 'wall' || freeBuilders > 0);

        let btnHtml = '';
        if (isLocked) {
          btnHtml = `<button type="button" class="game-btn btn-slate btn-sm is-disabled" disabled>${unlockTH}级大本营解锁</button>`;
        } else if (isMaxed) {
          btnHtml = `<button type="button" class="game-btn btn-slate btn-sm is-disabled" disabled>已达上限</button>`;
        } else {
          const btnLabel = cfg.id === 'wall' ? '铺设城墙' : '建造';
          btnHtml = `<button type="button" class="game-btn btn-green btn-sm ${canBuild ? '' : 'is-disabled'}" data-action="startBuild" data-type="${cfg.id}">${btnLabel}</button>`;
        }

        return `
          <div class="p-card ${isLocked ? 'is-locked' : ''} ${isMaxed ? 'is-maxed' : ''}">
            <div class="p-card-row">
              <div class="item-thumb">
                ${getBuildingIconSvg(cfg.id, 38)}
              </div>
              <div class="item-meta">
                <div class="item-title-row">
                  <div style="display:flex;align-items:center;gap:5px;min-width:0;">
                    <span class="item-title">${escapeHtml(cfg.name)}</span>
                    <span class="item-size-pill">${cfg.size}×${cfg.size}</span>
                  </div>
                  <span class="item-count-tag">${curCount}/${maxCount}</span>
                </div>
                <div class="item-desc">${escapeHtml(cfg.desc || '')}</div>
              </div>
            </div>
            <div class="item-actions-row">
              <div>
                <span class="price-tag ${canAfford ? '' : 'cant-afford'}">
                  ${getIconSvg(useElixir ? 'elixir' : 'gold', 14)} ${formatNum(priceVal)}
                </span>
                <span class="time-tag"> · ${formatDuration(lv1.buildTimeSec)}</span>
              </div>
              ${btnHtml}
            </div>
          </div>
        `;
      })
      .join('');

    this.el.modalBody.innerHTML = `${summaryHtml}<div class="card-list">${cardsHtml}</div>`;
  }

  // ---- 2. 部落兵营与科技研究所 ----
  _renderArmyModal(state, tab) {
    const activeTab = tab || 'train';
    this._setModalHeader(
      '部落兵营与研究所',
      'barracks',
      [
        { id: 'train', label: '兵种训练' },
        { id: 'research', label: '科技升级' },
      ],
      activeTab
    );

    const thLevel = getTHLevel(state);
    const armyCap = getArmyCapacity(state);
    const armyUsed = getArmyUsed(state);
    const totalUsed = getTotalArmyUsed(state);
    const queuedPop = Math.max(0, totalUsed - armyUsed);
    const spellCap = getSpellCapacity(state);
    const spellUsed = getSpellUsed(state);
    const armyPct = Math.min(100, Math.round((totalUsed / Math.max(1, armyCap)) * 100));
    const spellPct = Math.min(100, Math.round((spellUsed / Math.max(1, spellCap)) * 100));

    const capHeader = `
      <div class="section-summary-bar">
        <div class="cap-progress-col">
          <div class="cap-label-row">
            <span>部队人口</span>
            <span>${armyCap > 0 ? `${armyUsed}${queuedPop > 0 ? `(+${queuedPop})` : ''} / ${armyCap}` : `${armyUsed}兵（待建兵营）`}</span>
          </div>
          <div class="cap-track"><div class="cap-fill" style="width:${armyPct}%"></div></div>
        </div>
        <div class="cap-progress-col">
          <div class="cap-label-row">
            <span>法术槽位</span>
            <span>${spellUsed} / ${spellCap}</span>
          </div>
          <div class="cap-track"><div class="cap-fill is-spell" style="width:${spellPct}%"></div></div>
        </div>
      </div>
    `;

    if (activeTab === 'train') {
      const queue = state.trainingQueue || [];
      this._lastArmyQueueLen = queue.length;
      let queueHtml = '';
      if (queue.length > 0) {
        const first = queue[0];
        const rem = Math.max(1, Math.ceil(first.remainingSec || 1));
        const grouped = new Map();
        queue.forEach((q, idx) => {
          const entry = grouped.get(q.troopId) || { count: 0, lastIdx: idx };
          entry.count += 1;
          entry.lastIdx = idx;
          grouped.set(q.troopId, entry);
        });
        const chips = [...grouped.entries()]
          .map(
            ([tid, info]) =>
              `<button type="button" class="queue-chip" data-action="cancelTrain" data-qidx="${info.lastIdx}" title="点击取消1名并退回能源">${escapeHtml(TROOPS[tid]?.name || tid)} ×${info.count} ✕</button>`
          )
          .join('');
        queueHtml = `<div class="queue-strip"><span id="army-queue-rem">整备中(${rem}秒 · 点可取消)：</span>${chips}</div>`;
      }

      const quickBar = `
        <div class="army-quick-bar">
          <div class="summary-hint-txt">配合英雄出击，一键补满均衡编队</div>
          <button type="button" class="game-btn btn-amber btn-sm ${totalUsed >= armyCap ? 'is-disabled' : ''}" data-action="quickTrain">
            一键补满编队
          </button>
        </div>
      `;

      const troopCards = Object.values(TROOPS)
        .map((t) => {
          const locked = thLevel < (t.unlockTH || 1);
          const curLv = (state.troopLevels && state.troopLevels[t.id]) || 1;
          const lvCfg = getTroopLevelConfig(t.id, curLv);
          const ownCount = (state.army && state.army[t.id]) || 0;
          const canOne = !locked && totalUsed + t.housing <= armyCap && (state.elixir || 0) >= t.trainCostElixir;
          const canFive = !locked && totalUsed + t.housing * 5 <= armyCap && (state.elixir || 0) >= t.trainCostElixir * 5;

          const prefMap = { defense: '优先拆塔', resource: '抢矿双倍', wall: '专炸城墙', any: '全面进攻' };
          const prefTag = prefMap[t.preferredTarget] || '全面进攻';
          return `
            <div class="p-card ${locked ? 'is-locked' : ''}">
              <div class="p-card-row">
                <div class="item-thumb">
                  ${getTroopIconSvg(t.id, 52)}
                  <span class="item-thumb-badge">${curLv}级</span>
                </div>
                <div class="item-meta">
                  <div class="item-title-row">
                    <span class="item-title">${escapeHtml(t.name)}</span>
                    ${getRoleBadgeHtml(t.roleClass, true)}
                    <span class="item-count-tag">现役 ${ownCount}</span>
                  </div>
                  <div class="item-stats-line">
                    <span class="pref-tag">${prefTag}</span>
                    <span>人口 ${t.housing}</span>
                    <span>血量 ${lvCfg?.hp || 0}</span>
                    <span>秒伤 ${lvCfg?.dps || 0}</span>
                  </div>
                  <div class="item-desc">${escapeHtml(t.desc || '')}</div>
                </div>
              </div>
              <div class="item-actions-row">
                <span class="price-tag ${(state.elixir || 0) >= t.trainCostElixir ? '' : 'cant-afford'}">
                  ${getIconSvg('elixir', 14)} ${t.trainCostElixir} · ${t.trainTimeSec}秒
                </span>
                ${
                  locked
                    ? `<button type="button" class="game-btn btn-slate btn-xs is-disabled" disabled>${t.unlockTH}级大本营解锁</button>`
                    : `<div style="display:flex;gap:6px;">
                         <button type="button" class="game-btn btn-amber btn-xs ${canOne ? '' : 'is-disabled'}" data-action="trainTroop" data-troop="${t.id}" data-count="1">+1</button>
                         <button type="button" class="game-btn btn-green btn-xs ${canFive ? '' : 'is-disabled'}" data-action="trainTroop" data-troop="${t.id}" data-count="5">+5</button>
                       </div>`
                }
              </div>
            </div>
          `;
        })
        .join('');

      const spellCards = Object.values(SPELLS)
        .map((sp) => {
          const locked = thLevel < (sp.unlockTH || 2);
          const ownCount = (state.spells && state.spells[sp.id]) || 0;
          const canBrew = !locked && spellUsed < spellCap && (state.elixir || 0) >= sp.costElixir;
          return `
            <div class="p-card ${locked ? 'is-locked' : ''}">
              <div class="p-card-row">
                <div class="item-thumb">${getSpellIconSvg(sp.id, 40)}</div>
                <div class="item-meta">
                  <div class="item-title-row">
                    <span class="item-title">${escapeHtml(sp.name)}</span>
                    <span class="item-count-tag">库存 ${ownCount}</span>
                  </div>
                  <div class="item-desc">${escapeHtml(sp.desc || '')}</div>
                </div>
              </div>
              <div class="item-actions-row">
                <span class="price-tag ${(state.elixir || 0) >= sp.costElixir ? '' : 'cant-afford'}">
                  ${getIconSvg('elixir', 14)} ${formatNum(sp.costElixir)} · 持续 ${sp.durationSec}秒
                </span>
                ${
                  locked
                    ? `<button type="button" class="game-btn btn-slate btn-xs is-disabled" disabled>${sp.unlockTH}级大本营解锁</button>`
                    : `<button type="button" class="game-btn btn-amber btn-xs ${canBrew ? '' : 'is-disabled'}" data-action="brewSpell" data-spell="${sp.id}">配制 +1</button>`
                }
              </div>
            </div>
          `;
        })
        .join('');

      this.el.modalBody.innerHTML = `
        ${capHeader}
        ${queueHtml}
        ${quickBar}
        <div class="card-list">${troopCards}</div>
        <div class="spell-section-title">部落法术（战场任意位置投放）</div>
        <div class="card-list">${spellCards}</div>
      `;
    } else {
      const builtLab = (state.buildings || []).find((b) => b.type === 'lab' && b.status !== 'building');
      const maxAllowedByLab = builtLab ? Math.min(5, builtLab.level + 2) : 2;
      const labName = BUILDINGS.lab?.name || '奥术科技所';
      const labTip = !builtLab
        ? `
          <div class="army-check-banner">
            <span>1→2级可直接强化训练；3级以上需建「${escapeHtml(labName)}」</span>
            <button type="button" class="game-btn btn-green btn-xs" data-action="gotoShopArmy">去建造</button>
          </div>
        `
        : `<div class="army-check-banner"><span>消耗圣水永久提升部落士兵战力</span><span>${escapeHtml(labName)} ${builtLab.level}级</span></div>`;

      const researchCards = Object.values(TROOPS)
        .map((t) => {
          const locked = thLevel < (t.unlockTH || 1);
          const curLv = (state.troopLevels && state.troopLevels[t.id]) || 1;
          const curCfg = getTroopLevelConfig(t.id, curLv);
          const nextCfg = t.levels.find((l) => l.level === curLv + 1) || null;
          const labBlocked = Boolean(nextCfg) && curLv + 1 > maxAllowedByLab;
          const costElixir = nextCfg ? nextCfg.upgradeCostElixir || 0 : 0;
          const canUpgrade = !locked && !labBlocked && Boolean(nextCfg) && (state.elixir || 0) >= costElixir;

          const statsCompare = nextCfg
            ? `<span>生命 ${curCfg.hp} <span class="stat-up">→ ${nextCfg.hp}</span></span>
               <span>秒伤 ${curCfg.dps} <span class="stat-up">→ ${nextCfg.dps}</span></span>`
            : `<span>生命 ${curCfg.hp}</span><span>秒伤 ${curCfg.dps}</span><span class="stat-up">已达满级</span>`;

          let actionBtn = '';
          if (locked) {
            actionBtn = `<button type="button" class="game-btn btn-slate btn-xs is-disabled" disabled>${t.unlockTH}级大本营解锁</button>`;
          } else if (!nextCfg) {
            actionBtn = `<button type="button" class="game-btn btn-slate btn-xs is-disabled" disabled>已满级</button>`;
          } else if (labBlocked) {
            actionBtn = `<button type="button" class="game-btn btn-amber btn-xs is-disabled" data-action="upgradeTroop" data-troop="${t.id}">${builtLab ? `需${curLv - 1}级实验室` : '需建实验室'}</button>`;
          } else {
            actionBtn = `<button type="button" class="game-btn btn-amber btn-xs ${canUpgrade ? '' : 'is-disabled'}" data-action="upgradeTroop" data-troop="${t.id}">升级兵种</button>`;
          }

          return `
            <div class="p-card ${locked ? 'is-locked' : ''}">
              <div class="p-card-row">
                <div class="item-thumb">
                  ${getTroopIconSvg(t.id, 44)}
                  <span class="item-thumb-badge">${curLv}级</span>
                </div>
                <div class="item-meta">
                  <div class="item-title-row">
                    <span class="item-title">${escapeHtml(t.name)}</span>
                    <span class="item-count-tag">${nextCfg ? `下一级 ${curLv + 1}级` : '满级'}</span>
                  </div>
                  <div class="item-stats-line">${statsCompare}</div>
                </div>
              </div>
              <div class="item-actions-row">
                <span class="price-tag ${(state.elixir || 0) >= costElixir ? '' : 'cant-afford'}">
                  ${nextCfg ? `${getIconSvg('elixir', 14)} ${formatNum(costElixir)}` : '已改造至极限'}
                </span>
                ${actionBtn}
              </div>
            </div>
          `;
        })
        .join('');

      this.el.modalBody.innerHTML = `${capHeader}${labTip}<div class="card-list">${researchCards}</div>`;
    }
  }

  // ---- 3. 出征大厅（动态标题：打怪闯关 / 随机掠夺 / 家园守城） ----
  _renderAttackModal(state, tab) {
    const activeTab = tab === 'raid' || tab === 'defense' ? tab : 'campaign';
    const modalTitles = {
      campaign: '部落出征大厅 · 打怪闯关',
      raid: '随机掠夺 · 寻觅肥羊',
      defense: '家园守城 · 英雄驻防保卫战',
    };
    this._setModalHeader(
      modalTitles[activeTab],
      'swords',
      [
        { id: 'campaign', label: '打怪闯关' },
        { id: 'raid', label: '随机掠夺' },
        { id: 'defense', label: '家园守城' },
      ],
      activeTab
    );

    const armyUsed = getArmyUsed(state);
    const armyCap = getArmyCapacity(state);
    const squad = getSquadHeroes(state);
    const hasForces = squad.length > 0 || Object.values(state.army || {}).some((n) => n > 0);
    const armyLow = armyCap > 0 && armyUsed < armyCap * 0.8;
    const fillEst = armyLow ? estimateInstantFillArmyCost(state) : null;
    const fillBtnLabel = fillEst && fillEst.canFill
      ? `⚡ 一键补满 (${formatNum(fillEst.totalCost)}圣水)`
      : '⚡ 一键补满常规兵';

    const squadMiniAvatars = squad
      .slice(0, 6)
      .map(
        (h) =>
          `<span class="banner-hero-dot cost-${HEROES[h.heroId]?.cost || 1}">${getHeroPortraitSvg(h.heroId, 24)}</span>`
      )
      .join('');

    const forcesBanner = hasForces
      ? `
        <div class="army-check-banner ${armyLow ? 'is-low-army' : ''}">
          <div class="banner-forces-left">
            <div class="banner-hero-row">${squadMiniAvatars}</div>
            <span><b>${squad.length}</b> 英雄 · <b class="${armyLow ? 'low-army-num' : ''}">${armyUsed}/${armyCap}</b> 兵力${armyLow ? ' <em class="low-army-tag">兵力不足!</em>' : ''}</span>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            ${armyLow ? `<button type="button" class="game-btn btn-amber btn-xs" data-action="instantFillArmy">${fillBtnLabel}</button>` : ''}
            <button type="button" class="game-btn btn-amber btn-xs" data-action="gotoTavern">换英雄</button>
            <button type="button" class="game-btn btn-green btn-xs" data-action="gotoArmy">补兵</button>
          </div>
        </div>
      `
      : `
        <div class="army-check-banner is-empty">
          <span>暂无出战部队，请先招募英雄或训练士兵！</span>
          <button type="button" class="game-btn btn-green btn-xs" data-action="gotoArmy">去整备</button>
        </div>
      `;

    const showCampGuide = state.tutorialStep >= 99 && !isGuideSeen(state, 'first_campaign_map');
    const campGuideBanner = showCampGuide
      ? `
        <div class="guide-inline-tip">
          <div class="guide-inline-body">
            <b>波比出征速览：</b>
            <b>部落战役</b>（12关推图打怪拿三星和首领经验）·
            <b>随机掠夺</b>（花 80 金挑肥羊抢资源，打不过可换人）·
            <b>守城演练</b>（零损失测试自家城防阵型）！
          </div>
          <button type="button" class="game-btn btn-amber btn-xs" data-action="dismissGuideTip" data-guide-key="first_campaign_map">知道了</button>
        </div>
      `
      : '';

    if (activeTab === 'campaign') {
      const starsMap = state.campaignStars || {};
      const clearedCount = CAMPAIGN_LEVELS.filter((lv) => (starsMap[lv.id] || 0) >= 1).length;
      const totalStars = CAMPAIGN_LEVELS.reduce((sum, lv) => sum + (starsMap[lv.id] || 0), 0);
      const xpInfo = readCommanderXp(state);
      const nextRecIdx = CAMPAIGN_LEVELS.findIndex((lv) => (starsMap[lv.id] || 0) < 3);
      const recIdx = nextRecIdx >= 0 ? nextRecIdx : CAMPAIGN_LEVELS.length - 1;

      const guardianName = MONSTERS?.guardian?.name || '守城卫兵';
      const bossName = MONSTERS?.boss_mech?.name || '熔核首领';

      const progressStrip = `
        <div class="campaign-progress-strip">
          <div class="camp-prog-left">
            <span>闯关进度 <b>${clearedCount}/${CAMPAIGN_LEVELS.length}</b> 关</span>
            <span>· 累计三星 <b>${totalStars}/${CAMPAIGN_LEVELS.length * 3}★</b></span>
          </div>
          <div class="camp-prog-right">
            <span class="cmd-lv-pill">Lv.${xpInfo.level}</span>
            <div class="camp-prog-xp-track"><div class="camp-prog-xp-fill" style="width:${xpInfo.pct}%"></div></div>
            <span>${xpInfo.current}/${xpInfo.required} 经验</span>
          </div>
        </div>
      `;

      const listHtml = CAMPAIGN_LEVELS.map((lv, idx) => {
        const bestStars = starsMap[lv.id] || 0;
        const isRec = idx === recIdx;
        const isBoss = Boolean(lv.hasBoss || (idx + 1) % 3 === 0);
        const guardiansCount = Number(lv.guardians ?? (2 + Math.floor(idx / 2)));
        const rewardXp = Number(lv.rewardXp ?? (60 + idx * 25 + (isBoss ? 50 : 0)));
        const chipReward = lv.rewardChips || (24 + idx * 8);
        const enemyTier = getTownhallTierInfo(lv.thLevel);
        const starsHtml = [1, 2, 3].map((i) => `<span class="${i <= bestStars ? 's-on' : 's-off'}">★</span>`).join('');

        const monsterBadges = [];
        if (guardiansCount > 0) {
          monsterBadges.push(`
            <span class="monster-badge">
              <span class="monster-badge-ico">${getMonsterPortraitSvg('guardian', 18)}</span>
              <span>${escapeHtml(guardianName)} ×${guardiansCount}</span>
            </span>
          `);
        }
        if (isBoss) {
          monsterBadges.push(`
            <span class="monster-badge is-boss">
              <span class="monster-badge-ico">${getMonsterPortraitSvg('boss_mech', 18)}</span>
              <span>${escapeHtml(lv.bossName || bossName)} BOSS</span>
            </span>
          `);
        }

        return `
          <div class="campaign-card ${isRec ? 'is-recommended' : ''} ${isBoss ? 'is-boss' : ''}">
            <div class="campaign-left">
              <div class="campaign-head">
                <span class="campaign-num">第${idx + 1}关</span>
                <span class="campaign-name">${escapeHtml(lv.name)}</span>
                ${isRec ? '<span class="progress-pill">正在推进</span>' : ''}
                ${isBoss ? '<span class="boss-pill">首领战</span>' : ''}
                ${bestStars >= 3 ? '<span class="cleared-pill">已三星</span>' : ''}
                <span class="stars-mini">${starsHtml}</span>
              </div>
              <div class="campaign-sub">${lv.thLevel}级敌堡·${escapeHtml(enemyTier.name)} · ${escapeHtml(lv.subtitle || lv.difficulty || '标准')}</div>
              <div class="campaign-monsters-row">${monsterBadges.join('')}</div>
              <div class="campaign-rewards">
                <span class="xp-reward-pill">⚡ +${rewardXp} 经验</span>
                <span>${getIconSvg('gold', 13)} ${formatNum(lv.rewardGold)}</span>
                <span>${getIconSvg('elixir', 13)} ${formatNum(lv.rewardElixir)}</span>
                <span>${getIconSvg('chip', 13)} +${chipReward}</span>
                ${lv.rewardGems ? `<span>${getIconSvg('gem', 13)} ${bestStars >= 1 ? '已领' : `+${lv.rewardGems}`}</span>` : ''}
              </div>
            </div>
            <button type="button" class="game-btn ${isBoss ? 'btn-red' : 'btn-red'} btn-sm ${hasForces ? '' : 'is-disabled'}" data-action="startCampaign" data-level="${lv.id}">
              ${isBoss ? '战首领' : '开战'}
            </button>
          </div>
        `;
      }).join('');
      this.el.modalBody.innerHTML = `${campGuideBanner}${forcesBanner}${progressStrip}<div class="card-list">${listHtml}</div>`;
      return;
    }

    if (activeTab === 'raid') {
      const target = this.actions.getCurrentRaidTarget();
      const rerollCost = this.actions.getRaidRerollCost();
      const league = getLeague(state.trophies || 0);
      const winTrophies = target.trophyGain || 24;
      const raidDefCnt = target.buildings.filter((b) => BUILDINGS[b.type]?.category === 'defense' && b.type !== 'wall').length;
      const lootSum = (target.rewardGold || 0) + (target.rewardElixir || 0);
      const lootTag =
        lootSum >= 5000
          ? { text: `${getIconSvg('gold', 13)} 满仓大肥羊`, cls: 'is-rich' }
          : lootSum >= 2600
            ? { text: `${getIconSvg('gold', 13)} 油水丰厚`, cls: 'is-even' }
            : { text: `${getIconSvg('gold', 13)} 常规储量`, cls: 'is-normal' };
      const defTag =
        raidDefCnt >= 7
          ? { text: `${getIconSvg('shield', 13)} 铜墙铁壁`, cls: 'is-hard' }
          : raidDefCnt >= 4
            ? { text: `${getIconSvg('shield', 13)} 势均力敌`, cls: 'is-even' }
            : { text: `${getIconSvg('shield', 13)} 防线薄弱`, cls: 'is-rich' };

      this.el.modalBody.innerHTML = `
        ${campGuideBanner}
        ${forcesBanner}
        <div class="raid-preview-box">
          <div class="raid-head-flex">
            <div class="raid-radar-wrap">
              <canvas id="raid-radar-canvas" width="180" height="120" aria-label="敌城微型战术侦察图"></canvas>
              <div class="raid-radar-legend">
                <span><i style="background:#f59e0b"></i>大本</span>
                <span><i style="background:#ef4444"></i>防塔</span>
                <span><i style="background:#22d3ee"></i>资源</span>
                <span><i style="background:#94a3b8"></i>城墙</span>
              </div>
            </div>
            <div class="raid-head-meta">
              <div class="raid-title-line">
                <span class="raid-target-name">${escapeHtml(target.name)}</span>
                <span class="raid-power-badge ${defTag.cls}">${defTag.text}</span>
                <span class="raid-power-badge ${lootTag.cls}">${lootTag.text}</span>
              </div>
              <div class="raid-target-sub">${escapeHtml(target.subtitle || '野外敌对部落')} · ${target.thLevel}级大本营 · 防御塔 ${raidDefCnt} 座</div>
              <div class="raid-loot-grid">
                <div class="raid-stat-tile">
                  <div class="raid-stat-label">可掠金币</div>
                  <div class="raid-stat-val">${getIconSvg('gold', 13)} ${formatNum(target.rewardGold)}</div>
                </div>
                <div class="raid-stat-tile">
                  <div class="raid-stat-label">可掠圣水</div>
                  <div class="raid-stat-val">${getIconSvg('elixir', 13)} ${formatNum(target.rewardElixir)}</div>
                </div>
                <div class="raid-stat-tile">
                  <div class="raid-stat-label">获胜奖杯</div>
                  <div class="raid-stat-val">${getIconSvg('trophy', 13)} +${winTrophies}</div>
                </div>
              </div>
            </div>
          </div>
          <div class="info-box" style="margin:8px 0 10px;text-align:left;">
            当前段位 <b>${escapeHtml(league.name)}</b>：获胜额外奖励 ${getIconSvg('gold', 13)} ${formatNum(league.bonusGold || 0)} 金币、${getIconSvg('elixir', 13)} ${formatNum(league.bonusElixir || 0)} 圣水与赛博芯片！
          </div>
          <div style="display:flex;gap:9px;">
            <button type="button" class="game-btn btn-amber" style="flex:1;" data-action="rerollRaid">
              换目标 (${getIconSvg('gold', 13)}${rerollCost})
            </button>
            <button type="button" class="game-btn ${armyLow ? 'btn-amber is-warn-cta' : 'btn-red'} ${hasForces ? '' : 'is-disabled'}" style="flex:1;" data-action="startRaid">
              ${armyLow ? '⚠ 兵力不足 · 仍要开战' : '立即开战！'}
            </button>
          </div>
        </div>
      `;
      requestAnimationFrame(() => this._drawRaidRadar(target));
      return;
    }

    // defense 守城演练
    const preview = this.actions.getDefenseWavePreview();
    const thLevel = getTHLevel(state);
    const defCount = (state.buildings || []).filter(
      (b) => BUILDINGS[b.type]?.category === 'defense' && b.type !== 'wall'
    ).length;
    const wallCount = getBuildingCount(state, 'wall');

    const grouped = preview.summary ? { ...preview.summary } : {};
    if (Object.keys(grouped).length === 0) {
      for (const w of preview.enemyWave || []) {
        grouped[w.troopId] = (grouped[w.troopId] || 0) + (w.count || 0);
      }
    }
    const waveChips = Object.entries(grouped)
      .map(
        ([tid, cnt]) => {
          const isWb = tid === 'wallbreaker';
          return `<span class="wave-chip ${isWb ? 'is-wallbreaker-chip' : ''}">${getTroopIconSvg(tid, 18)} ${escapeHtml(TROOPS[tid]?.name || tid)} ×${cnt}${isWb ? ' <em>⚠ 爆破拆墙</em>' : ''}</span>`;
        }
      )
      .join('');

    const defSquadHtml = squad.length
      ? squad.slice(0, 6).map((h) => `<span class="def-prep-hero cost-${HEROES[h.heroId]?.cost || 1}">${getHeroPortraitSvg(h.heroId, 38)}<em>${starString(h.star)}</em></span>`).join('')
      : '<span style="font-size:11px;color:#94a3b8;">暂未上阵英雄，可在酒馆编入驻防！</span>';
    const defTraits = getActiveSquadTraits(state).filter((t) => t.active).slice(0, 4);
    const defTraitPills = defTraits.length
      ? defTraits.map((t) => `<span class="def-prep-trait">${getTraitIconSvg(t.id, 12)} ${escapeHtml(t.name)} ${t.count}</span>`).join('')
      : '<span class="def-prep-trait is-muted">凑2人同羁绊激活守城加成</span>';
    const edgeNames = { top: '北', bottom: '南', left: '西', right: '东' };
    const atkDirs = Array.from(new Set((preview.enemyWave || []).map((w) => edgeNames[w.edge] || '四周'))).join(' · ') || '四周';
    const streakWins = state.defenseWins || 0;
    const streakPct = Math.min(150, streakWins * 15);

    this.el.modalBody.innerHTML = `
      <div class="raid-preview-box is-def-prep">
        <div class="raid-target-name">${escapeHtml(preview.title || `第 ${streakWins + 1} 波入侵演练`)}</div>
        <div class="raid-target-sub">敌军主攻方向：<b class="def-dir-hl">${escapeHtml(atkDirs)}</b> · 驻守英雄可手点放大招 + 3大城防应急技能</div>
        <div class="def-prep-section">
          <div class="def-prep-head-row">
            <div class="def-prep-lbl">当前驻守英雄（${squad.length} 位）</div>
            <button type="button" class="game-btn btn-amber btn-xs" data-action="gotoTavern">⚡ 调整守家阵容 / 换英雄</button>
          </div>
          <div class="def-prep-body-row">
            <div class="def-prep-heroes">${defSquadHtml}</div>
            <div class="def-prep-traits-col">${defTraitPills}</div>
          </div>
        </div>
        <div class="wave-chip-list">${waveChips}</div>
        <div class="raid-loot-grid">
          <div class="raid-stat-tile">
            <div class="raid-stat-label">守胜金币</div>
            <div class="raid-stat-val">${getIconSvg('gold', 14)} ${formatNum(preview.rewardGold)}</div>
          </div>
          <div class="raid-stat-tile">
            <div class="raid-stat-label">守胜圣水</div>
            <div class="raid-stat-val">${getIconSvg('elixir', 14)} ${formatNum(preview.rewardElixir)}</div>
          </div>
          <div class="raid-stat-tile">
            <div class="raid-stat-label">宝石赏金</div>
            <div class="raid-stat-val">${getIconSvg('gem', 14)} +${preview.rewardGems}</div>
          </div>
        </div>
        <div class="info-box" style="margin-bottom:10px;text-align:left;">
          当前城防：<b>${thLevel}级大本营</b> · 防御塔 <b>${defCount}</b> 座 · 城墙 <b>${wallCount}</b> 段 · 已连胜 <b class="def-streak-hl">${streakWins} 场（赏金 +${streakPct}%）</b>，演练零损失！
        </div>
        <div style="display:flex;gap:9px;">
          <button type="button" class="game-btn btn-slate" style="flex:1;" data-action="closeModal">调整布防</button>
          <button type="button" class="game-btn btn-red" style="flex:1;" data-action="startDefense">迎敌保卫家园！</button>
        </div>
      </div>
    `;
  }

  // v17 Canvas 实时绘制随机掠夺敌城微型战术雷达图
  _drawRaidRadar(target) {
    const cv = document.getElementById('raid-radar-canvas');
    if (!cv || !target) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // 淡绿雷达网格线
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 20) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += 20) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // 菱形草坪轮廓（与 36x36 等距坐标对应）
    const padX = 14, padY = 10;
    const toPt = (gx, gy) => {
      const u = gx / GRID_SIZE, v = gy / GRID_SIZE;
      const sx = w * 0.5 + (u - v) * (w * 0.5 - padX);
      const sy = padY + (u + v) * (h * 0.5 - padY);
      return [sx, sy];
    };
    const [tx, ty] = toPt(0, 0), [rx, ry] = toPt(GRID_SIZE, 0), [bx, by] = toPt(GRID_SIZE, GRID_SIZE), [lx, ly] = toPt(0, GRID_SIZE);
    ctx.fillStyle = 'rgba(22, 101, 52, 0.36)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(rx, ry); ctx.lineTo(bx, by); ctx.lineTo(lx, ly); ctx.closePath();
    ctx.fill(); ctx.stroke();

    for (const b of target.buildings || []) {
      const sz = BUILDINGS[b.type]?.size || 2;
      const [px, py] = toPt(b.x + sz * 0.5, b.y + sz * 0.5);
      if (b.type === 'townhall') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(px - 5, py - 4, 10, 8);
      } else if (b.type === 'wall') {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
      } else if (BUILDINGS[b.type]?.category === 'defense') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
      } else if (BUILDINGS[b.type]?.category === 'resource') {
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(px - 2.6, py - 2.6, 5.2, 5.2);
      } else {
        ctx.fillStyle = '#a78bfa';
        ctx.fillRect(px - 2.2, py - 2.2, 4.4, 4.4);
      }
    }
  }

  // ---- 4. 成长任务 ----
  _renderQuestsModal(state) {
    this._setModalHeader('部落成长任务', 'quest');
    const claimed = state.claimedQuests || {};

    const sorted = [...QUESTS].sort((a, b) => {
      const pa = getQuestProgress(state, a);
      const pb = getQuestProgress(state, b);
      if (pa.canClaim !== pb.canClaim) return pa.canClaim ? -1 : 1;
      if (pa.claimed !== pb.claimed) return pa.claimed ? 1 : -1;
      return 0;
    });

    const cards = sorted
      .map((q) => {
        const p = getQuestProgress(state, q);
        const pct = Math.min(100, Math.round((p.current / Math.max(1, p.target)) * 100));
        const rewardParts = [];
        if (q.rewardGems) rewardParts.push(`${getIconSvg('gem', 13)} +${q.rewardGems}`);
        if (q.rewardChips) rewardParts.push(`${getIconSvg('chip', 13)} +${q.rewardChips}`);
        if (q.rewardGold) rewardParts.push(`${getIconSvg('gold', 13)} +${formatNum(q.rewardGold)}`);
        if (q.rewardElixir) rewardParts.push(`${getIconSvg('elixir', 13)} +${formatNum(q.rewardElixir)}`);

        let btn = '';
        if (p.claimed) {
          btn = `<button type="button" class="game-btn btn-slate btn-xs is-disabled" disabled>已领取</button>`;
        } else if (p.canClaim) {
          btn = `<button type="button" class="game-btn btn-green btn-sm" data-action="claimQuest" data-quest="${q.id}">领取</button>`;
        } else {
          btn = `<button type="button" class="game-btn btn-blue btn-xs is-disabled" disabled>进行中</button>`;
        }

        return `
          <div class="quest-card ${p.canClaim ? 'is-claimable' : ''} ${p.claimed ? 'is-claimed' : ''}">
            <div class="quest-left">
              <div class="quest-title">${escapeHtml(q.name || q.title)}</div>
              ${q.desc ? `<div class="item-desc">${escapeHtml(q.desc)}</div>` : ''}
              <div class="quest-reward-line">奖励：${rewardParts.join(' ')}</div>
              <div class="quest-prog-row">
                <div class="cap-track" style="flex:1;"><div class="cap-fill" style="width:${pct}%"></div></div>
                <span class="quest-prog-text">${p.current}/${p.target}</span>
              </div>
            </div>
            ${btn}
          </div>
        `;
      })
      .join('');

    this.el.modalBody.innerHTML = `<div class="card-list">${cards}</div>`;
  }

  // ---- 5. 首领荣誉与部落联赛 ----
  _renderLeaguesModal(state) {
    this._setModalHeader('首领荣誉与部落联赛', 'trophy');
    const curLeague = getLeague(state.trophies || 0);
    const totalStars = Object.values(state.campaignStars || {}).reduce((sum, s) => sum + (s || 0), 0);
    const thLevel = getTHLevel(state);
    const thTier = getTownhallTierInfo(thLevel);
    const xpInfo = readCommanderXp(state);
    const totalKills = state.stats?.monstersKilled || 0;
    const totalBossKills = state.stats?.bossesKilled || 0;

    const head = `
      <div class="section-summary-bar">
        <div class="commander-overview-card">
          <div class="commander-overview-top">
            <div style="display:flex;align-items:center;gap:9px;">
              ${getLeagueBadgeSvg(curLeague)}
              <div>
                <div class="summary-strong-txt" style="font-size:13.5px;">
                  <span class="cmd-lv-pill">Lv.${xpInfo.level}</span>
                  ${escapeHtml(curLeague.name)} · ${state.trophies || 0} 奖杯
                </div>
                <div class="summary-hint-txt">
                  ${thLevel}级·${escapeHtml(thTier.name)} · 闯关 ${totalStars}/${CAMPAIGN_LEVELS.length * 3}★ · 击杀守城怪 ${totalKills} 只${totalBossKills > 0 ? `（首领 ${totalBossKills}）` : ''}
                </div>
              </div>
            </div>
            <span class="commander-aura-pill">统帅光环：全军血攻 +${xpInfo.auraPct}%</span>
          </div>
          <div class="result-xp-bar-row">
            <span>首领经验</span>
            <div class="result-xp-track"><div class="result-xp-fill" style="width:${xpInfo.pct}%"></div></div>
            <span>${xpInfo.current}/${xpInfo.required} XP</span>
          </div>
        </div>
      </div>
    `;

    const list = LEAGUES.map((lg) => {
      const isCur = lg.name === curLeague.name;
      return `
        <div class="quest-card ${isCur ? 'is-claimable' : ''}">
          <div style="display:flex;align-items:center;gap:9px;">
            ${getLeagueBadgeSvg(lg)}
            <div>
              <div class="quest-title">${escapeHtml(lg.name)} ${isCur ? '（当前）' : ''}</div>
              <div class="quest-reward-line">
                门槛 ${lg.minTrophies} 奖杯 · 胜场赏金 ${getIconSvg('gold', 13)}${formatNum(lg.bonusGold)} ${getIconSvg('elixir', 13)}${formatNum(lg.bonusElixir)}
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `${head}<div class="card-list">${list}</div>`;
  }

  // ---- 7. 赛博首领全阶段玩法宝典（5 页签大白话图文指南 + 沙盒安全重温教程 + 重置阶段微提示） ----
  _renderGuideModal(state, tab) {
    const activeTab = tab || 'overview';
    this._setModalHeader(
      '赛博首领全阶段玩法宝典',
      'guide',
      [
        { id: 'overview', label: '入门总览' },
        { id: 'village', label: '建城布防' },
        { id: 'battle', label: '攻城三星' },
        { id: 'tavern', label: '酒馆羁绊' },
        { id: 'roadmap', label: '1~5本成长' },
      ],
      activeTab
    );

    const th = getTHLevel(state);
    let bodyHtml = '';

    if (activeTab === 'overview') {
      bodyHtml = `
        <div class="guide-hero-banner">
          <div class="guide-hero-pic">${getGuidePortraitSvg(54)}</div>
          <div>
            <div class="guide-hero-title">30 秒看懂《烽火部落》怎么玩！</div>
            <div class="guide-hero-sub">就算从来没玩过建城攻防或自走棋羁绊，照着下面 3 步循环走就能轻松玩转 5 级霓虹王城！</div>
          </div>
        </div>
        <div class="guide-loop-grid">
          <div class="p-card guide-step-card">
            <div class="guide-step-num">${getIconSvg('guideBuild', 17)} 第 1 步 · 建家产资源</div>
            <div class="item-desc">建起<b>金矿</b>和<b>圣水收集井</b>，平时上线点泡泡一键收菜；攒够金币就升级中央<b>大本营</b>解锁新炮塔和更多英雄上阵位。</div>
            <button type="button" class="game-btn btn-green btn-xs" data-action="guideJump" data-jump="openShopResource">打开建造商店</button>
          </div>
          <div class="p-card guide-step-card">
            <div class="guide-step-num">${getIconSvg('guideHero', 17)} 第 2 步 · 练兵招英雄</div>
            <div class="item-desc">去<b>兵营</b>一键招满部落小兵；去<b>英雄酒馆</b>刷牌招募 20 位 3D 赛博英雄，凑同羁绊触发特效，3 张同名自动升 2★/3★！</div>
            <button type="button" class="game-btn btn-amber btn-xs" data-action="guideJump" data-jump="openTavern">打开英雄酒馆</button>
          </div>
          <div class="p-card guide-step-card">
            <div class="guide-step-num">${getIconSvg('guideAttack', 17)} 第 3 步 · 攻城抢战利品</div>
            <div class="item-desc">点左下<b>进攻！</b>打 12 关战役或随机掠夺，抢回大把金币、圣水、芯片与首领经验，回城继续扩建变强！</div>
            <button type="button" class="game-btn btn-red btn-xs" data-action="guideJump" data-jump="openCampaign">打开出征地图</button>
          </div>
        </div>
      `;
    } else if (activeTab === 'village') {
      bodyHtml = `
        <div class="card-list">
          <div class="p-card">
            <div class="item-title">建筑小工人怎么用？</div>
            <div class="item-desc">同时建造或升级几座设施，就取决于你有几位工人（看顶部正中「工人 1/1」）。去「建造→资源」多建<b>建筑工人小屋</b>，最多可拥有 5 位工人同时开工！点顶部工人牌还能直接定位正在施工的建筑。</div>
          </div>
          <div class="p-card">
            <div class="item-title">城墙与炮塔布防诀窍</div>
            <div class="item-desc">点中任意建筑都能点「移动」调整阵型；选「能量石墙」可以沿着草坪顺手连铺围住大本营。<b>脉冲迫击炮</b>射程极远但脚下有盲区，一定要摆在城堡内圈，外围用加农炮和激光箭塔护着！</div>
          </div>
          <div class="p-card">
            <div class="item-title">仓库上限与离线收菜</div>
            <div class="item-desc">金矿和圣水井离线也在默默产出！如果金币/圣水满了存不进去，就去建或升级<b>能源储金罐 / 圣水储能瓶</b>提升上限。</div>
          </div>
          <div class="p-card">
            <div class="item-title">清理边缘灌木岩石白赚宝石</div>
            <div class="item-desc">草坪四周的阳光灌木丛、苔藓岩石和旧残骸，花少量金币清理掉不仅能腾出建城空地，每次还必掉 <b>1~3 颗宝石</b>和首领经验！</div>
          </div>
        </div>
      `;
    } else if (activeTab === 'battle') {
      bodyHtml = `
        <div class="card-list">
          <div class="p-card">
            <div class="item-title">红线外绿草才能放兵！</div>
            <div class="item-desc">进入敌方城堡后，草坪上会画出清晰红线：<b>红线里面是敌方领地不能放兵</b>，只能点红线外面的绿草地放英雄和士兵（狂暴/治疗法术不受红线限制，可直接砸在敌阵里！）。长按草地还能连发小兵。</div>
          </div>
          <div class="p-card">
            <div class="item-title">稳赢黄金出兵顺序</div>
            <div class="item-desc">① 先放<b>蓝色肉盾英雄</b>（如波比/蕾欧娜/可酷伯）顶在正面扛大炮；② 有城墙就放<b>爆破拆墙兵</b>炸缺口；③ 趁大炮打肉盾，侧面放<b>射手/法师和小兵</b>疯狂拆塔；④ 兵堆血少或打硬骨头时砸下<b>狂暴/治疗法术</b>！</div>
          </div>
          <div class="p-card">
            <div class="item-title">1 / 2 / 3 星与三大出征模式</div>
            <div class="item-desc">拆毁 <b>50%</b> 建筑拿 1★，摧毁敌方<b>大本营</b>再拿 1★，<b>100% 全拆</b>拿满 3★！<b>部落战役</b>推 12 关领首通宝石，<b>随机掠夺</b>花 80 金挑肥羊抢钱，<b>守城演练</b>零损失检验自家防线。</div>
          </div>
          <div class="p-card">
            <div class="item-title">第 3/6/9/12 关首领 BOSS 诀窍</div>
            <div class="item-desc">BOSS 关有巨型<b>熔核首领机甲</b>镇守，重锤带范围震荡！千万别把所有射手和小兵全点在同一个格子里堆一起，让肉盾正面吸引仇恨，后排呈扇形分散在左右两侧输出最稳！</div>
          </div>
        </div>
      `;
    } else if (activeTab === 'tavern') {
      const traitBadgesHtml = TRAIT_ORDER.map((tid) => {
        const tr = TRAITS[tid];
        if (!tr) return '';
        return `
          <div class="guide-trait-item">
            <span class="guide-trait-name">${getTraitIconSvg(tid, 14)} <b>${escapeHtml(tr.name)}</b> <small>（${tr.thresholds.join('/')}人）</small></span>
            <span class="guide-trait-desc">${escapeHtml(tr.shortDesc || tr.desc || '')}</span>
          </div>
        `;
      }).join('');
      bodyHtml = `
        <div class="p-card" style="margin-bottom:8px;">
          <div class="item-title">酒馆核心 4 招：刷牌 · 锁店 · 三合一升星 · 凑羁绊</div>
          <div class="item-desc">
            • <b>免费刷牌 / D 牌</b>：每次刷新给出 5 位赛博英雄，打完仗还会送免费刷新次数。<br/>
            • <b>三合一自动升星</b>：买齐 <b>3 张同名 1★</b> 自动合成超猛 <b>2★</b>（血攻暴涨），3 张 2★ 合成终极 <b>3★</b>！<br/>
            • <b>锁定商店</b>：刷到想要的紫金英雄但暂时缺金币？点酒馆底部「锁定商店」保住下回再买。<br/>
            • <b>四大职业</b>：肉盾（抗伤）、突袭（切防塔）、射手（持续点射）、法师（范围群控爆发）。
          </div>
          <div style="margin-top:6px;">
            <button type="button" class="game-btn btn-amber btn-xs" data-action="guideJump" data-jump="openCodex">打开 20 英雄图鉴查看全部大招</button>
          </div>
        </div>
        <div class="p-card">
          <div class="item-title" style="margin-bottom:6px;">12 大赛博之城羁绊速查</div>
          <div class="guide-trait-grid">${traitBadgesHtml}</div>
        </div>
      `;
    } else {
      const stages = [
        { lv: 1, name: '1级·赛博前哨', pop: '2 位英雄', focus: '建金矿、圣水井、兵营、酒馆和加农炮；先推第 1~2 关攒够金币升 2 本。', comp: '波比 + 贾克斯（2重装壁垒）或 波比 + 维迦（2赛博老大）' },
        { lv: 2, name: '2级·合金要塞', pop: '3 位英雄', focus: '解锁狂暴/治疗法术、爆破拆墙兵和激光箭塔；推第 3 关 BOSS 拿首通宝石！', comp: '波比 + 金克丝 + 薇恩（2火力狂徒）' },
        { lv: 3, name: '3级·能源堡垒', pop: '4 位英雄', focus: '必建「奥术科技所」升级士兵等级；迫击炮摆大本营内圈防盲区。', comp: '蕾欧娜 + 薇恩 + 萨勒芬妮 + 阿萝拉（幻灵）或 4源计划 / 4重装' },
        { lv: 4, name: '4级·鎏金晶堡', pop: '5 位英雄', focus: '建奥术法师塔克制兵海；善用酒馆「锁定商店」追 4 费强力主力 2★！', comp: '瑟庄妮 + 泽丽 + 贾克斯 + 蕾欧娜 + 劫 / 厄斐琉斯' },
        { lv: 5, name: '5级·霓虹王城', pop: '6 位满编', focus: '满编 6 位王牌英雄同台，解锁双 5 费传说与全部科技上限，冲刺 12 关满星！', comp: '盖伦 + 佛耶戈 + 阿萝拉 + 可酷伯 + 瑟庄妮 + 蕾欧娜（全明星）' },
      ];
      bodyHtml = `
        <div class="guide-roadmap-list">
          ${stages.map((s) => `
            <div class="p-card guide-stage-row ${th === s.lv ? 'is-current-th' : ''} ${s.lv < th ? 'is-done-th' : ''}">
              <div class="guide-stage-head">
                <span class="guide-stage-badge">${s.name}</span>
                <span class="guide-stage-pop">出战 ${s.pop}</span>
                ${s.lv < th ? '<span class="guide-done-pill">✓ 已达成</span>' : ''}
                ${th === s.lv ? '<span class="guide-now-pill">你当前在这里</span>' : ''}
              </div>
              <div class="item-desc"><b>核心目标：</b>${s.focus}</div>
              <div class="guide-comp-line"><b>推荐阵容：</b>${s.comp}</div>
            </div>
          `).join('')}
        </div>
      `;
    }

    this.el.modalBody.innerHTML = bodyHtml;
    this.el.modalFooter.classList.remove('hidden');
    this.el.modalFooter.innerHTML = `
      <div class="guide-modal-footer">
        <button type="button" class="game-btn btn-amber btn-sm" data-action="guideJump" data-jump="startIntroDemo">重温完整 7 幕新手教程（安全试玩）</button>
        <button type="button" class="game-btn btn-slate btn-sm" data-action="guideJump" data-jump="resetMilestones">重开新手小提示</button>
      </div>
    `;
  }

  // ---- 6. 系统设置与存档 ----
  _renderSettingsModal(state) {
    this._setModalHeader('系统设置与存档', 'settings');
    const bgmOn = this.actions.isBgmEnabled ? this.actions.isBgmEnabled() : this.actions.isAudioEnabled();
    const sfxOn = this.actions.isSfxEnabled ? this.actions.isSfxEnabled() : this.actions.isAudioEnabled();
    const saveMeta = typeof getSaveMeta === 'function' ? getSaveMeta() : null;
    const dualReady = Boolean(saveMeta?.hasPrimary && saveMeta?.hasBackup);
    const savedTimeText = saveMeta?.lastSavedAt
      ? new Date(saveMeta.lastSavedAt).toLocaleTimeString('zh-CN', { hour12: false })
      : '';
    const saveMetaHint = [
      dualReady ? '主档 + 本地备份双重校验已同步' : '自动保存于本机浏览器',
      saveMeta?.idbSupported ? '含浏览器离线镜像保护' : '',
      savedTimeText ? `最近保存 ${savedTimeText}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    this.el.modalBody.innerHTML = `
      <div class="card-list">
        <div class="p-card" style="border-color:rgba(14,165,233,0.55);background:linear-gradient(135deg,rgba(240,249,255,0.95),rgba(255,251,235,0.95));">
          <div class="item-actions-row">
            <div>
              <div class="item-title">${state.__isDemoSandbox ? '当前正处于「新开场剧情试玩」' : '体验新开场剧情（保原档）'}</div>
              <div class="item-desc">
                ${
                  state.__isDemoSandbox
                    ? '随时可一键切回你原本的部落进度，老存档完好无损。'
                    : '从封面加载、云雾推近、遇袭建炮守家、复仇首战到起名完整体验一遍，你的现有进度 100% 安全保留！'
                }
              </div>
            </div>
            ${
              state.__isDemoSandbox
                ? '<button type="button" class="game-btn btn-green btn-sm" data-action="exitIntroDemo">返回我的存档</button>'
                : '<button type="button" class="game-btn btn-amber btn-sm" data-action="startIntroDemo">体验新开场剧情</button>'
            }
          </div>
        </div>

        <div class="p-card">
          <div class="item-title">修改部落名称</div>
          <div class="item-desc">自定义中文部落旗号（最多 12 字），确认后立即保存并刷新左上角徽章。</div>
          <div class="settings-rename-row">
            <input id="settings-village-name" class="settings-rename-input" type="text" maxlength="12" value="${escapeHtml(state.villageName || '烽火部落')}" placeholder="输入新的部落名称…" />
            <button type="button" class="game-btn btn-amber btn-sm" data-action="renameVillage">确认改名</button>
          </div>
        </div>

        <div class="p-card">
          <div class="item-title">声音与配乐</div>
          <div class="settings-audio-grid">
            <div class="item-actions-row settings-audio-row">
              <div>
                <div class="settings-sub-title">背景音乐</div>
                <div class="item-desc">主城晴天建城曲与攻城激昂战曲自动切换</div>
              </div>
              <button type="button" class="game-btn ${bgmOn ? 'btn-green' : 'btn-red'} btn-sm" data-action="toggleBgmInModal">
                ${bgmOn ? '已开启' : '已关闭'}
              </button>
            </div>
            <div class="item-actions-row settings-audio-row">
              <div>
                <div class="settings-sub-title">游戏音效</div>
                <div class="item-desc">英雄大招、升星、炮火与建造交互音效</div>
              </div>
              <button type="button" class="game-btn ${sfxOn ? 'btn-green' : 'btn-red'} btn-sm" data-action="toggleSfxInModal">
                ${sfxOn ? '已开启' : '已静音'}
              </button>
            </div>
          </div>
        </div>

        <div class="p-card">
          <div class="save-card-head">
            <div class="item-title">存档备份与跨端同步</div>
            <span class="save-status-badge ${dualReady ? 'is-ready' : ''}">
              <span class="save-status-dot"></span>
              本地双重实时存档 · 已开启
            </span>
          </div>
          <div class="save-meta-sub">${escapeHtml(saveMetaHint)}；手机与电脑换机随时一键同步部落。</div>
          <div class="save-actions-row">
            <button type="button" class="game-btn btn-blue btn-sm" data-action="copySave">复制进度码</button>
            <button type="button" class="game-btn btn-green btn-sm" data-action="pasteImportSave">粘贴恢复进度</button>
            <button type="button" class="game-btn btn-amber btn-sm" data-action="toggleImportSave">${this._saveImportOpen ? '收起输入框' : '手动粘贴'}</button>
          </div>
          <div id="save-import-wrap" class="save-import-wrap ${this._saveImportOpen ? '' : 'hidden'}">
            <textarea id="save-code-box" class="save-textarea" spellcheck="false" placeholder="在此粘贴另一台设备复制的进度码，再点击下方确认导入"></textarea>
            <div class="save-actions-row" style="margin-top:6px;">
              <button type="button" class="game-btn btn-amber btn-sm" data-action="importSave">确认导入进度</button>
            </div>
          </div>
          <div class="pwa-install-tip">💡 手机浏览器点「添加到主屏幕」，即可全屏无地址栏秒开畅玩。</div>
        </div>

        <div class="info-box">
          <b>赛博之城核心玩法：</b><br/>
          • <b>从零建城进化</b>：在阳光绿野亲手建造金矿、兵营与防御塔，将大本营从 1 级赛博前哨一路进化到 5 级霓虹王城。<br/>
          • <b>英雄酒馆合星</b>：按肉盾/突袭/射手/法师四大职业招募 3D 立体英雄，三张同星自动升星并激活羁绊。<br/>
          • <b>攻城打怪通关</b>：率领英雄与 3 种部落士兵攻克 12 座敌方城堡，清剿守城怪与首领 BOSS 拿经验升级！
        </div>

        <div class="p-card">
          <div class="item-actions-row">
            <div>
              <div class="item-title">重置部落档案</div>
              <div class="item-desc">清空当前所有建筑、英雄编队、首领等级与闯关记录</div>
            </div>
            <button type="button" class="game-btn btn-red btn-sm" data-action="requestReset">重新开始</button>
          </div>
        </div>
      </div>
    `;
  }

  _handleModalClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    const action = btn.getAttribute('data-action');

    switch (action) {
      case 'closeModal':
        this.closeModal();
        break;
      case 'toggleTraitTip': {
        const tid = btn.getAttribute('data-trait');
        this.selectedTraitDetailId = this.selectedTraitDetailId === tid ? null : tid;
        this.actions.onUiTap();
        this.renderActiveModal(true);
        break;
      }
      case 'filterRole': {
        this.tavernRoleFilter = btn.getAttribute('data-role') || 'all';
        this.actions.onUiTap();
        this.renderActiveModal(false);
        break;
      }
      case 'toggleShopLock': {
        this.actions.onToggleShopLock?.();
        break;
      }
      case 'filterCodexCost': {
        this.codexCostFilter = btn.getAttribute('data-cost') || 'all';
        this.actions.onUiTap();
        this.renderActiveModal(false);
        break;
      }
      case 'filterCodexTrait': {
        this.codexTraitFilter = btn.getAttribute('data-trait') || 'all';
        this.actions.onUiTap();
        this.renderActiveModal(false);
        break;
      }
      case 'inspectCodexHero': {
        const hid = btn.getAttribute('data-hero');
        const st = this.actions.getState();
        let best = st?.heroCodex?.[hid] || 0;
        for (const h of st?.heroBench || []) {
          if (h.heroId === hid) best = Math.max(best, h.star || 1);
        }
        this.actions.onUiTap();
        this.showHeroDetailOverlay(hid, best);
        break;
      }
      case 'restartTutorial':
        this.actions.onRestartTutorial?.();
        break;
      case 'startIntroDemo':
        this.actions.onStartIntroDemo?.();
        break;
      case 'exitIntroDemo':
        this.actions.onExitIntroDemo?.();
        break;
      case 'guideJump': {
        const j = btn.getAttribute('data-jump');
        if (j) this.actions.onExecuteGuideAction?.(j);
        break;
      }
      case 'dismissGuideTip': {
        const key = btn.getAttribute('data-guide-key');
        if (key) this.actions.onMarkGuideSeen?.(key);
        break;
      }
      case 'rollShop':
        this.actions.onRollHeroShop(btn.getAttribute('data-chip') === '1');
        break;
      case 'buyHero':
        this.actions.onBuyHeroOffer(Number(btn.getAttribute('data-idx')));
        break;
      case 'toggleSquad':
        this.actions.onToggleHeroSquad(btn.getAttribute('data-uid'));
        break;
      case 'sellHero': {
        const uid = btn.getAttribute('data-uid');
        const st = this.actions.getState();
        const targetHero = (st?.heroBench || []).find((h) => h.uid === uid);
        if (targetHero && targetHero.star >= 2) {
          const cfg = HEROES[targetHero.heroId];
          const val = getHeroSellValue(targetHero);
          this.showConfirmDialog({
            title: `出售 ${targetHero.star}★ ${cfg?.name || '主力弈子'}？`,
            message: `出售后将永久移除该高星英雄，返还 ${formatNum(val.gold)} 金币${val.chips > 0 ? `与 ${val.chips} 赛博芯片` : ''}。`,
            confirmText: '确认出售',
            confirmStyle: 'btn-red',
            onConfirm: () => this.actions.onSellHero(uid),
          });
        } else {
          this.actions.onSellHero(uid);
        }
        break;
      }
      case 'cancelTrain':
        if (this.actions.onCancelTrain) {
          this.actions.onCancelTrain(Number(btn.getAttribute('data-qidx')));
        }
        break;
      case 'startBuild':
        this.actions.onStartBuild(btn.getAttribute('data-type'));
        break;
      case 'quickTrain':
        this.actions.onQuickTrain();
        break;
      case 'instantFillArmy':
        this.actions.onInstantFillArmy?.();
        break;
      case 'trainTroop':
        this.actions.onTrainTroop(btn.getAttribute('data-troop'), Number(btn.getAttribute('data-count') || 1));
        break;
      case 'brewSpell':
        this.actions.onBrewSpell(btn.getAttribute('data-spell'));
        break;
      case 'upgradeTroop':
        this.actions.onUpgradeTroop(btn.getAttribute('data-troop'));
        break;
      case 'gotoShopArmy':
        this.openModal('shop', 'army');
        break;
      case 'gotoArmy':
        this.openModal('army', 'train');
        break;
      case 'gotoTavern':
        this.openModal('tavern');
        break;
      case 'startCampaign':
        this.actions.onStartCampaign(Number(btn.getAttribute('data-level')));
        break;
      case 'rerollRaid':
        this.actions.onRerollRaid();
        break;
      case 'startRaid':
        this.actions.onStartRaid();
        break;
      case 'startDefense':
        this.actions.onStartDefense();
        break;
      case 'claimQuest':
        this.actions.onClaimQuest(btn.getAttribute('data-quest'));
        break;
      case 'toggleAudioInModal':
        this.actions.onToggleAudio();
        this.renderActiveModal(true);
        break;
      case 'toggleBgmInModal':
        this.actions.onToggleBgm?.();
        this.renderActiveModal(true);
        break;
      case 'toggleSfxInModal':
        this.actions.onToggleSfx?.();
        this.renderActiveModal(true);
        break;
      case 'pasteImportSave': {
        this.actions.onUiTap();
        const openManualBox = (hintMsg) => {
          this._saveImportOpen = true;
          this.renderActiveModal(true);
          setTimeout(() => document.getElementById('save-code-box')?.focus(), 50);
          if (hintMsg) this.showToast(hintMsg, 'info');
        };
        if (navigator.clipboard && navigator.clipboard.readText) {
          navigator.clipboard.readText().then(
            (txt) => {
              const cleaned = String(txt || '').trim();
              if (!cleaned) {
                openManualBox('剪贴板为空，请在下方长按粘贴进度码');
                return;
              }
              this.actions.onImportSave(cleaned);
            },
            () => openManualBox('请长按下方输入框粘贴进度码，再点确认导入')
          );
        } else {
          openManualBox('请长按下方输入框粘贴进度码，再点确认导入');
        }
        break;
      }
      case 'renameVillage': {
        const inp = document.getElementById('settings-village-name');
        if (inp) this.actions.onRenameVillage?.(inp.value);
        break;
      }
      case 'copySave': {
        const st = this.actions.getState?.();
        const codeStr = st ? exportSaveCode(st) : '';
        if (!codeStr) break;
        const fallbackCopy = () => {
          const tmp = document.createElement('textarea');
          tmp.value = codeStr;
          tmp.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
          document.body.appendChild(tmp);
          tmp.select();
          try {
            document.execCommand('copy');
            this.showToast('进度码已复制到剪贴板！', 'success');
          } catch {
            this._saveImportOpen = true;
            this.renderActiveModal(true);
            const box = document.getElementById('save-code-box');
            if (box) {
              box.value = codeStr;
              box.select();
            }
            this.showToast('已展开进度码，请长按复制', 'info');
          } finally {
            tmp.remove();
          }
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(codeStr).then(
            () => this.showToast('进度码已复制到剪贴板！', 'success'),
            () => fallbackCopy()
          );
        } else {
          fallbackCopy();
        }
        break;
      }
      case 'toggleImportSave': {
        this._saveImportOpen = !this._saveImportOpen;
        this.actions.onUiTap();
        this.renderActiveModal(true);
        if (this._saveImportOpen) {
          setTimeout(() => document.getElementById('save-code-box')?.focus(), 40);
        }
        break;
      }
      case 'importSave': {
        const box = document.getElementById('save-code-box');
        if (box) this.actions.onImportSave(box.value.trim());
        break;
      }
      case 'requestReset':
        this.showConfirmDialog({
          title: '确认重置档案？',
          message: '此操作会清空当前所有设施、赛博弈子、奖杯与关卡记录，且无法撤销！',
          confirmText: '确认重置',
          confirmStyle: 'btn-red',
          onConfirm: () => this.actions.onResetGame(),
        });
        break;
      default:
        break;
    }
  }

  // ==================== 战报结算 / 离线收益 / 确认框 ====================

  showBattleResult(result, extra = {}) {
    this.clearToasts();
    this.hideBattleTip();

    const mode = result.mode || 'attack';
    const isDefense = mode === 'defense';
    const isCampaign = mode === 'attack' && result.levelId != null && result.levelId !== '';
    const victory = Boolean(result.victory);

    let title = victory ? '大获全胜！' : '突袭受挫';
    if (isDefense) title = victory ? '防线告捷！' : '防线失守';

    const stars = Math.max(0, Math.min(3, result.stars || 0));
    const applied = extra.applied || null;

    const displayGold = applied && typeof applied.goldAdded === 'number' ? applied.goldAdded : result.lootedGold || 0;
    const displayElixir = applied && typeof applied.elixirAdded === 'number' ? applied.elixirAdded : result.lootedElixir || 0;
    const displayChips = applied?.chipsAdded ?? result.rewardChips ?? 0;
    const displayGems = applied?.gemsAdded ?? result.bonusGems ?? 0;

    const pctInt = Math.floor(result.destructionPct || 0);
    const subtitle = isDefense
      ? `${escapeHtml(result.opponentName || '家园防线演练')} · 防线完整度 ${Math.max(0, 100 - pctInt)}%`
      : `${escapeHtml(result.opponentName || '')} · 摧毁率 ${pctInt}%`;

    const ratingText = stars >= 3 ? '三星完胜' : stars === 2 ? '二星通关' : stars === 1 ? '一星过关' : '再接再厉';
    const trophyDelta = applied ? Number(applied.trophyDelta || 0) : Number(result.trophyDelta || 0);
    const trophyStr = trophyDelta > 0 ? `+${trophyDelta}` : `${trophyDelta}`;
    const thirdMetric = isCampaign
      ? `<div class="result-metric"><div class="result-metric-label">关卡评级</div><div class="result-metric-val" style="color:${stars > 0 ? '#b45309' : '#475569'};">${ratingText}</div></div>`
      : `<div class="result-metric"><div class="result-metric-label">奖杯变化</div><div class="result-metric-val" style="color:${trophyDelta >= 0 ? '#15803d' : '#dc2626'};">${getIconSvg('trophy', 15)} ${trophyStr}</div></div>`;

    const metricsHtml = `
      <div class="result-metric">
        <div class="result-metric-label">${isDefense ? '守城金币' : '获得金币'}</div>
        <div class="result-metric-val">${getIconSvg('gold', 15)} +${formatNum(displayGold)}</div>
      </div>
      <div class="result-metric">
        <div class="result-metric-label">${isDefense ? '守城圣水' : '获得圣水'}</div>
        <div class="result-metric-val">${getIconSvg('elixir', 15)} +${formatNum(displayElixir)}</div>
      </div>
      ${thirdMetric}
      <div class="result-metric">
        <div class="result-metric-label">${displayGems > 0 ? '宝石奖励' : '掉落芯片'}</div>
        <div class="result-metric-val" style="color:${displayGems > 0 ? '#15803d' : '#0369a1'};">
          ${displayGems > 0 ? `${getIconSvg('gem', 15)} +${displayGems}` : `${getIconSvg('chip', 15)} +${displayChips}`}
        </div>
      </div>
    `;

    const isIntroRevenge = Boolean(result.isIntroRevenge);
    const secondaryBtn =
      !isIntroRevenge && isCampaign && victory && extra.nextCampaignId
        ? `<button type="button" class="game-btn btn-amber" id="btn-res-next">挑战下一关</button>`
        : '';

    const promoHtml = extra.promotedLeague
      ? `<div class="result-promo-badge">段位晋升！荣登「${escapeHtml(extra.promotedLeague.name)}」！</div>`
      : '';

    const curState = this.actions.getState?.();
    const xpInfo = readCommanderXp(curState);
    const xpRes = applied?.xpResult || applied?.commanderLevelUp || null;
    const monstersKilled = Number(applied?.monstersKilled ?? result.monstersKilled ?? 0);
    const bossesKilled = Number(applied?.bossesKilled ?? result.bossesKilled ?? 0);
    const bossKilled = bossesKilled > 0;
    const xpGained = Number(applied?.xpAdded ?? xpRes?.xpAdded ?? result.xpGained ?? 0);
    const leveledUp = Boolean(applied?.commanderLevelUp || xpRes?.leveledUp || (xpRes?.levelsGained || 0) > 0);
    const newCmdLevel = Number(xpRes?.newLevel ?? xpInfo.level);
    const levelUpRewardParts = [];
    if ((xpRes?.rewardGold || 0) > 0) levelUpRewardParts.push(`金币+${formatCompact(xpRes.rewardGold)}`);
    if ((xpRes?.rewardElixir || 0) > 0) levelUpRewardParts.push(`圣水+${formatCompact(xpRes.rewardElixir)}`);
    if ((xpRes?.rewardGems || 0) > 0) levelUpRewardParts.push(`宝石+${xpRes.rewardGems}`);

    const showXpPanel = xpGained > 0 || monstersKilled > 0 || !isDefense;
    const monsterKillText =
      monstersKilled > 0
        ? `<span class="result-monster-kill">⚔ 击杀守城怪 ${monstersKilled} 只${bossKilled ? '（含首领 BOSS！）' : ''}</span>`
        : !isDefense
          ? `<span class="result-monster-kill">⚔ 击杀守城怪 0 只</span>`
          : `<span>🛡 首领统帅历练</span>`;

    const xpPanelHtml = showXpPanel
      ? `
        <div class="result-xp-panel">
          <div class="result-xp-head">
            ${monsterKillText}
            <span class="result-xp-gain">⚡ 首领经验 +${formatNum(xpGained)} XP</span>
          </div>
          <div class="result-xp-bar-row">
            <span class="cmd-lv-pill">Lv.${xpInfo.level}</span>
            <div class="result-xp-track"><div class="result-xp-fill" style="width:${xpInfo.pct}%"></div></div>
            <span>${xpInfo.current}/${xpInfo.required}</span>
          </div>
          ${
            leveledUp
              ? `<div class="result-levelup-banner">🎉 首领晋升 Lv.${newCmdLevel}！全军血攻永久 +${xpInfo.auraPct}%${levelUpRewardParts.length ? ` · 赏金 ${levelUpRewardParts.join(' ')}` : ''}</div>`
              : ''
          }
        </div>
      `
      : '';

    this.el.overlayCard.innerHTML = `
      <h2 class="result-banner-title ${victory ? 'is-victory' : 'is-defeat'}">${title}</h2>
      <div class="result-subtitle">${subtitle}</div>

      <div class="result-stars-stage" id="result-stars-stage">
        <span class="rstar">★</span>
        <span class="rstar">★</span>
        <span class="rstar">★</span>
      </div>

      <div class="result-body-sheet">
        <div class="result-metrics">${metricsHtml}</div>
        ${xpPanelHtml}
        ${promoHtml}
      </div>

      <div class="result-actions">
        <button type="button" class="game-btn btn-green" id="btn-res-home">${isIntroRevenge ? '凯旋回城建家！' : '返回部落'}</button>
        ${secondaryBtn}
      </div>
    `;

    this.el.overlayCard.classList.remove('is-naming-stele');
    this.el.overlayBackdrop.classList.remove('hidden');
    document.body.classList.add('is-modal-open');

    const starNodes = this.el.overlayCard.querySelectorAll('.rstar');
    for (let i = 0; i < stars; i++) {
      setTimeout(() => {
        if (starNodes[i]) starNodes[i].classList.add('lit');
        this.actions.onPlayStarSfx();
      }, 50 + i * 85);
    }

    document.getElementById('btn-res-home')?.addEventListener('click', () => {
      this.hideOverlay();
      this.actions.onReturnVillage();
    });
    document.getElementById('btn-res-next')?.addEventListener('click', () => {
      this.hideOverlay();
      this.actions.onReturnVillage();
      this.actions.onStartCampaign(extra.nextCampaignId);
    });
  }

  showOfflineSummary(summary) {
    if (!summary) return;
    const goldGained = Math.floor(summary.goldGained || 0);
    const elixirGained = Math.floor(summary.elixirGained || 0);
    const completedBuilds = Array.isArray(summary.completedBuilds) ? summary.completedBuilds : [];
    const completedTroopsCount = Math.max(0, Math.floor(Number(summary.completedTroopsCount) || 0));
    const hasResources = goldGained > 0 || elixirGained > 0;
    const hasWork = completedBuilds.length > 0 || completedTroopsCount > 0;
    if (!hasResources && !hasWork) return;
    this.clearToasts();

    const metricsHtml = hasResources
      ? `
        <div class="result-metrics">
          <div class="result-metric">
            <div class="result-metric-label">离线金币</div>
            <div class="result-metric-val">${getIconSvg('gold', 17)} +${formatNum(goldGained)}</div>
          </div>
          <div class="result-metric">
            <div class="result-metric-label">离线圣水</div>
            <div class="result-metric-val">${getIconSvg('elixir', 17)} +${formatNum(elixirGained)}</div>
          </div>
        </div>
      `
      : '';

    const buildsHtml = completedBuilds.length
      ? `
        <div class="offline-summary-section" style="${hasResources ? '' : 'margin-top:0;padding-top:0;border-top:none;'}">
          <div class="offline-summary-title">离线完工 / 升级设施 (${completedBuilds.length})</div>
          <div class="offline-builds-list">
            ${completedBuilds
              .map((cb) => {
                const isUp = cb.action === 'upgrade' || cb.wasUpgrade;
                const label = isUp
                  ? `${escapeHtml(cb.name || cb.type)} · 升至 ${cb.level || 1}级`
                  : `${escapeHtml(cb.name || cb.type)} · 建造完工`;
                return `<span class="offline-build-chip ${isUp ? 'is-upgrade' : ''}">${label}</span>`;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

    const troopsHtml = completedTroopsCount > 0
      ? `<div class="offline-troop-note">赛博兵营离线整备完毕：练成士兵 ${completedTroopsCount} 名</div>`
      : '';

    const subtitle = hasResources && hasWork
      ? `在你离线的 ${formatDuration(summary.seconds || 15)} 中，工程建造与资源产出圆满完成`
      : hasResources
        ? `在你离线的 ${formatDuration(summary.seconds || 60)} 中，部落金矿与圣水井持续产出丰厚资源`
        : `在你离线的 ${formatDuration(summary.seconds || 15)} 中，部落建筑工与兵营已按期完成任务`;

    this.el.overlayCard.innerHTML = `
      <h2 class="result-banner-title is-victory">欢迎回归部落首领！</h2>
      <div class="result-subtitle">${subtitle}</div>
      <div class="result-body-sheet">
        ${metricsHtml}
        ${buildsHtml}
        ${troopsHtml}
      </div>
      <div class="result-actions">
        ${
          hasResources
            ? `<button type="button" class="game-btn btn-amber" id="btn-offline-collect">一键收入金库</button>`
            : `<button type="button" class="game-btn btn-green" id="btn-offline-ok">太棒了</button>`
        }
      </div>
    `;
    this.el.overlayCard.classList.remove('is-naming-stele');
    this.el.overlayBackdrop.classList.remove('hidden');
    document.body.classList.add('is-modal-open');
    document.getElementById('btn-offline-collect')?.addEventListener('click', () => {
      this.hideOverlay();
      this.actions.onCollectAll();
    });
    document.getElementById('btn-offline-ok')?.addEventListener('click', () => {
      this.actions.onUiTap();
      this.hideOverlay();
    });
  }

  showNamingCeremony({ defaultName = '', onConfirm }) {
    this.clearToasts();
    const presets = ['星耀赛博城', '破晓绿洲', '苍穹前哨'];
    const presetsHtml = presets
      .map((n) => `<button type="button" class="naming-preset-chip" data-preset-name="${escapeHtml(n)}">${escapeHtml(n)}</button>`)
      .join('');

    this.el.overlayCard.classList.add('is-naming-stele');
    this.el.overlayCard.innerHTML = `
      <div class="naming-banner-ribbon">部落建城立碑仪式</div>
      <div class="naming-ceremony-head">
        <div class="naming-guide-pic">${getGuidePortraitSvg(74)}</div>
        <h2 class="result-banner-title is-victory naming-stele-title">首领，请为你的部落刻下名号！</h2>
      </div>
      <div class="result-body-sheet naming-stele-sheet" style="text-align:center;">
        <div class="naming-stele-sub">名号将铭刻在左上角首领徽章上，伴随你一路进化至 5 级霓虹王城</div>
        <div class="naming-input-wrap">
          <input id="clan-naming-input" class="naming-input" type="text" maxlength="12" placeholder="输入自定义中文部落名（如：星枢赛博城）" value="${escapeHtml(defaultName)}" />
        </div>
        <div class="naming-presets">${presetsHtml}</div>
        <div class="naming-gift-strip">
          <span>拓荒礼包：</span>
          <span class="naming-gift-item">${getIconSvg('gold', 13)} +500</span>
          <span class="naming-gift-item">${getIconSvg('elixir', 13)} +500</span>
          <span class="naming-gift-item">${getIconSvg('gem', 13)} +30</span>
          <span class="naming-gift-item">⚡ 经验+60</span>
        </div>
      </div>
      <div class="result-actions">
        <button type="button" class="game-btn btn-amber" id="btn-naming-confirm" style="min-width:228px;">立碑命名并领取拓荒礼包</button>
      </div>
    `;
    this.el.overlayBackdrop.classList.remove('hidden');
    document.body.classList.add('is-modal-open');

    const input = document.getElementById('clan-naming-input');
    if (input) {
      setTimeout(() => {
        try {
          input.focus();
          input.select();
        } catch {}
      }, 60);
    }

    this.el.overlayCard.querySelectorAll('[data-preset-name]').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.actions.onUiTap?.();
        if (input) {
          input.value = chip.getAttribute('data-preset-name') || '';
          input.focus();
        }
      });
    });

    const submit = () => {
      const val = (input?.value || '').trim() || '星耀赛博城';
      this.hideOverlay();
      if (onConfirm) onConfirm(val);
    };

    document.getElementById('btn-naming-confirm')?.addEventListener('click', submit);
    input?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        submit();
      }
    });
  }

  showConfirmDialog({ title, message, confirmText = '确认', confirmStyle = 'btn-red', onConfirm }) {
    this.clearToasts();
    this.el.overlayCard.innerHTML = `
      <h2 class="result-banner-title is-victory" style="font-size:20px;">${escapeHtml(title)}</h2>
      <div class="result-body-sheet" style="font-size:13px;line-height:1.55;">${escapeHtml(message)}</div>
      <div class="result-actions">
        <button type="button" class="game-btn btn-slate" id="btn-confirm-no">取消</button>
        <button type="button" class="game-btn ${confirmStyle}" id="btn-confirm-yes">${escapeHtml(confirmText)}</button>
      </div>
    `;
    this.el.overlayCard.classList.remove('is-naming-stele');
    this.el.overlayBackdrop.classList.remove('hidden');
    document.body.classList.add('is-modal-open');

    document.getElementById('btn-confirm-no')?.addEventListener('click', () => {
      this.actions.onUiTap();
      this.hideOverlay();
    });
    document.getElementById('btn-confirm-yes')?.addEventListener('click', () => {
      this.hideOverlay();
      if (onConfirm) onConfirm();
    });
  }

  isOverlayOpen() {
    return Boolean(this.el.overlayBackdrop && !this.el.overlayBackdrop.classList.contains('hidden'));
  }

  hideOverlay() {
    this.el.overlayBackdrop.classList.add('hidden');
    this.el.overlayBackdrop.onclick = null;
    this.el.overlayCard?.classList.remove('is-naming-stele');
    document.body.classList.toggle('is-modal-open', this.isModalOpen());
  }
}
