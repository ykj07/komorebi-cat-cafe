export type SkillId =
  | 'dash'
  | 'whirlwind'
  | 'heal_nova'
  | 'thunder_storm'
  | 'meteor'
  | 'blade_domain';

export type ActionEmoteId = 'wave' | 'cheer' | 'dance' | 'backflip' | 'meditate' | 'bow';

export interface SkillDef {
  id: SkillId;
  key: string;
  code: string;
  name: string;
  shortName: string;
  icon: string;
  cooldownSec: number;
  accentColor: string;
  description: string;
}

export interface ActionEmoteDef {
  id: ActionEmoteId;
  key: string;
  code: string;
  name: string;
  icon: string;
  durationSec: number;
  description: string;
}

export const SKILL_DEFS: SkillDef[] = [
  {
    id: 'dash',
    key: 'Q',
    code: 'KeyQ',
    name: '疾风瞬步 · 裂空',
    shortName: '瞬步',
    icon: '💨',
    cooldownSec: 4,
    accentColor: '#48e5ff',
    description: '向前高速突进 9.5 米并斩出裂空风刃，对沿途敌人造成 95+ 伤害！（CD 4s）',
  },
  {
    id: 'whirlwind',
    key: 'C',
    code: 'KeyC',
    name: '剑气双旋风斩',
    shortName: '旋风斩',
    icon: '🌪️',
    cooldownSec: 6.5,
    accentColor: '#ff78b6',
    description: '360° 狂暴双层剑气风暴！对 8.5 米内所有敌人造成 220+ 毁灭范围斩伤！（CD 6.5s）',
  },
  {
    id: 'heal_nova',
    key: 'X',
    code: 'KeyX',
    name: '森间治愈 · 战意',
    shortName: '治愈',
    icon: '💚',
    cooldownSec: 11,
    accentColor: '#52e88a',
    description: '立即恢复 +100 生命值，并开启 8 秒「战意狂飙」(+35% 全伤害 & +20% 移速)！',
  },
  {
    id: 'thunder_storm',
    key: 'Z',
    code: 'KeyZ',
    name: '九霄雷霆天罚',
    shortName: '雷霆',
    icon: '⚡',
    cooldownSec: 14,
    accentColor: '#ffd447',
    description: '锁定 32 米内最多 5 名敌人降下双道天雷轰击，每道造成 280 毁灭雷伤！',
  },
  {
    id: 'meteor',
    key: 'T',
    code: 'KeyT',
    name: '陨星天降 · 焚天',
    shortName: '陨星',
    icon: '☄️',
    cooldownSec: 16,
    accentColor: '#ff6a33',
    description: '从天际召唤炽焰巨陨轰击 Boss/前方，10 米烈焰冲击波造成 360 巨额爆伤！',
  },
  {
    id: 'blade_domain',
    key: 'U',
    code: 'KeyU',
    name: '万剑归宗 · 剑阵',
    shortName: '万剑阵',
    icon: '⚔️',
    cooldownSec: 20,
    accentColor: '#66f0ff',
    description: '召唤 12 柄凌空浮游灵剑结成护体剑阵，齐射贯穿 24 米内全部敌人造成 320+ 暴击！',
  },
];

export const ACTION_EMOTE_DEFS: ActionEmoteDef[] = [
  { id: 'wave', key: 'G', code: 'KeyG', name: '挥手打招呼', icon: '👋', durationSec: 1.5, description: '向猫咪与顾客友好挥手' },
  { id: 'cheer', key: 'H', code: 'KeyH', name: '双手欢呼', icon: '🙌', durationSec: 1.6, description: '举起双手欢呼庆祝' },
  { id: 'dance', key: 'J', code: 'KeyJ', name: '旋风热舞', icon: '💃', durationSec: 3.0, description: '伴随音符特效 360° 节奏热舞' },
  { id: 'backflip', key: 'K', code: 'KeyK', name: '空中后空翻', icon: '🤸', durationSec: 1.15, description: '腾空完成帅气 360° 后空翻' },
  { id: 'meditate', key: 'L', code: 'KeyL', name: '静心冥想', icon: '🧘', durationSec: 4.2, description: '浮空冥想，期间快速恢复生命值' },
  { id: 'bow', key: 'N', code: 'KeyN', name: '优雅鞠躬', icon: '🙇', durationSec: 1.4, description: '店长礼仪鞠躬，提升暖心值' },
];

export function getSkillDef(id: SkillId): SkillDef {
  return SKILL_DEFS.find((s) => s.id === id) ?? SKILL_DEFS[0];
}

export function getActionEmoteDef(id: ActionEmoteId): ActionEmoteDef {
  return ACTION_EMOTE_DEFS.find((a) => a.id === id) ?? ACTION_EMOTE_DEFS[0];
}
