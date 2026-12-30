import type { KnifeModelId, KnifeSkinId } from '../types.ts';

export interface KnifeModelDef {
  id: KnifeModelId;
  name: string;
  icon: string;
  tag: string;
  description: string;
  cost: number;
  damage: number;
  reach: number;
  cooldown: number;
  speedBonus: number; // e.g. 0.15 = +15% move speed while equipped
  inspectLabel: string;
}

export interface KnifeSkinDef {
  id: KnifeSkinId;
  name: string;
  rarity: '经典' | '稀有' | '史诗' | '传说' | '臻藏';
  cost: number;
  swatchCss: string;
  /** Colors used to paint procedural metallic PBR canvas texture */
  colors: [string, string, string];
  emissive: string;
  emissiveIntensity: number;
  metalness: number;
  roughness: number;
  pattern: 'brushed' | 'fade' | 'nebula' | 'web' | 'dragon' | 'crystal' | 'sakura';
}

export const KNIFE_MODELS: KnifeModelDef[] = [
  {
    id: 'tactical',
    name: 'M9 战术刺刀',
    icon: '🗡️',
    tag: '免费初始 · 均衡挥砍',
    description: '军用级锯齿战术匕首，出刀干脆利落，持刀移速 +15%，近战斩击附带高额暴击。',
    cost: 0,
    damage: 58,
    reach: 4.0,
    cooldown: 0.42,
    speedBonus: 0.15,
    inspectLabel: '翻腕亮刃',
  },
  {
    id: 'karambit',
    name: '爪子刀 · 弯刃',
    icon: '🌙',
    tag: '极速连斩 · 指环转刀',
    description: '经典弧形虎爪弯刃！按 F 检视可流畅指环转刀，攻速极快且移速加成 +20%。',
    cost: 150,
    damage: 68,
    reach: 4.1,
    cooldown: 0.34,
    speedBonus: 0.2,
    inspectLabel: '指环高速转刀',
  },
  {
    id: 'butterfly',
    name: '蝴蝶折刀 · 蝶舞',
    icon: '🦋',
    tag: '双柄花式甩刀 · 高暴击',
    description: '双折柄花式蝴蝶刀！切刀与按 F 检视自动表演双柄开合甩刀，致命连击爆发极高。',
    cost: 220,
    damage: 78,
    reach: 4.2,
    cooldown: 0.36,
    speedBonus: 0.22,
    inspectLabel: '花式双柄甩刀',
  },
  {
    id: 'kunai',
    name: '忍具苦无 · 瞬影',
    icon: '🌀',
    tag: '极限攻速 0.28s · 移速 +25%',
    description: '轻盈锋利的忍者苦无！按 F 高速尾环旋转，持刀疾驰移速提升 25%，连斩如风。',
    cost: 260,
    damage: 74,
    reach: 4.3,
    cooldown: 0.28,
    speedBonus: 0.25,
    inspectLabel: '忍环疾风旋转',
  },
  {
    id: 'katana',
    name: '星陨太刀 · 居合',
    icon: '⚔️',
    tag: '超长刀距 · 范围横斩',
    description: '修长优雅的星陨武士太刀！拥有 5.4 米超广斩击范围与重刃破甲伤害，一刀横扫群敌。',
    cost: 320,
    damage: 105,
    reach: 5.4,
    cooldown: 0.48,
    speedBonus: 0.18,
    inspectLabel: '居合拂刃',
  },
  {
    id: 'greatsword',
    name: '烈焰大剑 · 裁决',
    icon: '🔥',
    tag: '145 巨额斩伤 · 5.8m 巨范围',
    description: '传奇符文重剑！右键重斩可瞬间爆发 260+ 毁灭伤害，专克外海「黑胡子海盗王」Boss！',
    cost: 460,
    damage: 145,
    reach: 5.8,
    cooldown: 0.58,
    speedBonus: 0.14,
    inspectLabel: '重剑横举裁决',
  },
];

export const KNIFE_SKINS: KnifeSkinDef[] = [
  {
    id: 'steel',
    name: '战术冷钢',
    rarity: '经典',
    cost: 0,
    swatchCss: 'linear-gradient(135deg, #cfd8e3, #7c8b9c, #3b4654)',
    colors: ['#dce4ee', '#8d9bae', '#465263'],
    emissive: '#000000',
    emissiveIntensity: 0,
    metalness: 0.86,
    roughness: 0.28,
    pattern: 'brushed',
  },
  {
    id: 'fade',
    name: '渐变之色 Fade',
    rarity: '传说',
    cost: 140,
    swatchCss: 'linear-gradient(135deg, #ffe066, #ff5e9c, #7b4dff)',
    colors: ['#ffe066', '#ff5294', '#6d44ff'],
    emissive: '#ff4f9a',
    emissiveIntensity: 0.18,
    metalness: 0.9,
    roughness: 0.18,
    pattern: 'fade',
  },
  {
    id: 'ruby',
    name: '多普勒 · 红宝石',
    rarity: '臻藏',
    cost: 190,
    swatchCss: 'linear-gradient(135deg, #ff3b5c, #b80f3a, #4a0418)',
    colors: ['#ff4769', '#bf0d38', '#420516'],
    emissive: '#e6194b',
    emissiveIntensity: 0.28,
    metalness: 0.92,
    roughness: 0.14,
    pattern: 'nebula',
  },
  {
    id: 'emerald',
    name: '多普勒 · 绿宝石',
    rarity: '臻藏',
    cost: 200,
    swatchCss: 'linear-gradient(135deg, #52ffb8, #12b872, #054229)',
    colors: ['#5cffbe', '#12bd76', '#063d26'],
    emissive: '#10e88a',
    emissiveIntensity: 0.3,
    metalness: 0.92,
    roughness: 0.14,
    pattern: 'nebula',
  },
  {
    id: 'crimson_web',
    name: '深红之网',
    rarity: '史诗',
    cost: 120,
    swatchCss: 'linear-gradient(135deg, #d92626, #7a1010, #1c1014)',
    colors: ['#e02b2b', '#8f1111', '#1a0c10'],
    emissive: '#991111',
    emissiveIntensity: 0.14,
    metalness: 0.78,
    roughness: 0.26,
    pattern: 'web',
  },
  {
    id: 'dragon_gold',
    name: '鎏金龙纹',
    rarity: '传说',
    cost: 210,
    swatchCss: 'linear-gradient(135deg, #fff1a8, #f5b935, #9c5b11)',
    colors: ['#fff2a6', '#f2b129', '#8a4c0b'],
    emissive: '#ffb82e',
    emissiveIntensity: 0.24,
    metalness: 0.94,
    roughness: 0.16,
    pattern: 'dragon',
  },
  {
    id: 'frost_amethyst',
    name: '极光星晶',
    rarity: '臻藏',
    cost: 240,
    swatchCss: 'linear-gradient(135deg, #72f2ff, #6b8cff, #c45eff)',
    colors: ['#70f5ff', '#6085ff', '#c95cff'],
    emissive: '#58b8ff',
    emissiveIntensity: 0.34,
    metalness: 0.88,
    roughness: 0.14,
    pattern: 'crystal',
  },
  {
    id: 'sakura_neon',
    name: '樱花霓虹 Cyber',
    rarity: '臻藏',
    cost: 260,
    swatchCss: 'linear-gradient(135deg, #ff99cc, #ff4da6, #38f2ff)',
    colors: ['#ffaad4', '#ff47a3', '#38f2ff'],
    emissive: '#ff5eb8',
    emissiveIntensity: 0.32,
    metalness: 0.86,
    roughness: 0.15,
    pattern: 'sakura',
  },
];

export function getKnifeModelDef(id: KnifeModelId): KnifeModelDef {
  return KNIFE_MODELS.find((k) => k.id === id) ?? KNIFE_MODELS[0];
}

export function getKnifeSkinDef(id: KnifeSkinId): KnifeSkinDef {
  return KNIFE_SKINS.find((s) => s.id === id) ?? KNIFE_SKINS[0];
}
