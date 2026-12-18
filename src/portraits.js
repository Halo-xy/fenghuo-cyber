/**
 * 《烽火部落》4.0 全套高精原画立绘、1~5 级赛博生态建筑精灵、守城怪物徽章与职业图标库
 * - 8 位金铲铲 S14 赛博之城英雄：高清半身立绘（酒馆/兵营/出兵卡）+ 全身 3D 精灵接口
 * - 5 大赛博融合部落兵种：高清原画立绘
 * - 2 种敌方守城怪物与首领 BOSS：`getMonsterPortraitSvg` 闯关关卡预览徽章
 * - 1~5 级大本营阶梯进化建模缩略图（`TOWNHALL_TIER_SPRITES`）+ 10 座赛博生态设施 + 5 阶能量石墙
 * - 4 大职业定位（肉盾/突袭/射手/法师）与 7 大 S14 羁绊徽章
 */

import * as GameArt from './game-art.js';
import { ROLES } from './config.js';

let _svgUid = 0;
function uid(prefix) {
  _svgUid += 1;
  return `${prefix}_${_svgUid}`;
}

function getArtMap(key) {
  return (GameArt && GameArt[key]) || {};
}

export const COST_META = {
  1: { name: '1费·普通', color: '#cbd5e1', glow: 'rgba(203,213,225,0.45)', bgTop: '#2a221c', bgBot: '#18120e' },
  2: { name: '2费·精良', color: '#4ade80', glow: 'rgba(74,222,128,0.52)', bgTop: '#163022', bgBot: '#0d1c14' },
  3: { name: '3费·稀有', color: '#38bdf8', glow: 'rgba(56,189,248,0.55)', bgTop: '#152b44', bgBot: '#0c1829' },
  4: { name: '4费·史诗', color: '#c084fc', glow: 'rgba(192,132,252,0.58)', bgTop: '#2c1842', bgBot: '#160c24' },
  5: { name: '5费·传说', color: '#fbbf24', glow: 'rgba(251,191,36,0.68)', bgTop: '#3d280b', bgBot: '#1c1205' },
};

const HERO_RIM_COLOR = {
  poppy: '#38bdf8',
  jinx: '#f43f5e',
  vayne: '#fb7185',
  leona: '#fbbf24',
  zeri: '#fb923c',
  neeko: '#c084fc',
  kobuko: '#38bdf8',
  garen: '#fbbf24',
};

const TROOP_RIM_COLOR = {
  barbarian: '#fb923c',
  archer: '#f43f5e',
  giant: '#38bdf8',
  goblin: '#4ade80',
  wallbreaker: '#f97316',
};

// ==================== 8 位金铲铲 S14 赛博之城英雄高精原画立绘 ====================

export function getHeroPortraitSvg(heroId, size = 76) {
  const px = Math.max(24, Number(size) || 76);
  const portraitMap = getArtMap('HERO_PORTRAIT_DATA');
  const fullMap = getArtMap('HERO_FULLBODY_DATA');
  const dataUri = portraitMap[heroId] || fullMap[heroId];
  const rim = HERO_RIM_COLOR[heroId] || '#fbbf24';
  const p = uid(heroId || 'h');

  if (dataUri) {
    return `<svg width="${px}" height="${px}" viewBox="0 0 128 128" class="inline-svg hero-portrait-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="${p}_vig" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0b0806" stop-opacity="0.12"/>
          <stop offset="68%" stop-color="#0b0806" stop-opacity="0"/>
          <stop offset="100%" stop-color="#0b0806" stop-opacity="0.54"/>
        </linearGradient>
        <linearGradient id="${p}_shine" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fff8dc" stop-opacity="0.22"/>
          <stop offset="30%" stop-color="#fff8dc" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect width="128" height="128" fill="#1b140f"/>
      <image href="${dataUri}" x="0" y="0" width="128" height="128" preserveAspectRatio="xMidYMid slice"/>
      <rect width="128" height="128" fill="url(#${p}_vig)"/>
      <rect width="128" height="128" fill="url(#${p}_shine)"/>
      <rect x="1.5" y="1.5" width="125" height="125" fill="none" stroke="${rim}" stroke-width="2.2" stroke-opacity="0.48"/>
    </svg>`;
  }
  return getIconSvg('hero', px);
}

export function getHeroFullbodySvg(heroId, size = 76) {
  const px = Math.max(28, Number(size) || 76);
  const fullMap = getArtMap('HERO_FULLBODY_DATA');
  const portraitMap = getArtMap('HERO_PORTRAIT_DATA');
  const dataUri = fullMap[heroId] || portraitMap[heroId];
  if (dataUri) {
    return `<svg width="${px}" height="${px}" viewBox="0 0 128 128" class="inline-svg hero-fullbody-svg" xmlns="http://www.w3.org/2000/svg">
      <image href="${dataUri}" x="4" y="4" width="120" height="120" preserveAspectRatio="xMidYMid meet"/>
    </svg>`;
  }
  return getHeroPortraitSvg(heroId, px);
}

// ==================== 5 大赛博生态部落兵种高清原画立绘 ====================

export function getTroopIconSvg(troopId, size = 48) {
  const px = Math.max(24, Number(size) || 48);
  const portraitMap = getArtMap('TROOP_PORTRAIT_DATA');
  const fullMap = getArtMap('TROOP_FULLBODY_DATA');
  const dataUri = portraitMap[troopId] || fullMap[troopId];
  const rim = TROOP_RIM_COLOR[troopId] || '#fbbf24';
  const p = uid(`tr_${troopId || 'u'}`);

  if (dataUri) {
    return `<svg width="${px}" height="${px}" viewBox="0 0 128 128" class="inline-svg hero-portrait-svg troop-portrait-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="${p}_vig" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#000" stop-opacity="0.06"/>
          <stop offset="72%" stop-color="#000" stop-opacity="0"/>
          <stop offset="100%" stop-color="#000" stop-opacity="0.46"/>
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="14" fill="#231911"/>
      <image href="${dataUri}" x="0" y="0" width="128" height="128" preserveAspectRatio="xMidYMid slice"/>
      <rect width="128" height="128" fill="url(#${p}_vig)"/>
      <rect x="2" y="2" width="124" height="124" rx="12" fill="none" stroke="${rim}" stroke-width="3" stroke-opacity="0.52"/>
    </svg>`;
  }
  return getIconSvg('sword', px);
}

// ==================== 敌方守城怪物与首领 BOSS 闯关预览徽章 ====================

export function getMonsterPortraitSvg(monsterId = 'guardian', size = 48) {
  const px = Math.max(20, Number(size) || 48);
  const monsterMap = getArtMap('MONSTER_SPRITE_DATA');
  const isBoss = monsterId === 'boss_mech' || String(monsterId).includes('boss');
  const key = monsterMap[monsterId] ? monsterId : isBoss ? 'boss_mech' : 'guardian';
  const dataUri = monsterMap[key];
  const p = uid(`mon_${key}`);
  const rim = isBoss ? '#fbbf24' : '#f43f5e';
  const bgTop = isBoss ? '#4c0c18' : '#2e131c';
  const bgBot = isBoss ? '#1f070c' : '#160a0f';

  if (dataUri) {
    return `<svg width="${px}" height="${px}" viewBox="0 0 128 128" class="inline-svg monster-portrait-svg ${isBoss ? 'is-boss' : ''}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="${p}_bg" cx="50%" cy="42%" r="60%">
          <stop offset="0%" stop-color="${isBoss ? '#991b1b' : '#7f1d1d'}" stop-opacity="0.9"/>
          <stop offset="65%" stop-color="${bgTop}" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="${bgBot}" stop-opacity="1"/>
        </radialGradient>
        <linearGradient id="${p}_rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${isBoss ? '#fef08a' : '#fda4af'}"/>
          <stop offset="100%" stop-color="${rim}"/>
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="124" height="124" rx="18" fill="url(#${p}_bg)"/>
      <circle cx="64" cy="66" r="46" fill="${isBoss ? 'rgba(251,191,36,0.16)' : 'rgba(244,63,94,0.18)'}"/>
      <image href="${dataUri}" x="8" y="6" width="112" height="114" preserveAspectRatio="xMidYMid meet"/>
      <rect x="2.5" y="2.5" width="123" height="123" rx="17" fill="none" stroke="url(#${p}_rim)" stroke-width="${isBoss ? 4.2 : 3.2}"/>
      ${isBoss ? `<polygon points="50,14 57,5 64,12 71,5 78,14" fill="#fbbf24" stroke="#78350f" stroke-width="1.4"/>` : ''}
    </svg>`;
  }

  // 离线/未载入精雕赛博守城重甲机甲兜底矢量徽章
  return `<svg width="${px}" height="${px}" viewBox="0 0 64 64" class="inline-svg monster-portrait-svg ${isBoss ? 'is-boss' : ''}" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="60" height="60" rx="11" fill="${bgTop}" stroke="${rim}" stroke-width="2.4"/>
    <path d="M18 46L22 20L32 14L42 20L46 46L32 52Z" fill="#27272a" stroke="${rim}" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="22,28 30,31 24,35" fill="${isBoss ? '#fbbf24' : '#fb7185'}"/>
    <polygon points="42,28 34,31 40,35" fill="${isBoss ? '#fbbf24' : '#fb7185'}"/>
    <rect x="25" y="40" width="14" height="4" rx="1.5" fill="${isBoss ? '#fde047' : '#f43f5e'}"/>
    ${isBoss ? `<polygon points="24,14 28,7 32,12 36,7 40,14" fill="#fbbf24"/>` : ''}
  </svg>`;
}

// ==================== 新手引导官（部落副官·艾琳）高清原画 ====================

export function getGuidePortraitSvg(size = 76) {
  const px = Math.max(32, Number(size) || 76);
  const guideMap = getArtMap('GUIDE_PORTRAIT_DATA');
  const dataUri = guideMap.irene;
  if (dataUri) {
    return `<svg width="${px}" height="${px}" viewBox="0 0 128 128" class="inline-svg hero-portrait-svg" xmlns="http://www.w3.org/2000/svg">
      <image href="${dataUri}" x="0" y="0" width="128" height="128" preserveAspectRatio="xMidYMid slice"/>
    </svg>`;
  }
  return getIconSvg('hero', px);
}

// ==================== 4 大职业定位徽章（肉盾 / 突袭 / 射手 / 法师） ====================

export function getRoleIconSvg(roleClass, size = 14) {
  const s = `width="${size}" height="${size}" viewBox="0 0 24 24" class="inline-svg"`;
  switch (roleClass) {
    case 'tank': // 肉盾：蓝钢圣盾
      return `<svg ${s}><path d="M12 2.5L20 6v5.8c0 5.1-3.3 8.8-8 10.2-4.7-1.4-8-5.1-8-10.2V6l8-3.5z" fill="#38bdf8" fill-opacity="0.32" stroke="#7dd3fc" stroke-width="2" stroke-linejoin="round"/><path d="M12 6.8v10M8.5 10.5h7" stroke="#e0f2fe" stroke-width="1.9" stroke-linecap="round"/></svg>`;
    case 'assassin': // 突袭：炽橙交叉双刃
      return `<svg ${s}><path d="M5 19L18.5 4.5l2 2L7 21 5 19z" fill="#fb923c" stroke="#fed7aa" stroke-width="1.2"/><path d="M19 19L5.5 4.5l-2 2L17 21l2-2z" fill="#fde047" stroke="#c2410c" stroke-width="1.2"/></svg>`;
    case 'marksman': // 射手：绯红长弓与准星箭
      return `<svg ${s}><path d="M7 4c6.5 3.2 6.5 12.8 0 16" fill="none" stroke="#fda4af" stroke-width="2.2" stroke-linecap="round"/><line x1="7" y1="4.5" x2="7" y2="19.5" stroke="#fecdd3" stroke-width="1.3"/><path d="M5 12h15M16 8l4 4-4 4" fill="none" stroke="#fb7185" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'mage': // 法师：紫晶秘法星芒
      return `<svg ${s}><path d="M12 2.5l2.4 6.6 6.6 2.9-6.6 2.9L12 21.5l-2.4-6.6-6.6-2.9 6.6-2.9L12 2.5z" fill="#c084fc" fill-opacity="0.38" stroke="#e9d5ff" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.2" fill="#fef08a"/></svg>`;
    default:
      return `<svg ${s}><circle cx="12" cy="12" r="7" fill="#fbbf24"/></svg>`;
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
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="none" stroke="#22d3ee" stroke-width="2"/><polygon points="12,6 17,9 17,15 12,18 7,15 7,9" fill="#22d3ee" opacity="0.35"/><circle cx="12" cy="12" r="2.6" fill="#a3e635"/></svg>`;
    case 'streetdemon':
      return `<svg ${s}><path d="M4 5l4 5h8l4-5-1 10-7 6-7-6L4 5z" fill="#ff2e93" fill-opacity="0.28" stroke="#ff2e93" stroke-width="2" stroke-linejoin="round"/><path d="M8 12l2.5 1.5M16 12l-2.5 1.5" stroke="#a3e635" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'animasquad':
      return `<svg ${s}><path d="M7 11L5 3l6 6h2l6-6-2 8 3 5-8 5-8-5 3-5z" fill="#38bdf8" fill-opacity="0.3" stroke="#7dd3fc" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="14" r="2.2" fill="#fde047"/></svg>`;
    case 'cyberboss':
      return `<svg ${s}><polygon points="3,18 5,7 10,12 12,4 14,12 19,7 21,18" fill="#fbbf24" fill-opacity="0.32" stroke="#fbbf24" stroke-width="2" stroke-linejoin="round"/><line x1="4" y1="20.5" x2="20" y2="20.5" stroke="#ff2e93" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'godofnet':
      return `<svg ${s}><polygon points="12,2 22,12 12,22 2,12" fill="#fbbf24" fill-opacity="0.22" stroke="#fbbf24" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="#38bdf8" stroke="#fef08a" stroke-width="1.5"/></svg>`;
    case 'bastion':
      return `<svg ${s}><path d="M12 2l8 3.5v6c0 5.3-3.4 8.8-8 10.5-4.6-1.7-8-5.2-8-10.5v-6L12 2z" fill="#60a5fa" fill-opacity="0.3" stroke="#93c5fd" stroke-width="2"/><path d="M12 6v11M8 10h8" stroke="#e0f2fe" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'rapidfire':
      return `<svg ${s}><circle cx="12" cy="12" r="8" fill="none" stroke="#f43f5e" stroke-width="1.8"/><path d="M13 5l-5 7h4l-1 7 5-7h-4l1-7z" fill="#fde047"/></svg>`;
    default:
      return `<svg ${s}><polygon points="12,3 21,12 12,21 3,12" fill="#fbbf24"/></svg>`;
  }
}

// ==================== 2 大经典法术瓶图标 ====================

export function getSpellIconSvg(spellId, size = 40) {
  const s = `width="${size}" height="${size}" viewBox="0 0 48 48" class="inline-svg"`;
  if (spellId === 'rage') {
    return `<svg ${s}>
      <rect x="19" y="5" width="10" height="7" rx="2" fill="#b45309" stroke="#fde68a" stroke-width="1.6"/>
      <path d="M18 12h12l7 12c2.5 5 1 16-7 18H18c-8-2-9.5-13-7-18l7-12z" fill="#6b21a8" stroke="#e9d5ff" stroke-width="2"/>
      <path d="M15 26c4-2 14-2 18 0 2 5 0 11-5 13H20c-5-2-7-8-5-13z" fill="#c084fc" opacity="0.85"/>
      <path d="M25 18l-6 9h5l-1 8 7-10h-5l0-7z" fill="#fde047"/>
    </svg>`;
  }
  return `<svg ${s}>
    <rect x="19" y="5" width="10" height="7" rx="2" fill="#b45309" stroke="#fde68a" stroke-width="1.6"/>
    <path d="M18 12h12l7 12c2.5 5 1 16-7 18H18c-8-2-9.5-13-7-18l7-12z" fill="#065f46" stroke="#a7f3d0" stroke-width="2"/>
    <path d="M15 26c4-2 14-2 18 0 2 5 0 11-5 13H20c-5-2-7-8-5-13z" fill="#34d399" opacity="0.85"/>
    <path d="M21 20h6v5h5v6h-5v5h-6v-5h-5v-6h5z" fill="#fef9c3"/>
  </svg>`;
}

// ==================== 12 座 2.5D 立体赛博生态建筑（支持 1~5 级阶梯展示） ====================

export function getBuildingIconSvg(type, size = 44, level = 1) {
  const px = Math.max(24, Number(size) || 44);
  const lv = Math.max(1, Math.min(5, Math.floor(Number(level) || 1)));
  const thTiers = getArtMap('TOWNHALL_TIER_SPRITES');
  const bMap = getArtMap('BUILDING_SPRITE_DATA');

  let spriteUri = null;
  if (type === 'townhall') {
    spriteUri = thTiers[lv] || thTiers[String(lv)] || bMap.townhall;
  } else {
    spriteUri = bMap[type];
  }

  if (spriteUri) {
    const auraCol = lv >= 5 ? '#fbbf24' : lv === 4 ? '#f59e0b' : lv === 3 ? '#22d3ee' : '';
    const auraRing = auraCol
      ? `<ellipse cx="32" cy="54" rx="24" ry="7.5" fill="${auraCol}" fill-opacity="${lv >= 5 ? '0.28' : '0.18'}" stroke="${auraCol}" stroke-width="1.2" stroke-opacity="0.72"/>`
      : '';
    return `<svg width="${px}" height="${px}" viewBox="0 0 64 64" class="inline-svg building-sprite-svg" xmlns="http://www.w3.org/2000/svg">
      ${auraRing}
      <image href="${spriteUri}" x="2" y="2" width="60" height="60" preserveAspectRatio="xMidYMid meet"/>
    </svg>`;
  }

  if (type === 'wall') {
    const s = `width="${px}" height="${px}" viewBox="0 0 48 48" class="inline-svg"`;
    const wallPal = [
      null,
      { top: '#dfd2b8', left: '#a98e6a', right: '#806848', stroke: '#543f29', glow: '' },
      { top: '#e2e8f0', left: '#94a3b8', right: '#64748b', stroke: '#334155', glow: '' },
      { top: '#e0f2fe', left: '#475569', right: '#334155', stroke: '#0e7490', glow: '#22d3ee' },
      { top: '#ede9fe', left: '#5b21b6', right: '#3b0764', stroke: '#a855f7', glow: '#c084fc' },
      { top: '#fef9c3', left: '#d97706', right: '#92400e', stroke: '#78350f', glow: '#fbbf24' },
    ][lv];
    const glowLine = wallPal.glow
      ? `<path d="M9 22L24 29.5L39 22" fill="none" stroke="${wallPal.glow}" stroke-width="2.2" stroke-linecap="round"/><circle cx="24" cy="18" r="2.6" fill="${wallPal.glow}"/>`
      : '';
    return `<svg ${s}>
      <polygon points="24,10 42,19 24,28 6,19" fill="${wallPal.top}" stroke="${wallPal.stroke}" stroke-width="1.7" stroke-linejoin="round"/>
      <polygon points="6,19 24,28 24,41 6,32" fill="${wallPal.left}" stroke="${wallPal.stroke}" stroke-width="1.5" stroke-linejoin="round"/>
      <polygon points="42,19 24,28 24,41 42,32" fill="${wallPal.right}" stroke="${wallPal.stroke}" stroke-width="1.5" stroke-linejoin="round"/>
      <polygon points="10,16 16,19 16,14 10,11" fill="${wallPal.top}" stroke="${wallPal.stroke}" stroke-width="1.2"/>
      <polygon points="20,21 26,24 26,19 20,16" fill="${wallPal.top}" stroke="${wallPal.stroke}" stroke-width="1.2"/>
      <polygon points="32,16 38,13 38,18 32,21" fill="${wallPal.left}" stroke="${wallPal.stroke}" stroke-width="1.2"/>
      ${glowLine}
    </svg>`;
  }
  return getIconSvg('shop', px);
}

// ==================== 12 种黑客入侵 / 秘境协议强化图标 ====================

export function getHackIconSvg(effectKeyOrTier = 'gold', size = 40, tierHint = null) {
  const s = `width="${size}" height="${size}" viewBox="0 0 40 40" class="inline-svg"`;
  const isLegacyTier = effectKeyOrTier === 'silver' || effectKeyOrTier === 'gold' || effectKeyOrTier === 'prismatic';
  const tier = tierHint || (isLegacyTier ? effectKeyOrTier : 'gold');
  const key = isLegacyTier ? 'default' : effectKeyOrTier;

  const stroke = tier === 'prismatic' ? '#f0abfc' : tier === 'gold' ? '#fbbf24' : '#38bdf8';
  const accent = tier === 'prismatic' ? '#22d3ee' : tier === 'gold' ? '#fef08a' : '#a3e635';
  const fill = tier === 'prismatic' ? '#3b0f4d' : tier === 'gold' ? '#3d2407' : '#112e47';

  let glyph = '';
  switch (key) {
    case 'startManaBoost':
      glyph = `<rect x="13" y="11" width="14" height="20" rx="2.5" fill="none" stroke="${stroke}" stroke-width="2"/><rect x="17" y="8" width="6" height="3" fill="${accent}"/><path d="M21 14l-5 7h4l-1 6 5-7h-4z" fill="${accent}"/>`;
      break;
    case 'holoClone':
      glyph = `<circle cx="15" cy="15" r="4" fill="${stroke}" opacity="0.55"/><path d="M9 28c0-4 3-6 6-6s6 2 6 6" fill="${stroke}" opacity="0.45"/><circle cx="24" cy="15" r="4.2" fill="${accent}"/><path d="M18 28c0-4 3-6 6-6s6 2 6 6" fill="none" stroke="${accent}" stroke-width="2"/>`;
      break;
    case 'spawnOnDestroy':
      glyph = `<polygon points="20,10 26,15 24,23 16,23 14,15" fill="${accent}" opacity="0.85"/><path d="M10 14l5 3M30 14l-5 3M9 22l6-1M31 22l-6-1M13 28l4-5M27 28l-4-5" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>`;
      break;
    case 'extraPaintedHexes':
      glyph = `<polygon points="20,9 29,14 29,26 20,31 11,26 11,14" fill="${stroke}" fill-opacity="0.22" stroke="${accent}" stroke-width="1.8"/><path d="M14 15l12 10M26 15l-12 10" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>`;
      break;
    case 'openingEmp':
      glyph = `<circle cx="20" cy="20" r="10" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-dasharray="4 3"/><circle cx="20" cy="20" r="5.5" fill="none" stroke="${accent}" stroke-width="2"/><circle cx="20" cy="20" r="2.2" fill="#ffffff"/>`;
      break;
    case 'lootMultiplier':
      glyph = `<circle cx="15" cy="20" r="6" fill="${stroke}" fill-opacity="0.35" stroke="${stroke}" stroke-width="1.8"/><text x="27" y="25" fill="${accent}" font-size="11" font-weight="900" text-anchor="middle" font-family="sans-serif">×2</text>`;
      break;
    case 'heroLifestealShield':
      glyph = `<path d="M20 9l9 3.5v6.5c0 5.5-3.8 9.2-9 11-5.2-1.8-9-5.5-9-11v-6.5L20 9z" fill="${stroke}" fill-opacity="0.24" stroke="${stroke}" stroke-width="2"/><path d="M20 14v10M15 19h10" stroke="${accent}" stroke-width="2.4" stroke-linecap="round"/>`;
      break;
    case 'chainLightning':
      glyph = `<path d="M12 12l7 6-4 4 8 6M28 11l-6 7" fill="none" stroke="${accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.2" fill="${stroke}"/><circle cx="23" cy="28" r="2.2" fill="${stroke}"/>`;
      break;
    case 'globalHaste':
      glyph = `<path d="M11 20h10M16 14l6 6-6 6M22 14l6 6-6 6" fill="none" stroke="${accent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
      break;
    case 'wallDamageMult':
      glyph = `<rect x="11" y="13" width="18" height="14" rx="2" fill="none" stroke="${stroke}" stroke-width="1.8"/><path d="M10 29L30 11" stroke="${accent}" stroke-width="2.8" stroke-linecap="round"/>`;
      break;
    case 'periodicOrbital':
      glyph = `<rect x="17" y="8" width="6" height="16" fill="${accent}" opacity="0.85"/><line x1="20" y1="8" x2="20" y2="25" stroke="#ffffff" stroke-width="2"/><ellipse cx="20" cy="26" rx="10" ry="4" fill="none" stroke="${stroke}" stroke-width="2"/>`;
      break;
    case 'manaRegenPerSec':
      glyph = `<path d="M12 20c0-4 3-6 6-3l4 6c3 3 6 1 6-3s-3-6-6-3l-4 6c3 3 6 1 6-3z" fill="none" stroke="${accent}" stroke-width="2.4" stroke-linecap="round"/>`;
      break;
    default:
      glyph = `<path d="M14 14l5 6-5 6M21 26h7" fill="none" stroke="${accent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
      break;
  }

  return `<svg ${s}>
    <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/>
    <polygon points="20,5.5 32.5,12.8 32.5,27.2 20,34.5 7.5,27.2 7.5,12.8" fill="none" stroke="${accent}" stroke-opacity="0.32" stroke-width="1"/>
    ${glyph}
  </svg>`;
}

// ==================== 温暖赛博生态部落系统图标 ====================

export function getIconSvg(name, size = 18) {
  const s = `width="${size}" height="${size}" viewBox="0 0 24 24" class="inline-svg"`;
  switch (name) {
    case 'gold': // 经典部落亮金币
      return `<svg ${s}><circle cx="12" cy="12" r="9.5" fill="#f59e0b" stroke="#fef08a" stroke-width="1.8"/><circle cx="12" cy="12" r="6.2" fill="#fbbf24" stroke="#b45309" stroke-width="1.2"/><path d="M12 7.5l1.5 3 3.2.5-2.3 2.2.5 3.3L12 15l-2.9 1.5.5-3.3-2.3-2.2 3.2-.5z" fill="#fef9c3"/></svg>`;
    case 'elixir': // 晶莹紫圣水滴
      return `<svg ${s}><path d="M12 2.2C12 2.2 5 10 5 14.8A7 7 0 0 0 19 14.8C19 10 12 2.2 12 2.2z" fill="#d946ef" stroke="#f5d0fe" stroke-width="1.6"/><ellipse cx="9.6" cy="13.5" rx="1.6" ry="3" fill="#fae8ff" opacity="0.7" transform="rotate(-18 9.6 13.5)"/></svg>`;
    case 'gem': // 经典翡翠绿宝石
      return `<svg ${s}><polygon points="12,2 21,8.5 17.5,21 6.5,21 3,8.5" fill="#10b981" stroke="#a7f3d0" stroke-width="1.6" stroke-linejoin="round"/><polygon points="12,5 16.5,9.5 12,18 7.5,9.5" fill="#6ee7b7" opacity="0.68"/></svg>`;
    case 'chip': // 弈子芯片
      return `<svg ${s}><rect x="5" y="5" width="14" height="14" rx="3" fill="#0e7490" stroke="#67e8f9" stroke-width="1.8"/><rect x="9" y="9" width="6" height="6" fill="#22d3ee"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" stroke="#67e8f9" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'xp':
    case 'star': // 首领经验星徽
      return `<svg ${s}><polygon points="12,2 15,8.6 22,9.5 16.8,14.2 18.2,21.2 12,17.7 5.8,21.2 7.2,14.2 2,9.5 9,8.6" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    case 'boss':
    case 'monster': // 守城怪物/BOSS 骷髅战盔徽
      return `<svg ${s}><path d="M5 10c0-4 3.1-7 7-7s7 3 7 7v4.5c0 2.5-1.6 4.4-4 5v1.5H9v-1.5c-2.4-.6-4-2.5-4-5V10z" fill="#e11d48" stroke="#fecdd3" stroke-width="1.5"/><circle cx="9.3" cy="11.8" r="1.7" fill="#fef08a"/><circle cx="14.7" cy="11.8" r="1.7" fill="#fef08a"/><path d="M9.5 17h5" stroke="#fef08a" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'builder': // 部落工程铁锤
      return `<svg ${s}><path d="M13.5 3.5l7 6.5-2.8 2.8-7-6.5 2.8-2.8z" fill="#cbd5e1" stroke="#334155" stroke-width="1.4" stroke-linejoin="round"/><path d="M13 10.5L5.2 18.3l-2.2-2.2 7.8-7.8 2.2 2.2z" fill="#d97706" stroke="#78350f" stroke-width="1.4"/></svg>`;
    case 'sword':
      return `<svg ${s}><path d="M19 3l2 2-10 10-2-2L19 3z" fill="#f8fafc" stroke="#334155" stroke-width="1.4"/><path d="M7 13l4 4M5 19l3-3" stroke="#f59e0b" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    case 'swords': // 经典部落冲突交叉双剑主战按钮图标
      return `<svg ${s}><path d="M4.2 18.2L16.5 3.8l3.7 3.2L8 21.4 4.2 18.2z" fill="#f8fafc" stroke="#7f1d1d" stroke-width="1.4"/><path d="M19.8 18.2L7.5 3.8L3.8 7 16 21.4l3.8-3.2z" fill="#fef08a" stroke="#7f1d1d" stroke-width="1.4"/><circle cx="12" cy="12.6" r="3" fill="#f59e0b" stroke="#fffbeb" stroke-width="1.3"/></svg>`;
    case 'tavern':
    case 'hero': // 英雄金冠盾徽
      return `<svg ${s}><path d="M3.5 17.5L5.5 7l4.5 4.2L12 4.5l2 6.7L18.5 7l2 10.5H3.5z" fill="#fbbf24" stroke="#78350f" stroke-width="1.5" stroke-linejoin="round"/><rect x="4.5" y="18.5" width="15" height="2.6" rx="1.2" fill="#f59e0b" stroke="#78350f" stroke-width="1.1"/><circle cx="12" cy="13.5" r="1.8" fill="#38bdf8"/></svg>`;
    case 'hack':
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#065f46" stroke="#a3e635" stroke-width="1.8"/><path d="M8 9l3 3-3 3M13 15h4" fill="none" stroke="#bef264" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'arena':
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#1e3a8a" stroke="#fbbf24" stroke-width="1.8"/><path d="M7 12h10M12 7v10" stroke="#f43f5e" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="#fde047"/></svg>`;
    case 'shop': // 部落建造工锤木屋图标
      return `<svg ${s}><path d="M3.5 11.5L12 4l8.5 7.5V20a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 20v-8.5z" fill="#b45309" stroke="#fef3c7" stroke-width="1.6" stroke-linejoin="round"/><path d="M2.5 11.5L12 3.2l9.5 8.3" fill="none" stroke="#ef4444" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><rect x="9.5" y="13.5" width="5" height="7.5" rx="1" fill="#fde68a"/></svg>`;
    case 'barracks': // 部落训练营剑盾图标
      return `<svg ${s}><path d="M12 2.5l8 3.5v6c0 5-3.2 8.6-8 10-4.8-1.4-8-5-8-10V6l8-3.5z" fill="#1d4ed8" stroke="#fef08a" stroke-width="1.7"/><path d="M8.5 9.5l7 7M15.5 9.5l-7 7" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'shield':
      return `<svg ${s}><path d="M12 2l8 3v6c0 5.5-3.4 9.6-8 11-4.6-1.4-8-5.5-8-11V5l8-3z" fill="#0284c7" stroke="#bae6fd" stroke-width="1.8"/><path d="M12 6v11" stroke="#fef08a" stroke-width="2"/></svg>`;
    case 'quest': // 部落羊皮卷轴任务图标
      return `<svg ${s}><rect x="5" y="3.5" width="14" height="17" rx="2.5" fill="#fef3c7" stroke="#92400e" stroke-width="1.8"/><path d="M8.5 9.5h7M8.5 13.5l2 2 4.5-4.5" fill="none" stroke="#b45309" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'collect':
      return `<svg ${s}><circle cx="9.5" cy="14" r="5.5" fill="#fbbf24" stroke="#fef08a" stroke-width="1.4"/><path d="M16 4c0 0-4.2 4.6-4.2 7.5a4.2 4.2 0 1 0 8.4 0C20.2 8.6 16 4 16 4z" fill="#d946ef" stroke="#f5d0fe" stroke-width="1.3"/></svg>`;
    case 'audioOn':
      return `<svg ${s}><path d="M4 9h4l5-4v14l-5-4H4V9z" fill="#fef08a"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#fef08a" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'audioOff':
      return `<svg ${s}><path d="M4 9h4l5-4v14l-5-4H4V9z" fill="#94a3b8"/><path d="M16 9l5 6M21 9l-5 6" stroke="#f43f5e" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'settings':
      return `<svg ${s}><circle cx="12" cy="12" r="3.5" fill="none" stroke="#fde68a" stroke-width="2"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" stroke="#fde68a" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'recenter':
      return `<svg ${s}><circle cx="12" cy="12" r="6.5" fill="none" stroke="#fef08a" stroke-width="1.8"/><circle cx="12" cy="12" r="2.2" fill="#4ade80"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="#fef08a" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'trophy':
      return `<svg ${s}><path d="M6 4h12v5a6 6 0 0 1-12 0V4z" fill="#fbbf24" stroke="#fef08a" stroke-width="1.5"/><path d="M6 6H3v2a3 3 0 0 0 3 3M18 6h3v2a3 3 0 0 1-3 3" fill="none" stroke="#fbbf24" stroke-width="1.8"/><path d="M12 15v4M8 20h8" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'reroll':
      return `<svg ${s}><path d="M20 11a8 8 0 1 0 1.5 5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><polygon points="21,4 21,11 14,11" fill="currentColor"/></svg>`;
    default:
      return `<svg ${s}><polygon points="12,3 21,12 12,21 3,12" fill="#fbbf24"/></svg>`;
  }
}

export function getLeagueBadgeSvg(league) {
  const fill = league?.badgeColor || '#fbbf24';
  return `<svg width="26" height="28" viewBox="0 0 28 30"><path d="M14 2l11 4.2v10.2C25 22.4 20.5 26.8 14 28.5 7.5 26.8 3 22.4 3 16.4V6.2L14 2z" fill="${fill}" fill-opacity="0.34" stroke="${fill}" stroke-width="2.1" stroke-linejoin="round"/><polygon points="14,7 16.8,12 22,12.8 18.2,16.4 19.2,21.5 14,18.8 8.8,21.5 9.8,16.4 6,12.8 11.2,12" fill="#fef08a"/></svg>`;
}
