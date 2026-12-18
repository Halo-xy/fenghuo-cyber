/**
 * 《烽火部落：赛博之城》高精原画立绘与赛博战术图标库
 * - 8 位金铲铲 S14 赛博之城英雄弈子：内嵌 240×240 一线商业原画立绘（零外链，完美离线单文件兼容）
 * - 12 种黑客入侵强化协议专属高识别度霓虹 SVG 图标
 * - 7 大赛博羁绊几何徽章、5 大赛博战术兵种、2 大协议模块、12 座 2.5D 立体建筑微缩图与统一战术 Dock 图标
 */

import { HERO_PORTRAIT_DATA } from './portrait-art.js';

let _svgUid = 0;
function uid(prefix) {
  _svgUid += 1;
  return `${prefix}_${_svgUid}`;
}

export const COST_META = {
  1: { name: '1费·标准', color: '#94a3b8', glow: 'rgba(148,163,184,0.45)', bgTop: '#162033', bgBot: '#090e1a' },
  2: { name: '2费·精良', color: '#34d399', glow: 'rgba(52,211,153,0.52)', bgTop: '#0d2b28', bgBot: '#061317' },
  3: { name: '3费·稀有', color: '#38bdf8', glow: 'rgba(56,189,248,0.55)', bgTop: '#0d2540', bgBot: '#071122' },
  4: { name: '4费·史诗', color: '#c084fc', glow: 'rgba(192,132,252,0.58)', bgTop: '#26133d', bgBot: '#0e071c' },
  5: { name: '5费·传说', color: '#fbbf24', glow: 'rgba(251,191,36,0.65)', bgTop: '#332008', bgBot: '#120a05' },
};

const HERO_RIM_COLOR = {
  poppy: '#ff3d9a',
  jinx: '#ec4899',
  vayne: '#38bdf8',
  leona: '#fbbf24',
  zeri: '#a3e635',
  neeko: '#c084fc',
  kobuko: '#fb7185',
  garen: '#fbbf24',
};

// ==================== 8 位金铲铲 S14 赛博之城英雄高精原画立绘 ====================

export function getHeroPortraitSvg(heroId, size = 76) {
  const px = Math.max(24, Number(size) || 76);
  const dataUri = HERO_PORTRAIT_DATA[heroId];
  const rim = HERO_RIM_COLOR[heroId] || '#22d3ee';
  const p = uid(heroId || 'h');

  if (dataUri) {
    return `<svg width="${px}" height="${px}" viewBox="0 0 128 128" class="inline-svg hero-portrait-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="${p}_vig" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#050814" stop-opacity="0.16"/>
          <stop offset="68%" stop-color="#050814" stop-opacity="0"/>
          <stop offset="100%" stop-color="#050814" stop-opacity="0.58"/>
        </linearGradient>
        <linearGradient id="${p}_shine" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
          <stop offset="32%" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect width="128" height="128" fill="#070c17"/>
      <image href="${dataUri}" x="0" y="0" width="128" height="128" preserveAspectRatio="xMidYMid slice"/>
      <rect width="128" height="128" fill="url(#${p}_vig)"/>
      <rect width="128" height="128" fill="url(#${p}_shine)"/>
      <rect x="1.5" y="1.5" width="125" height="125" fill="none" stroke="${rim}" stroke-width="2" stroke-opacity="0.36"/>
    </svg>`;
  }

  return getIconSvg('hero', px);
}

// ==================== 7 大赛博羁绊几何徽章 SVG ====================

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
      return `<svg ${s}><polygon points="12,3 21,12 12,21 3,12" fill="#22d3ee"/></svg>`;
  }
}

// ==================== 赛博风格 5 大战术兵种与 2 大协议模块（立体机甲涂装风） ====================

export function getTroopIconSvg(troopId, size = 40) {
  const s = `width="${size}" height="${size}" viewBox="0 0 48 48" class="inline-svg"`;
  const p = uid(troopId || 'tr');
  switch (troopId) {
    case 'barbarian': // 赛博突击兵
      return `<svg ${s}>
        <defs>
          <radialGradient id="${p}_bg" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#153552"/><stop offset="100%" stop-color="#070d1a"/></radialGradient>
          <linearGradient id="${p}_blade" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="50%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#0284c7"/></linearGradient>
        </defs>
        <rect width="48" height="48" rx="6" fill="url(#${p}_bg)"/>
        <path d="M35 6 L43 10 L35 34 L29 31 Z" fill="url(#${p}_blade)" opacity="0.92"/>
        <path d="M7 48 L12 31 L24 27 L36 31 L41 48 Z" fill="#1e293b" stroke="#38bdf8" stroke-width="1.5"/>
        <path d="M14 23 C14 11, 34 11, 34 23 L32 32 L16 32 Z" fill="#334155" stroke="#0f172a" stroke-width="1.6"/>
        <path d="M18 11 L24 6 L30 11" fill="#fbbf24"/>
        <polygon points="15,19 33,19 31,26 17,26" fill="#06b6d4" stroke="#bae6fd" stroke-width="1.2"/>
        <line x1="18" y1="22" x2="29" y2="22" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;
    case 'archer': // 霓虹狙手
      return `<svg ${s}>
        <defs>
          <radialGradient id="${p}_bg" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#3b124d"/><stop offset="100%" stop-color="#0a0717"/></radialGradient>
        </defs>
        <rect width="48" height="48" rx="6" fill="url(#${p}_bg)"/>
        <path d="M6 23 L42 23" stroke="#22d3ee" stroke-width="1.2" stroke-dasharray="3 2" opacity="0.55"/>
        <path d="M9 48 L14 31 L24 28 L34 31 L39 48 Z" fill="#1e1b4b" stroke="#f472b6" stroke-width="1.5"/>
        <path d="M13 24 C13 11, 35 11, 35 24 L31 33 L17 33 Z" fill="#2e1065" stroke="#ec4899" stroke-width="1.5"/>
        <path d="M15 21 L33 21 L30 27 L18 27 Z" fill="#0f172a" stroke="#f43f5e" stroke-width="1.2"/>
        <circle cx="26" cy="24" r="3.4" fill="#ff2e93"/>
        <circle cx="26" cy="24" r="1.4" fill="#fff"/>
        <path d="M36 9 Q43 24 36 39" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    case 'giant': // 重装机甲
      return `<svg ${s}>
        <defs>
          <radialGradient id="${p}_bg" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#3d2409"/><stop offset="100%" stop-color="#0d0a08"/></radialGradient>
        </defs>
        <rect width="48" height="48" rx="6" fill="url(#${p}_bg)"/>
        <path d="M4 48 L8 25 L24 21 L40 25 L44 48 Z" fill="#1e293b" stroke="#f59e0b" stroke-width="1.8"/>
        <path d="M10 25 L18 28 L17 48 L6 48 Z" fill="#334155"/>
        <path d="M38 25 L30 28 L31 48 L42 48 Z" fill="#334155"/>
        <rect x="13" y="9" width="22" height="17" rx="4" fill="#475569" stroke="#fbbf24" stroke-width="1.8"/>
        <rect x="16" y="15" width="16" height="5" rx="1.5" fill="#fb923c"/>
        <rect x="19" y="16.5" width="10" height="2" fill="#fef08a"/>
        <polygon points="24,30 29,36 24,42 19,36" fill="#22d3ee" stroke="#fef08a" stroke-width="1.4"/>
      </svg>`;
    case 'goblin': // 数据窃贼
      return `<svg ${s}>
        <defs>
          <radialGradient id="${p}_bg" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#0e3b25"/><stop offset="100%" stop-color="#060f0c"/></radialGradient>
        </defs>
        <rect width="48" height="48" rx="6" fill="url(#${p}_bg)"/>
        <path d="M9 48 L15 31 L33 31 L39 48 Z" fill="#064e3b" stroke="#a3e635" stroke-width="1.5"/>
        <path d="M12 29 L16 12 L24 8 L32 12 L36 29 L24 35 Z" fill="#14532d" stroke="#a3e635" stroke-width="1.6"/>
        <polygon points="16,22 23,24 18,27" fill="#d9f99d"/>
        <polygon points="32,22 25,24 30,27" fill="#d9f99d"/>
        <polygon points="35,10 42,14 39,21 32,17" fill="#fbbf24" stroke="#fef08a" stroke-width="1.2"/>
      </svg>`;
    case 'wallbreaker': // 脉冲爆破手
      return `<svg ${s}>
        <defs>
          <radialGradient id="${p}_bg" cx="50%" cy="50%" r="62%"><stop offset="0%" stop-color="#4c0d24"/><stop offset="100%" stop-color="#0a0610"/></radialGradient>
        </defs>
        <rect width="48" height="48" rx="6" fill="url(#${p}_bg)"/>
        <circle cx="24" cy="24" r="15" fill="#1e293b" stroke="#f43f5e" stroke-width="2"/>
        <circle cx="24" cy="24" r="9.5" fill="#0f172a" stroke="#fbbf24" stroke-width="1.8" stroke-dasharray="5 3"/>
        <circle cx="24" cy="24" r="4.8" fill="#22d3ee"/>
        <circle cx="24" cy="24" r="2" fill="#ffffff"/>
        <path d="M24 4v6M24 38v6M4 24h6M38 24h6" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    default:
      return getIconSvg('sword', size);
  }
}

export function getSpellIconSvg(spellId, size = 40) {
  const s = `width="${size}" height="${size}" viewBox="0 0 48 48" class="inline-svg"`;
  if (spellId === 'rage') {
    return `<svg ${s}>
      <polygon points="24,4 42,14 42,34 24,44 6,34 6,14" fill="#2e1065" stroke="#c084fc" stroke-width="2.2"/>
      <polygon points="24,9 37,16.5 37,31.5 24,39 11,31.5 11,16.5" fill="#7e22ce" opacity="0.55"/>
      <path d="M26 11 L16 26 H23 L21 37 L33 22 H26 Z" fill="#fde047" stroke="#f43f5e" stroke-width="1.3" stroke-linejoin="round"/>
    </svg>`;
  }
  return `<svg ${s}>
    <polygon points="24,4 42,14 42,34 24,44 6,34 6,14" fill="#064e3b" stroke="#34d399" stroke-width="2.2"/>
    <polygon points="24,9 37,16.5 37,31.5 24,39 11,31.5 11,16.5" fill="#10b981" opacity="0.45"/>
    <path d="M20.5 14h7v6.5H34v7h-6.5V34h-7v-6.5H14v-7h6.5z" fill="#ecfdf5" stroke="#6ee7b7" stroke-width="1.2"/>
  </svg>`;
}

// ==================== 12 大赛博建筑 2.5D 微型等距立体缩略图 ====================

export function getBuildingIconSvg(type, size = 34) {
  const s = `width="${size}" height="${size}" viewBox="0 0 40 40" class="inline-svg"`;
  switch (type) {
    case 'townhall':
      return `<svg ${s}>
        <polygon points="20,24 35,31 20,38 5,31" fill="#0f172a" stroke="#22d3ee" stroke-width="1.3"/>
        <polygon points="10,29 20,34 20,16 10,12" fill="#1e293b" stroke="#0b1220" stroke-width="1"/>
        <polygon points="30,29 20,34 20,16 30,12" fill="#0f172a" stroke="#0b1220" stroke-width="1"/>
        <polygon points="20,7 30,12 20,17 10,12" fill="#334155" stroke="#67e8f9" stroke-width="1.2"/>
        <polygon points="20,2 25,10 20,15 15,10" fill="#22d3ee" stroke="#fef08a" stroke-width="1.2"/>
      </svg>`;
    case 'goldmine':
      return `<svg ${s}>
        <polygon points="20,25 35,32 20,38 5,32" fill="#172033" stroke="#fbbf24" stroke-width="1.2"/>
        <polygon points="9,30 20,35 20,21 9,16" fill="#334155"/>
        <polygon points="31,30 20,35 20,21 31,16" fill="#1e293b"/>
        <polygon points="20,11 31,16 20,21 9,16" fill="#475569" stroke="#fbbf24" stroke-width="1"/>
        <polygon points="20,4 26,15 20,18 14,15" fill="#f59e0b" stroke="#fef08a" stroke-width="1.2"/>
        <circle cx="20" cy="27" r="3.2" fill="#fde047"/>
      </svg>`;
    case 'collector':
      return `<svg ${s}>
        <polygon points="20,25 35,32 20,38 5,32" fill="#1a112c" stroke="#e879f9" stroke-width="1.2"/>
        <ellipse cx="20" cy="29" rx="9" ry="4.2" fill="#3b0764" stroke="#e879f9" stroke-width="1.2"/>
        <rect x="11" y="13" width="18" height="16" fill="#581c87" opacity="0.88"/>
        <rect x="14" y="16" width="12" height="12" fill="#d946ef" opacity="0.82"/>
        <ellipse cx="20" cy="13" rx="9" ry="4.2" fill="#334155" stroke="#67e8f9" stroke-width="1.2"/>
        <line x1="20" y1="5" x2="20" y2="12" stroke="#67e8f9" stroke-width="2" stroke-linecap="round"/>
        <circle cx="20" cy="5" r="2.2" fill="#f5d0fe"/>
      </svg>`;
    case 'goldstorage':
      return `<svg ${s}>
        <polygon points="20,25 35,32 20,38 5,32" fill="#162033" stroke="#fbbf24" stroke-width="1.2"/>
        <polygon points="8,29 20,35 20,17 8,12" fill="#b45309"/>
        <polygon points="32,29 20,35 20,17 32,12" fill="#78350f"/>
        <polygon points="20,6 32,12 20,18 8,12" fill="#fbbf24" stroke="#fef08a" stroke-width="1.2"/>
        <path d="M12 20l5 2.5M28 20l-5 2.5" stroke="#fef08a" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;
    case 'elixirstorage':
      return `<svg ${s}>
        <polygon points="20,26 35,32 20,38 5,32" fill="#1a102e" stroke="#c084fc" stroke-width="1.2"/>
        <circle cx="20" cy="20" r="10.5" fill="#4c1d95" stroke="#e879f9" stroke-width="1.6"/>
        <circle cx="18" cy="18" r="6.2" fill="#d946ef" opacity="0.85"/>
        <ellipse cx="20" cy="21" rx="13.5" ry="4" fill="none" stroke="#38bdf8" stroke-width="1.6"/>
        <circle cx="16" cy="15" r="2" fill="#ffffff" opacity="0.75"/>
      </svg>`;
    case 'barracks':
      return `<svg ${s}>
        <polygon points="20,25 36,32 20,38 4,32" fill="#101d33" stroke="#38bdf8" stroke-width="1.2"/>
        <polygon points="8,30 20,35 20,19 8,14" fill="#1e293b"/>
        <polygon points="32,30 20,35 20,19 32,14" fill="#0f172a"/>
        <polygon points="20,7 33,14 20,20 7,14" fill="#0284c7" stroke="#bae6fd" stroke-width="1.2"/>
        <polygon points="20,11 25,14 20,17 15,14" fill="#fde047"/>
      </svg>`;
    case 'lab':
      return `<svg ${s}>
        <polygon points="20,25 35,32 20,38 5,32" fill="#0d1e30" stroke="#22d3ee" stroke-width="1.2"/>
        <polygon points="9,30 20,35 20,18 9,13" fill="#1e293b"/>
        <polygon points="31,30 20,35 20,18 31,13" fill="#0f172a"/>
        <polygon points="20,8 31,13 20,18 9,13" fill="#0e7490" stroke="#a3e635" stroke-width="1.2"/>
        <circle cx="20" cy="12" r="4.2" fill="#22d3ee" stroke="#ecfccb" stroke-width="1.2"/>
      </svg>`;
    case 'wall':
      return `<svg ${s}>
        <polygon points="7,14 14,17 14,32 7,29" fill="#334155" stroke="#94a3b8" stroke-width="1.2"/>
        <polygon points="26,14 33,17 33,32 26,29" fill="#334155" stroke="#94a3b8" stroke-width="1.2"/>
        <polygon points="14,18 26,18 26,29 14,29" fill="#22d3ee" opacity="0.38"/>
        <line x1="14" y1="20" x2="26" y2="20" stroke="#67e8f9" stroke-width="2"/>
        <line x1="14" y1="26" x2="26" y2="26" stroke="#67e8f9" stroke-width="2"/>
        <circle cx="10.5" cy="13" r="2.2" fill="#22d3ee"/>
        <circle cx="29.5" cy="13" r="2.2" fill="#22d3ee"/>
      </svg>`;
    case 'cannon':
      return `<svg ${s}>
        <polygon points="20,25 35,32 20,38 5,32" fill="#182236" stroke="#38bdf8" stroke-width="1.2"/>
        <polygon points="12,28 20,32 28,28 20,24" fill="#334155"/>
        <path d="M12 22 L31 11 L34 17 L15 28 Z" fill="#0f172a" stroke="#22d3ee" stroke-width="1.8"/>
        <circle cx="32.5" cy="14" r="3" fill="#67e8f9"/>
      </svg>`;
    case 'archertower':
      return `<svg ${s}>
        <polygon points="20,28 33,34 20,38 7,34" fill="#151f33" stroke="#f43f5e" stroke-width="1.2"/>
        <polygon points="14,33 17,12 23,12 26,33" fill="#1e293b" stroke="#64748b" stroke-width="1.2"/>
        <polygon points="20,7 30,11 20,15 10,11" fill="#0f172a" stroke="#f43f5e" stroke-width="1.5"/>
        <line x1="25" y1="11" x2="36" y2="6" stroke="#fb7185" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    case 'mortar':
      return `<svg ${s}>
        <polygon points="20,26 35,32 20,38 5,32" fill="#1f1526" stroke="#fbbf24" stroke-width="1.2"/>
        <ellipse cx="20" cy="29" rx="10" ry="4.5" fill="#334155" stroke="#fbbf24" stroke-width="1.4"/>
        <path d="M13 27 L16 11 H26 L23 27 Z" fill="#1e293b" stroke="#f43f5e" stroke-width="1.8"/>
        <ellipse cx="21" cy="11" rx="5.2" ry="2.4" fill="#e879f9"/>
      </svg>`;
    case 'wizardtower':
      return `<svg ${s}>
        <polygon points="20,28 33,34 20,38 7,34" fill="#1c1538" stroke="#c084fc" stroke-width="1.2"/>
        <polygon points="13,33 16,16 24,16 27,33" fill="#312e81" stroke="#c084fc" stroke-width="1.4"/>
        <circle cx="20" cy="11" r="6" fill="#22d3ee" stroke="#e0f2fe" stroke-width="1.5"/>
        <path d="M10 11l4 1M26 12l4-1M20 2v3" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;
    default:
      return getIconSvg('shop', size);
  }
}

// ==================== 12 种黑客入侵协议专属高识别度霓虹图标 ====================

export function getHackIconSvg(effectKeyOrTier = 'gold', size = 40, tierHint = null) {
  const s = `width="${size}" height="${size}" viewBox="0 0 40 40" class="inline-svg"`;
  const isLegacyTier = effectKeyOrTier === 'silver' || effectKeyOrTier === 'gold' || effectKeyOrTier === 'prismatic';
  const tier = tierHint || (isLegacyTier ? effectKeyOrTier : 'gold');
  const key = isLegacyTier ? 'default' : effectKeyOrTier;

  const stroke = tier === 'prismatic' ? '#f0abfc' : tier === 'gold' ? '#fbbf24' : '#38bdf8';
  const accent = tier === 'prismatic' ? '#22d3ee' : tier === 'gold' ? '#fef08a' : '#a3e635';
  const fill = tier === 'prismatic' ? '#2d0a3b' : tier === 'gold' ? '#2b1804' : '#09243b';

  let glyph = '';
  switch (key) {
    case 'startManaBoost': // 满蓝超载电池
      glyph = `<rect x="13" y="11" width="14" height="20" rx="2.5" fill="none" stroke="${stroke}" stroke-width="2"/><rect x="17" y="8" width="6" height="3" fill="${accent}"/><path d="M21 14l-5 7h4l-1 6 5-7h-4z" fill="${accent}"/>`;
      break;
    case 'holoClone': // 全息双影分身
      glyph = `<circle cx="15" cy="15" r="4" fill="${stroke}" opacity="0.55"/><path d="M9 28c0-4 3-6 6-6s6 2 6 6" fill="${stroke}" opacity="0.45"/><circle cx="24" cy="15" r="4.2" fill="${accent}"/><path d="M18 28c0-4 3-6 6-6s6 2 6 6" fill="none" stroke="${accent}" stroke-width="2"/>`;
      break;
    case 'spawnOnDestroy': // 暗网机械虫群
      glyph = `<polygon points="20,10 26,15 24,23 16,23 14,15" fill="${accent}" opacity="0.85"/><path d="M10 14l5 3M30 14l-5 3M9 22l6-1M31 22l-6-1M13 28l4-5M27 28l-4-5" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>`;
      break;
    case 'extraPaintedHexes': // 街头涂鸦喷漆星阵
      glyph = `<polygon points="20,9 29,14 29,26 20,31 11,26 11,14" fill="${stroke}" fill-opacity="0.22" stroke="${accent}" stroke-width="1.8"/><path d="M14 15l12 10M26 15l-12 10" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>`;
      break;
    case 'openingEmp': // EMP 电磁脉冲震荡环
      glyph = `<circle cx="20" cy="20" r="10" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-dasharray="4 3"/><circle cx="20" cy="20" r="5.5" fill="none" stroke="${accent}" stroke-width="2"/><circle cx="20" cy="20" r="2.2" fill="#ffffff"/>`;
      break;
    case 'lootMultiplier': // 黑市芯片×2双倍赏金徽章
      glyph = `<rect x="10" y="12" width="12" height="12" rx="2" fill="${stroke}" fill-opacity="0.32" stroke="${stroke}" stroke-width="1.8"/><rect x="13.5" y="15.5" width="5" height="5" fill="${accent}"/><text x="27" y="25" fill="${accent}" font-size="11" font-weight="900" text-anchor="middle" font-family="sans-serif">×2</text>`;
      break;
    case 'heroLifestealShield': // 纳米吸血护盾
      glyph = `<path d="M20 9l9 3.5v6.5c0 5.5-3.8 9.2-9 11-5.2-1.8-9-5.5-9-11v-6.5L20 9z" fill="${stroke}" fill-opacity="0.24" stroke="${stroke}" stroke-width="2"/><path d="M20 14v10M15 19h10" stroke="${accent}" stroke-width="2.4" stroke-linecap="round"/>`;
      break;
    case 'chainLightning': // 高压连锁电弧
      glyph = `<path d="M12 12l7 6-4 4 8 6M28 11l-6 7" fill="none" stroke="${accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.2" fill="${stroke}"/><circle cx="23" cy="28" r="2.2" fill="${stroke}"/><circle cx="28" cy="11" r="2.2" fill="#fff"/>`;
      break;
    case 'globalHaste': // 全局超频双疾风箭
      glyph = `<path d="M11 20h10M16 14l6 6-6 6M22 14l6 6-6 6" fill="none" stroke="${accent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
      break;
    case 'wallDamageMult': // 破壁激光熔解准星
      glyph = `<rect x="11" y="13" width="18" height="14" rx="2" fill="none" stroke="${stroke}" stroke-width="1.8"/><path d="M11 20h18M20 13v14" stroke="${stroke}" stroke-width="1.2" opacity="0.5"/><path d="M10 29L30 11" stroke="${accent}" stroke-width="2.8" stroke-linecap="round"/>`;
      break;
    case 'periodicOrbital': // 轨道天基激光炮
      glyph = `<rect x="17" y="8" width="6" height="16" fill="${accent}" opacity="0.85"/><line x1="20" y1="8" x2="20" y2="25" stroke="#ffffff" stroke-width="2"/><ellipse cx="20" cy="26" rx="10" ry="4" fill="none" stroke="${stroke}" stroke-width="2"/>`;
      break;
    case 'manaRegenPerSec': // 无限回能聚能环
      glyph = `<path d="M12 20c0-4 3-6 6-3l4 6c3 3 6 1 6-3s-3-6-6-3l-4 6c-3 3-6 1-6-3z" fill="none" stroke="${accent}" stroke-width="2.4" stroke-linecap="round"/>`;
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

// ==================== 统一线面结合赛博战术系统图标 ====================

export function getIconSvg(name, size = 18) {
  const s = `width="${size}" height="${size}" viewBox="0 0 24 24" class="inline-svg"`;
  switch (name) {
    case 'gold':
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#f59e0b" stroke="#fef08a" stroke-width="1.6"/><path d="M12 7v10M9 10h6M9 14h6" stroke="#451a03" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'elixir':
      return `<svg ${s}><polygon points="12,2 20,12 12,22 4,12" fill="#d946ef" stroke="#f5d0fe" stroke-width="1.6"/><polygon points="12,6 16,12 12,18 8,12" fill="#a21caf"/></svg>`;
    case 'gem':
      return `<svg ${s}><polygon points="12,2 21,9 17,21 7,21 3,9" fill="#10b981" stroke="#a7f3d0" stroke-width="1.6"/><polygon points="12,5 16,10 12,18 8,10" fill="#6ee7b7" opacity="0.65"/></svg>`;
    case 'chip':
      return `<svg ${s}><rect x="5" y="5" width="14" height="14" rx="2.5" fill="#0e7490" stroke="#67e8f9" stroke-width="1.8"/><rect x="9" y="9" width="6" height="6" fill="#22d3ee"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" stroke="#67e8f9" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'builder':
      return `<svg ${s}><path d="M14 4l6 6-2 2-6-6 2-2z" fill="#38bdf8" stroke="#082f49" stroke-width="1.5"/><path d="M13 11L5 19l-2-2 8-8 2 2z" fill="#fbbf24" stroke="#451a03" stroke-width="1.5"/></svg>`;
    case 'sword':
      return `<svg ${s}><path d="M19 3l2 2-10 10-2-2L19 3z" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.4"/><path d="M7 13l4 4M5 19l3-3" stroke="#22d3ee" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    case 'swords': // 粗轮廓赛博双脉冲刃主 CTA 图标
      return `<svg ${s}><path d="M4 18.5L16.5 3.5l4 3L8 21.5 4 18.5z" fill="#ffffff" stroke="#881337" stroke-width="1.3"/><path d="M20 18.5L7.5 3.5l-4 3L16 21.5 20 18.5z" fill="#fde047" stroke="#881337" stroke-width="1.3"/><polygon points="12,8.5 16,13 12,17.5 8,13" fill="#22d3ee" stroke="#ffffff" stroke-width="1.4"/></svg>`;
    case 'tavern':
    case 'hero':
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#1e1b4b" stroke="#e879f9" stroke-width="1.9"/><polygon points="12,6.2 14.3,10.8 19.4,11.5 15.6,15 16.6,20 12,17.5 7.4,20 8.4,15 4.6,11.5 9.7,10.8" fill="#fbbf24" stroke="#fef08a" stroke-width="0.7"/></svg>`;
    case 'hack':
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#064e3b" stroke="#a3e635" stroke-width="1.8"/><path d="M8 9l3 3-3 3M13 15h4" fill="none" stroke="#bef264" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'arena':
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#1e1b4b" stroke="#38bdf8" stroke-width="1.8"/><path d="M7 12h10M12 7v10" stroke="#f43f5e" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="#fde047"/></svg>`;
    case 'shop': // 统一六边形赛博构造工坊图标
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#0f233a" stroke="#22d3ee" stroke-width="1.9"/><polygon points="12,6.5 17.5,9.5 12,12.5 6.5,9.5" fill="#67e8f9"/><polygon points="6.5,11 11.4,13.6 11.4,18.2 6.5,15.6" fill="#0ea5e9"/><polygon points="17.5,11 12.6,13.6 12.6,18.2 17.5,15.6" fill="#38bdf8" opacity="0.7"/></svg>`;
    case 'barracks': // 统一六边形赛博战术兵徽图标
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#0f233a" stroke="#38bdf8" stroke-width="1.9"/><path d="M12 6.5L17.5 10v4.8c0 3-2.3 5.1-5.5 6.2-3.2-1.1-5.5-3.2-5.5-6.2V10L12 6.5z" fill="#22d3ee" fill-opacity="0.35" stroke="#bae6fd" stroke-width="1.5"/><path d="M12 9.5v6.5M9.2 12.5h5.6" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'shield':
      return `<svg ${s}><path d="M12 2l8 3v6c0 5.5-3.4 9.6-8 11-4.6-1.4-8-5.5-8-11V5l8-3z" fill="#0284c7" stroke="#bae6fd" stroke-width="1.8"/><path d="M12 6v11" stroke="#fef08a" stroke-width="2"/></svg>`;
    case 'quest': // 统一六边形赛博指令勋章图标
      return `<svg ${s}><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#1e2236" stroke="#fbbf24" stroke-width="1.9"/><path d="M8.5 12.5l2.5 2.5 5-5.5" fill="none" stroke="#fde047" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'collect':
      return `<svg ${s}><polygon points="9,8 14,11 14,17 9,20 4,17 4,11" fill="#fbbf24" stroke="#fef08a" stroke-width="1.3"/><polygon points="16,4 21,10 16,16 11,10" fill="#e879f9" stroke="#f5d0fe" stroke-width="1.3"/></svg>`;
    case 'audioOn':
      return `<svg ${s}><path d="M4 9h4l5-4v14l-5-4H4V9z" fill="#67e8f9"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#67e8f9" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'audioOff':
      return `<svg ${s}><path d="M4 9h4l5-4v14l-5-4H4V9z" fill="#64748b"/><path d="M16 9l5 6M21 9l-5 6" stroke="#f43f5e" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'settings':
      return `<svg ${s}><circle cx="12" cy="12" r="3.5" fill="none" stroke="#67e8f9" stroke-width="2"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" stroke="#67e8f9" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'recenter':
      return `<svg ${s}><circle cx="12" cy="12" r="6.5" fill="none" stroke="#67e8f9" stroke-width="1.8"/><circle cx="12" cy="12" r="2.2" fill="#22d3ee"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="#67e8f9" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'trophy':
      return `<svg ${s}><path d="M6 4h12v5a6 6 0 0 1-12 0V4z" fill="#fbbf24" stroke="#fef08a" stroke-width="1.5"/><path d="M6 6H3v2a3 3 0 0 0 3 3M18 6h3v2a3 3 0 0 1-3 3" fill="none" stroke="#fbbf24" stroke-width="1.8"/><path d="M12 15v4M8 20h8" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'reroll':
      return `<svg ${s}><path d="M20 11a8 8 0 1 0 1.5 5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><polygon points="21,4 21,11 14,11" fill="currentColor"/></svg>`;
    default:
      return `<svg ${s}><polygon points="12,3 21,12 12,21 3,12" fill="#22d3ee"/></svg>`;
  }
}

export function getLeagueBadgeSvg(league) {
  const fill = league?.badgeColor || '#38bdf8';
  return `<svg width="26" height="28" viewBox="0 0 28 30"><polygon points="14,2 25,7 25,18 14,28 3,18 3,7" fill="${fill}" fill-opacity="0.28" stroke="${fill}" stroke-width="2"/><polygon points="14,7 17,12 22,12.8 18,16.5 19,21.5 14,18.8 9,21.5 10,16.5 6,12.8 11,12" fill="#fef08a"/></svg>`;
}
