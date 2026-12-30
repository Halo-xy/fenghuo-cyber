/**
 * 《烽火部落》5.0 高清独立 3D 手办渲染资产呈现与 UI 图标库
 * 彻底移除旧内嵌低清 base64 图库依赖，全部引用 assets/ 下独立高清 PNG
 */

import {
  TOWNHALL_TIER_URLS,
  BUILDING_URLS,
  HERO_URLS,
  TROOP_URLS,
  MONSTER_URLS,
} from './asset-manifest.js';
import { ROLES } from './config.js';

export const COST_META = {
  1: { name: '1费·普通', color: '#64748b', glow: 'rgba(148,163,184,0.38)', bgTop: '#f8fafc', bgBot: '#e2e8f0' },
  2: { name: '2费·精良', color: '#10b981', glow: 'rgba(16,185,129,0.40)', bgTop: '#ecfdf5', bgBot: '#d1fae5' },
  3: { name: '3费·稀有', color: '#0284c7', glow: 'rgba(2,132,199,0.42)', bgTop: '#f0f9ff', bgBot: '#e0f2fe' },
  4: { name: '4费·史诗', color: '#9333ea', glow: 'rgba(147,51,234,0.44)', bgTop: '#faf5ff', bgBot: '#f3e8ff' },
  5: { name: '5费·传说', color: '#d97706', glow: 'rgba(217,119,6,0.48)', bgTop: '#fffbeb', bgBot: '#fef3c7' },
};

const HERO_RIM_COLOR = {
  poppy: '#38bdf8',
  seraphine: '#ec4899',
  jax: '#14b8a6',
  shaco: '#e11d48',
  jinx: '#f43f5e',
  vayne: '#0ea5e9',
  veigar: '#8b5cf6',
  shyvana: '#f97316',
  leona: '#f59e0b',
  zeri: '#22c55e',
  draven: '#f59e0b',
  elise: '#c084fc',
  neeko: '#a855f7',
  sejuani: '#38bdf8',
  zed: '#ef4444',
  aphelios: '#6366f1',
  kobuko: '#38bdf8',
  garen: '#d97706',
  viego: '#10b981',
  aurora: '#a855f7',
};

const TROOP_RIM_COLOR = {
  barbarian: '#0284c7',
  archer: '#f43f5e',
  wallbreaker: '#f97316',
};

// ==================== 8 位金铲铲 S14 赛博之城立体全身英雄图 ====================

export function getHeroPortraitSvg(heroId, size = 76) {
  const px = Math.max(24, Number(size) || 76);
  const src = HERO_URLS[heroId];
  const rim = HERO_RIM_COLOR[heroId] || '#d97706';
  if (src) {
    return `<div class="hd-art-thumb hero-art-thumb" style="width:${px}px;height:${px}px;--art-rim:${rim}"><img src="${src}" alt="${heroId}" loading="lazy" decoding="async"/></div>`;
  }
  return getIconSvg('hero', px);
}

export function getHeroFullbodySvg(heroId, size = 76) {
  return getHeroPortraitSvg(heroId, size);
}

// ==================== 3 种轻科技部落士兵立体全身图 ====================

export function getTroopIconSvg(troopId, size = 48) {
  const px = Math.max(24, Number(size) || 48);
  const src = TROOP_URLS[troopId];
  const rim = TROOP_RIM_COLOR[troopId] || '#0284c7';
  if (src) {
    return `<div class="hd-art-thumb troop-art-thumb" style="width:${px}px;height:${px}px;--art-rim:${rim}"><img src="${src}" alt="${troopId}" loading="lazy" decoding="async"/></div>`;
  }
  return getIconSvg('sword', px);
}

// ==================== 敌方守城怪物与首领 BOSS 立体全身图 ====================

export function getMonsterPortraitSvg(monsterId = 'guardian', size = 48) {
  const px = Math.max(20, Number(size) || 48);
  const isBoss = monsterId === 'boss_mech' || String(monsterId).includes('boss');
  const key = isBoss ? 'boss_mech' : monsterId === 'scout' ? 'scout' : 'guardian';
  const src = MONSTER_URLS[key] || MONSTER_URLS.guardian;
  const rim = isBoss ? '#d97706' : '#e11d48';
  if (src) {
    return `<div class="hd-art-thumb monster-art-thumb ${isBoss ? 'is-boss' : ''}" style="width:${px}px;height:${px}px;--art-rim:${rim}"><img src="${src}" alt="${key}" loading="lazy" decoding="async"/></div>`;
  }
  return getIconSvg('boss', px);
}

// ==================== 新手引导官（使用赛博波比高清胸像，蓝金柔和底色） ====================

export function getGuidePortraitSvg(size = 76) {
  const px = Math.max(24, Number(size) || 76);
  const src = HERO_URLS.poppy;
  if (src) {
    return `<div class="hd-art-thumb guide-poppy-thumb" style="width:${px}px;height:${px}px"><img src="${src}" alt="向导波比" loading="lazy" decoding="async"/></div>`;
  }
  return getHeroPortraitSvg('poppy', px);
}

// ==================== 4 大职业定位徽章（肉盾 / 突袭 / 射手 / 法师） ====================

export function getRoleIconSvg(roleClass, size = 14) {
  const s = `width="${size}" height="${size}" viewBox="0 0 24 24" class="inline-svg"`;
  switch (roleClass) {
    case 'tank':
      return `<svg ${s}><path d="M12 2.5L20 6v5.8c0 5.1-3.3 8.8-8 10.2-4.7-1.4-8-5.1-8-10.2V6l8-3.5z" fill="#38bdf8" fill-opacity="0.28" stroke="#0284c7" stroke-width="2" stroke-linejoin="round"/><path d="M12 6.8v10M8.5 10.5h7" stroke="#0369a1" stroke-width="1.9" stroke-linecap="round"/></svg>`;
    case 'assassin':
      return `<svg ${s}><path d="M5 19L18.5 4.5l2 2L7 21 5 19z" fill="#fb923c" stroke="#c2410c" stroke-width="1.2"/><path d="M19 19L5.5 4.5l-2 2L17 21l2-2z" fill="#f59e0b" stroke="#9a3412" stroke-width="1.2"/></svg>`;
    case 'marksman':
      return `<svg ${s}><path d="M7 4c6.5 3.2 6.5 12.8 0 16" fill="none" stroke="#e11d48" stroke-width="2.2" stroke-linecap="round"/><line x1="7" y1="4.5" x2="7" y2="19.5" stroke="#fb7185" stroke-width="1.3"/><path d="M5 12h15M16 8l4 4-4 4" fill="none" stroke="#f43f5e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'mage':
      return `<svg ${s}><path d="M12 2.5l2.4 6.6 6.6 2.9-6.6 2.9L12 21.5l-2.4-6.6-6.6-2.9 6.6-2.9L12 2.5z" fill="#c084fc" fill-opacity="0.35" stroke="#7e22ce" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.2" fill="#f59e0b"/></svg>`;
    default:
      return `<svg ${s}><circle cx="12" cy="12" r="7" fill="#d97706"/></svg>`;
  }
}

export function getRoleBadgeHtml(roleClass, compact = false) {
  const meta = ROLES[roleClass] || ROLES.assassin;
  return `<span class="role-badge role-${meta.id} ${compact ? 'is-compact' : ''}" title="${meta.desc}">${getRoleIconSvg(meta.id, compact ? 11 : 13)}<span>${meta.name}</span></span>`;
}

// ==================== 7 大金铲铲 S14 赛博之城羁绊徽章 SVG ====================

export function getTraitIconSvg(traitId, size = 18) {
  const s = `width="${size}" height="${size}" viewBox="0 0 24 24" class="inline-svg"`;
  switch (traitId) {
    case 'exotech':
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="none" stroke="#0891b2" stroke-width="2"/><polygon points="12,6 17,9 17,15 12,18 7,15 7,9" fill="#22d3ee" opacity="0.35"/><circle cx="12" cy="12" r="2.6" fill="#16a34a"/></svg>`;
    case 'streetdemon':
      return `<svg ${s}><path d="M4 5l4 5h8l4-5-1 10-7 6-7-6L4 5z" fill="#ec4899" fill-opacity="0.24" stroke="#db2777" stroke-width="2" stroke-linejoin="round"/><path d="M8 12l2.5 1.5M16 12l-2.5 1.5" stroke="#16a34a" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'animasquad':
      return `<svg ${s}><path d="M7 11L5 3l6 6h2l6-6-2 8 3 5-8 5-8-5 3-5z" fill="#38bdf8" fill-opacity="0.28" stroke="#0284c7" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="14" r="2.2" fill="#f59e0b"/></svg>`;
    case 'cyberboss':
      return `<svg ${s}><polygon points="3,18 5,7 10,12 12,4 14,12 19,7 21,18" fill="#fbbf24" fill-opacity="0.35" stroke="#d97706" stroke-width="2" stroke-linejoin="round"/><line x1="4" y1="20.5" x2="20" y2="20.5" stroke="#e11d48" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'godofnet':
      return `<svg ${s}><polygon points="12,2 22,12 12,22 2,12" fill="#fbbf24" fill-opacity="0.25" stroke="#d97706" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="#0ea5e9" stroke="#f59e0b" stroke-width="1.5"/></svg>`;
    case 'bastion':
      return `<svg ${s}><path d="M12 2l8 3.5v6c0 5.3-3.4 8.8-8 10.5-4.6-1.7-8-5.2-8-10.5v-6L12 2z" fill="#38bdf8" fill-opacity="0.25" stroke="#0284c7" stroke-width="2"/><path d="M12 6v11M8 10h8" stroke="#0369a1" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'rapidfire':
      return `<svg ${s}><circle cx="12" cy="12" r="8" fill="none" stroke="#e11d48" stroke-width="1.8"/><path d="M13 5l-5 7h4l-1 7 5-7h-4l1-7z" fill="#f59e0b"/></svg>`;
    case 'mech':
      return `<svg ${s}><path d="M5 10l3-5h8l3 5v6l-4 4H9l-4-4v-6z" fill="#f97316" fill-opacity="0.28" stroke="#ea580c" stroke-width="1.9" stroke-linejoin="round"/><rect x="7.5" y="10" width="9" height="3.2" rx="1.4" fill="#22d3ee" stroke="#0369a1" stroke-width="1"/><path d="M10 16.5h4" stroke="#fbbf24" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'syndicate':
      return `<svg ${s}><path d="M3.5 14.5h17l-2.5-3.5-2-5.5-4 2.2-4-2.2-2 5.5-2.5 3.5z" fill="#e11d48" fill-opacity="0.26" stroke="#be123c" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 17.5h14" stroke="#f59e0b" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="11.5" r="1.8" fill="#fbbf24"/></svg>`;
    case 'cypher':
      return `<svg ${s}><polygon points="12,2.5 21,12 12,21.5 3,12" fill="#10b981" fill-opacity="0.22" stroke="#059669" stroke-width="1.9"/><rect x="9" y="9" width="6" height="6" rx="1.2" fill="#fde047" stroke="#047857" stroke-width="1.4"/><path d="M12 6v3M12 15v3M6 12h3M15 12h3" stroke="#34d399" stroke-width="1.5" stroke-linecap="round"/></svg>`;
    case 'soulkiller':
      return `<svg ${s}><path d="M4.5 16.5L6.5 7l3.5 4.2L12 3.5l2 7.7L17.5 7l2 9.5H4.5z" fill="#10b981" fill-opacity="0.34" stroke="#059669" stroke-width="1.8" stroke-linejoin="round"/><polygon points="12,13 15.5,17.2 12,21.5 8.5,17.2" fill="#22d3ee" stroke="#047857" stroke-width="1.3"/></svg>`;
    case 'techie':
      return `<svg ${s}><ellipse cx="12" cy="12" rx="9" ry="4.2" transform="rotate(30 12 12)" fill="none" stroke="#9333ea" stroke-width="1.7"/><ellipse cx="12" cy="12" rx="9" ry="4.2" transform="rotate(-30 12 12)" fill="none" stroke="#06b6d4" stroke-width="1.7"/><circle cx="12" cy="12" r="2.8" fill="#c084fc" stroke="#ffffff" stroke-width="1.1"/></svg>`;
    default:
      return `<svg ${s}><polygon points="12,3 21,12 12,21 3,12" fill="#d97706"/></svg>`;
  }
}

// ==================== 2 大经典法术瓶图标 ====================

export function getSpellIconSvg(spellId, size = 40) {
  const s = `width="${size}" height="${size}" viewBox="0 0 48 48" class="inline-svg"`;
  if (spellId === 'rage') {
    return `<svg ${s}><rect x="19" y="5" width="10" height="7" rx="2" fill="#b45309" stroke="#fde68a" stroke-width="1.6"/><path d="M18 12h12l7 12c2.5 5 1 16-7 18H18c-8-2-9.5-13-7-18l7-12z" fill="#6b21a8" stroke="#e9d5ff" stroke-width="2"/><path d="M15 26c4-2 14-2 18 0 2 5 0 11-5 13H20c-5-2-7-8-5-13z" fill="#c084fc" opacity="0.88"/><path d="M25 18l-6 9h5l-1 8 7-10h-5l0-7z" fill="#fde047"/></svg>`;
  }
  return `<svg ${s}><rect x="19" y="5" width="10" height="7" rx="2" fill="#b45309" stroke="#fde68a" stroke-width="1.6"/><path d="M18 12h12l7 12c2.5 5 1 16-7 18H18c-8-2-9.5-13-7-18l7-12z" fill="#047857" stroke="#a7f3d0" stroke-width="2"/><path d="M15 26c4-2 14-2 18 0 2 5 0 11-5 13H20c-5-2-7-8-5-13z" fill="#34d399" opacity="0.88"/><path d="M21 20h6v5h5v6h-5v5h-6v-5h-5v-6h5z" fill="#fef9c3"/></svg>`;
}

// ==================== 12 座高清 3D 渲染赛博建筑图标（含 1~5 级大本营阶梯图） ====================

export function getBuildingIconSvg(type, size = 44, level = 1) {
  const px = Math.max(24, Number(size) || 44);
  const lv = Math.max(1, Math.min(5, Math.floor(Number(level) || 1)));
  const src = type === 'townhall' ? (TOWNHALL_TIER_URLS[lv] || TOWNHALL_TIER_URLS[1]) : BUILDING_URLS[type];
  if (src) {
    return `<div class="hd-art-thumb bld-art-thumb" style="width:${px}px;height:${px}px"><img src="${src}" alt="${type}" loading="lazy" decoding="async"/></div>`;
  }
  return getIconSvg('shop', px);
}

// ==================== 极简浅色毛玻璃系统图标 ====================

export function getIconSvg(name, size = 18) {
  const s = `width="${size}" height="${size}" viewBox="0 0 24 24" class="inline-svg"`;
  switch (name) {
    case 'gold':
      return `<svg ${s}><circle cx="12" cy="12" r="9.5" fill="#f59e0b" stroke="#b45309" stroke-width="1.6"/><circle cx="12" cy="12" r="6" fill="#fde047"/></svg>`;
    case 'elixir':
      return `<svg ${s}><polygon points="12,2 20,9 12,22 4,9" fill="#22d3ee" stroke="#0284c7" stroke-width="1.6"/><polygon points="12,5 16.5,9.5 12,17.5 7.5,9.5" fill="#cffafe"/></svg>`;
    case 'gem':
      return `<svg ${s}><polygon points="12,2 21,8.5 17.5,21 6.5,21 3,8.5" fill="#10b981" stroke="#047857" stroke-width="1.6" stroke-linejoin="round"/><polygon points="12,5 16.5,9.5 12,18 7.5,9.5" fill="#a7f3d0" opacity="0.78"/></svg>`;
    case 'chip':
      return `<svg ${s}><rect x="5" y="5" width="14" height="14" rx="3" fill="#0284c7" stroke="#38bdf8" stroke-width="1.6"/><rect x="9" y="9" width="6" height="6" fill="#bae6fd"/></svg>`;
    case 'xp':
    case 'star':
      return `<svg ${s}><polygon points="12,2 15,8.6 22,9.5 16.8,14.2 18.2,21.2 12,17.7 5.8,21.2 7.2,14.2 2,9.5 9,8.6" fill="#0ea5e9" stroke="#0369a1" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    case 'boss':
    case 'monster':
      return `<svg ${s}><path d="M5 10c0-4 3.1-7 7-7s7 3 7 7v4.5c0 2.5-1.6 4.4-4 5v1.5H9v-1.5c-2.4-.6-4-2.5-4-5V10z" fill="#e11d48" stroke="#9f1239" stroke-width="1.5"/><circle cx="9.3" cy="11.8" r="1.7" fill="#fef08a"/><circle cx="14.7" cy="11.8" r="1.7" fill="#fef08a"/></svg>`;
    case 'builder':
      return `<svg ${s} style="overflow:visible"><rect x="3.5" y="13.2" width="12.2" height="4.2" rx="1.6" transform="rotate(-45 9.6 15.3)" fill="#fb923c" stroke="#451a03" stroke-width="1.5"/><path d="M10.2 5.4l4.4-2.8 6.4 6.4-2.8 4.4-8-8z" fill="#f8fafc" stroke="#1e293b" stroke-width="1.5" stroke-linejoin="round"/><path d="M13.6 5.4l4.8 4.8-1.5 2.2-5.5-5.5 2.2-1.5z" fill="#f97316"/><circle cx="15.2" cy="8.2" r="1.4" fill="#fef08a"/></svg>`;
    case 'sword':
    case 'swords':
      return `<svg ${s}><path d="M4.2 18.2L16.5 3.8l3.7 3.2L8 21.4 4.2 18.2z" fill="#ffffff" stroke="#b45309" stroke-width="1.5"/><path d="M19.8 18.2L7.5 3.8L3.8 7 16 21.4l3.8-3.2z" fill="#67e8f9" stroke="#0369a1" stroke-width="1.5"/></svg>`;
    case 'tavern':
    case 'hero':
      return `<svg ${s}><path d="M12 2.5l8 3.5v6c0 5.2-3.4 8.8-8 10.8-4.6-2-8-5.6-8-10.8V6l8-3.5z" fill="#e0f2fe" stroke="#d97706" stroke-width="1.8" stroke-linejoin="round"/><polygon points="12,6.8 15.6,12 12,17.2 8.4,12" fill="#0ea5e9"/></svg>`;
    case 'shop':
      return `<svg ${s}><path d="M4 20V10.5l8-6.5 8 6.5V20H4z" fill="#f0f9ff" stroke="#d97706" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 20v-5.5h5V20" fill="#22d3ee" stroke="#0284c7" stroke-width="1.4"/></svg>`;
    case 'barracks':
      return `<svg ${s}><path d="M12 2.5l8 3.5v6c0 5-3.2 8.6-8 10-4.8-1.4-8-5-8-10V6l8-3.5z" fill="#0284c7" stroke="#fbbf24" stroke-width="1.6"/><path d="M8.5 9.5l7 7M15.5 9.5l-7 7" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'shield':
      return `<svg ${s}><path d="M12 2L4 5.2v5.8c0 5.4 3.4 9.6 8 11 4.6-1.4 8-5.6 8-11V5.2L12 2z" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 5.2l5 2v3.6c0 3.5-2.1 6.4-5 7.6V5.2z" fill="#38bdf8"/><path d="M12 7.5v7M8.8 11h6.4" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'shieldRepair':
      return `<svg ${s}><path d="M12 1.8L3.8 5v6.1c0 5.5 3.5 9.8 8.2 11.1 4.7-1.3 8.2-5.6 8.2-11.1V5L12 1.8z" fill="#10b981" stroke="#a7f3d0" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 4.6l5.4 2.1v4.2c0 3.8-2.3 6.9-5.4 8.2V4.6z" fill="#34d399"/><path d="M12 7.4v7.2M8.4 11h7.2" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round"/></svg>`;
    case 'overclock':
      return `<svg ${s}><polygon points="13.5,2 4.5,13.5 11.2,13.5 9.8,22 19.5,10.2 12.8,10.2" fill="#facc15" stroke="#fef08a" stroke-width="1.3" stroke-linejoin="round"/></svg>`;
    case 'emp':
      return `<svg ${s}><circle cx="12" cy="12" r="9" fill="rgba(14,165,233,0.28)" stroke="#38bdf8" stroke-width="1.8"/><circle cx="12" cy="12" r="5.2" fill="none" stroke="#bae6fd" stroke-width="1.8" stroke-dasharray="3.2 2.4"/><circle cx="12" cy="12" r="2.6" fill="#67e8f9"/></svg>`;
    case 'guideBuild':
      return `<svg ${s}><path d="M3 19.5h18M5.5 19.5V10L12 4.5 18.5 10v9.5" fill="#fef3c7" stroke="#b45309" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 19.5v-5.5h5v5.5" fill="#f59e0b" stroke="#92400e" stroke-width="1.4"/><circle cx="12" cy="9.2" r="2" fill="#38bdf8" stroke="#0369a1" stroke-width="1.2"/></svg>`;
    case 'guideHero':
      return `<svg ${s}><path d="M4 17.5L6.5 7l5.5 4.2L17.5 7 20 17.5H4z" fill="#fbbf24" stroke="#92400e" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="14" r="2" fill="#38bdf8"/><rect x="5" y="17.5" width="14" height="2.8" rx="1.2" fill="#d97706" stroke="#78350f" stroke-width="1.2"/></svg>`;
    case 'guideAttack':
      return `<svg ${s}><path d="M4.5 18.5L16.2 4l3.6 3.2L8 21.2 4.5 18.5z" fill="#f87171" stroke="#991b1b" stroke-width="1.5" stroke-linejoin="round"/><path d="M19.5 18.5L7.8 4 4.2 7.2 16 21.2l3.5-2.7z" fill="#38bdf8" stroke="#075985" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="12.5" r="2.2" fill="#fef08a"/></svg>`;
    case 'quest':
      return `<svg ${s}><rect x="5" y="3.5" width="14" height="17" rx="2.5" fill="#fffbeb" stroke="#d97706" stroke-width="1.8"/><path d="M8.5 9.5h7M8.5 13.5l2 2 4.5-4.5" fill="none" stroke="#0284c7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'collect':
      return `<svg ${s}><circle cx="9.5" cy="14" r="5.5" fill="#f59e0b" stroke="#fef08a" stroke-width="1.4"/><polygon points="16,4 20,9.5 16,15 12,9.5" fill="#22d3ee" stroke="#0284c7" stroke-width="1.2"/></svg>`;
    case 'audioOn':
      return `<svg ${s}><path d="M4 9h4l5-4v14l-5-4H4V9z" fill="#fef3c7" stroke="#78350f" stroke-width="1.2" stroke-linejoin="round"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'audioOff':
      return `<svg ${s}><path d="M4 9h4l5-4v14l-5-4H4V9z" fill="#cbd5e1"/><path d="M16 9l5 6M21 9l-5 6" stroke="#fca5a5" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    case 'settings':
      return `<svg ${s}><circle cx="12" cy="12" r="3.6" fill="#fde047" stroke="#fef3c7" stroke-width="2"/><path d="M12 2v3.2M12 18.8V22M4.9 4.9l2.3 2.3M16.8 16.8l2.3 2.3M2 12h3.2M18.8 12H22M4.9 19.1l2.3-2.3M16.8 7.2l2.3-2.3" stroke="#fef3c7" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    case 'recenter':
      return `<svg ${s}><circle cx="12" cy="12" r="6.5" fill="none" stroke="#fef3c7" stroke-width="2"/><circle cx="12" cy="12" r="2.4" fill="#fde047"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="#fde047" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'trophy':
      return `<svg ${s}><path d="M6 4h12v5a6 6 0 0 1-12 0V4z" fill="#f59e0b" stroke="#b45309" stroke-width="1.4"/><path d="M12 15v4M8 20h8" stroke="#d97706" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'reroll':
      return `<svg ${s}><path d="M20 11a8 8 0 1 0 1.5 5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><polygon points="21,4 21,11 14,11" fill="currentColor"/></svg>`;
    case 'guide':
      return `<svg ${s}><circle cx="12" cy="12" r="9.2" fill="rgba(253,224,71,0.12)" stroke="#fef3c7" stroke-width="1.8"/><path d="M9.3 9.1a2.8 2.8 0 0 1 5.4.9c0 1.6-1.9 2.1-2.5 3.1-.2.3-.2.6-.2 1.1" fill="none" stroke="#fde047" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="17.3" r="1.35" fill="#fde047"/></svg>`;
    default:
      return `<svg ${s}><polygon points="12,3 21,12 12,21 3,12" fill="#0ea5e9"/></svg>`;
  }
}

export function getLeagueBadgeSvg(league) {
  const fill = league?.badgeColor || '#d97706';
  return `<svg width="26" height="28" viewBox="0 0 28 30"><path d="M14 2l11 4.2v10.2C25 22.4 20.5 26.8 14 28.5 7.5 26.8 3 22.4 3 16.4V6.2L14 2z" fill="${fill}" fill-opacity="0.24" stroke="${fill}" stroke-width="2.1" stroke-linejoin="round"/><polygon points="14,7 16.8,12 22,12.8 18.2,16.4 19.2,21.5 14,18.8 8.8,21.5 9.8,16.4 6,12.8 11.2,12" fill="#f59e0b"/></svg>`;
}
