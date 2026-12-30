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
  speedBonus: number;
  inspectLabel: string;
}

export interface KnifeSkinDef {
  id: KnifeSkinId;
  name: string;
  rarity: '经典' | '史诗' | '传说' | '臻藏' | '神话';
  cost: number;
  swatchCss: string;
  /** Primary / Mid / Accent colors for 512px PBR art texture & edge glow */
  colors: [string, string, string];
  emissive: string;
  emissiveIntensity: number;
  edgeGlowColor: string;
  hiltColor: string;
  guardColor: string;
  metalness: number;
  roughness: number;
  /** Animated UV flow speed (0 = static metallic finish, >0 = flowing energy/plasma!) */
  flowSpeed: number;
  pattern:
    | 'brushed'
    | 'blue_gem'
    | 'marble_fade'
    | 'rgx_cyber'
    | 'kuronami'
    | 'reaver'
    | 'champions'
    | 'printstream'
    | 'nebula'
    | 'fade';
}

export const KNIFE_MODELS: KnifeModelDef[] = [
  {
    id: 'tactical',
    name: 'M9 战术刺刀',
    icon: '🗡️',
    tag: '免费初始 · 抛刀接刃检视',
    description: '军用级锯齿战术匕首，持刀移速 +15%。按 F 触发空中抛刀反手接刃花式检视！',
    cost: 0,
    damage: 58,
    reach: 4.0,
    cooldown: 0.42,
    speedBonus: 0.15,
    inspectLabel: '抛刀反手接刃',
  },
  {
    id: 'karambit',
    name: '爪子刀 · 弯刃',
    icon: '🌙',
    tag: '极速连斩 · 6圈指环陀螺转刀',
    description: 'CS2/瓦罗兰特人气王！按 F 表演三段式指环陀螺转刀 → 抛接亮刃，移速 +20%！',
    cost: 150,
    damage: 68,
    reach: 4.1,
    cooldown: 0.34,
    speedBonus: 0.2,
    inspectLabel: '三段指环陀螺转刀',
  },
  {
    id: 'butterfly',
    name: '蝴蝶折刀 · 蝶舞',
    icon: '🦋',
    tag: '四段Y2K花式甩刀 · 高暴击',
    description: '双折柄花式蝴蝶刀！按 F 演绎 Y2K 翻转 → 空中扇形甩柄 → 双声脆响收刃！',
    cost: 220,
    damage: 78,
    reach: 4.2,
    cooldown: 0.36,
    speedBonus: 0.22,
    inspectLabel: '四段Y2K花式甩刀',
  },
  {
    id: 'kunai',
    name: '忍具苦无 · 瞬影',
    icon: '🌀',
    tag: '0.28s 极限攻速 · 1080°忍环旋风',
    description: '忍者苦无！按 F 触发 1080° 尾环疾风旋转 + 抛接反握，持刀移速飙升 +25%！',
    cost: 260,
    damage: 74,
    reach: 4.3,
    cooldown: 0.28,
    speedBonus: 0.25,
    inspectLabel: '1080°忍环旋风',
  },
  {
    id: 'katana',
    name: '星陨太刀 · 居合',
    icon: '⚔️',
    tag: '5.4m 超长居合 · 八字剑花检视',
    description: '修长武士太刀！按 F 施展居合拔刀 → 凌空八字剑花 → 寒芒拂刃，横扫群敌！',
    cost: 320,
    damage: 105,
    reach: 5.4,
    cooldown: 0.48,
    speedBonus: 0.18,
    inspectLabel: '居合八字剑花',
  },
  {
    id: 'greatsword',
    name: '烈焰大剑 · 裁决',
    icon: '🔥',
    tag: '145 巨额斩伤 · 5.8m 毁灭重斩',
    description: '传奇符文重剑！按 F 凌空大回环斩光检视，右键重斩爆发 260+ 专克海盗王 Boss！',
    cost: 460,
    damage: 145,
    reach: 5.8,
    cooldown: 0.58,
    speedBonus: 0.14,
    inspectLabel: '大回环裁决亮刃',
  },
];

export const KNIFE_SKINS: KnifeSkinDef[] = [
  {
    id: 'kuronami',
    name: '黑波 · 幽蓝浪刃',
    rarity: '神话',
    cost: 220,
    swatchCss: 'linear-gradient(135deg, #0c1428, #1c4e80, #5cf2ff)',
    colors: ['#0d162a', '#1b5a8a', '#64f5ff'],
    emissive: '#22c8ff',
    emissiveIntensity: 0.42,
    edgeGlowColor: '#7cf7ff',
    hiltColor: '#121826',
    guardColor: '#90c8e8',
    metalness: 0.9,
    roughness: 0.15,
    flowSpeed: 0.35,
    pattern: 'kuronami',
  },
  {
    id: 'rgx_cyber',
    name: 'RGX 11z · 霓虹超频',
    rarity: '神话',
    cost: 240,
    swatchCss: 'linear-gradient(135deg, #12151e, #00f5a0, #00d9f5, #ff3cac)',
    colors: ['#161a24', '#00f5b4', '#ff3cac'],
    emissive: '#00f5c4',
    emissiveIntensity: 0.52,
    edgeGlowColor: '#00ffd5',
    hiltColor: '#11141c',
    guardColor: '#252c3b',
    metalness: 0.88,
    roughness: 0.16,
    flowSpeed: 0.65,
    pattern: 'rgx_cyber',
  },
  {
    id: 'reaver',
    name: '掠夺印象 · 紫渊',
    rarity: '神话',
    cost: 230,
    swatchCss: 'linear-gradient(135deg, #120c1f, #5c1f9c, #d966ff)',
    colors: ['#171026', '#6b22b8', '#e27dff'],
    emissive: '#a83bff',
    emissiveIntensity: 0.48,
    edgeGlowColor: '#e48aff',
    hiltColor: '#161121',
    guardColor: '#4e2a73',
    metalness: 0.86,
    roughness: 0.18,
    flowSpeed: 0.42,
    pattern: 'reaver',
  },
  {
    id: 'champions_gold',
    name: '冠军赛 · 黑金荣耀',
    rarity: '神话',
    cost: 260,
    swatchCss: 'linear-gradient(135deg, #141318, #9c6b16, #ffe066)',
    colors: ['#17151c', '#d49b24', '#fff099'],
    emissive: '#ffb82e',
    emissiveIntensity: 0.42,
    edgeGlowColor: '#ffe46b',
    hiltColor: '#121116',
    guardColor: '#f0be42',
    metalness: 0.94,
    roughness: 0.14,
    flowSpeed: 0.28,
    pattern: 'champions',
  },
  {
    id: 'blue_gem',
    name: '淬火 · 387 蓝宝石',
    rarity: '臻藏',
    cost: 210,
    swatchCss: 'linear-gradient(135deg, #0077ff, #38d6ff, #8a6eff, #f2c96b)',
    colors: ['#0a7cff', '#40dcff', '#e8be5a'],
    emissive: '#1e90ff',
    emissiveIntensity: 0.3,
    edgeGlowColor: '#7ce8ff',
    hiltColor: '#1d222c',
    guardColor: '#c9a659',
    metalness: 0.95,
    roughness: 0.12,
    flowSpeed: 0,
    pattern: 'blue_gem',
  },
  {
    id: 'marble_fade',
    name: '大理石 · 冰火渐变',
    rarity: '臻藏',
    cost: 195,
    swatchCss: 'linear-gradient(135deg, #ff2a4b, #ffbe2e, #1a6dff)',
    colors: ['#ff2e4c', '#ffcc33', '#1f70ff'],
    emissive: '#ff425c',
    emissiveIntensity: 0.28,
    edgeGlowColor: '#ffaa44',
    hiltColor: '#1a1c24',
    guardColor: '#363c4c',
    metalness: 0.94,
    roughness: 0.12,
    flowSpeed: 0.12,
    pattern: 'marble_fade',
  },
  {
    id: 'printstream',
    name: '印花集 · 珠光幻彩',
    rarity: '传说',
    cost: 175,
    swatchCss: 'linear-gradient(135deg, #f8fbff, #ffd6f2, #b8f2ff, #232733)',
    colors: ['#f7f9fc', '#ffcce8', '#9eeeff'],
    emissive: '#d6b8ff',
    emissiveIntensity: 0.22,
    edgeGlowColor: '#ffffff',
    hiltColor: '#1a1d26',
    guardColor: '#e9eef5',
    metalness: 0.72,
    roughness: 0.14,
    flowSpeed: 0.22,
    pattern: 'printstream',
  },
  {
    id: 'ruby',
    name: '多普勒 · 红宝石',
    rarity: '臻藏',
    cost: 190,
    swatchCss: 'linear-gradient(135deg, #ff2e55, #b80a32, #380312)',
    colors: ['#ff385c', '#c20c38', '#3d0414'],
    emissive: '#ff1a4b',
    emissiveIntensity: 0.38,
    edgeGlowColor: '#ff6688',
    hiltColor: '#1c1418',
    guardColor: '#661a2c',
    metalness: 0.95,
    roughness: 0.11,
    flowSpeed: 0.18,
    pattern: 'nebula',
  },
  {
    id: 'emerald',
    name: '伽马多普勒 · 绿宝石',
    rarity: '臻藏',
    cost: 200,
    swatchCss: 'linear-gradient(135deg, #4affb4, #0eb86e, #043822)',
    colors: ['#54ffbb', '#10bd72', '#043821'],
    emissive: '#10f08c',
    emissiveIntensity: 0.38,
    edgeGlowColor: '#7dffcc',
    hiltColor: '#121c18',
    guardColor: '#1c593e',
    metalness: 0.95,
    roughness: 0.11,
    flowSpeed: 0.18,
    pattern: 'nebula',
  },
  {
    id: 'steel',
    name: '战术冷钢',
    rarity: '经典',
    cost: 0,
    swatchCss: 'linear-gradient(135deg, #dce4ee, #8d9bae, #3a4554)',
    colors: ['#e2e9f2', '#90a0b5', '#3e4a59'],
    emissive: '#000000',
    emissiveIntensity: 0,
    edgeGlowColor: '#e8f2ff',
    hiltColor: '#20242c',
    guardColor: '#454e5e',
    metalness: 0.88,
    roughness: 0.24,
    flowSpeed: 0,
    pattern: 'brushed',
  },
];

export function getKnifeModelDef(id: KnifeModelId): KnifeModelDef {
  return KNIFE_MODELS.find((k) => k.id === id) ?? KNIFE_MODELS[0];
}

export function getKnifeSkinDef(id: KnifeSkinId): KnifeSkinDef {
  // Gracefully map legacy v15/v16 skin IDs to their upgraded v19 masterpieces!
  const legacyMap: Partial<Record<KnifeSkinId, KnifeSkinId>> = {
    fade: 'marble_fade',
    crimson_web: 'ruby',
    dragon_gold: 'champions_gold',
    frost_amethyst: 'kuronami',
    sakura_neon: 'rgx_cyber',
  };
  const resolved = legacyMap[id] ?? id;
  return KNIFE_SKINS.find((s) => s.id === resolved) ?? KNIFE_SKINS[KNIFE_SKINS.length - 1];
}
