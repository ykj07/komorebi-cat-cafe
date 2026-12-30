export type SkillId = 'dash' | 'whirlwind' | 'heal_nova' | 'thunder_storm';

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
    name: '疾风瞬步',
    shortName: '瞬步',
    icon: '💨',
    cooldownSec: 5,
    accentColor: '#48e5ff',
    description: '向前高速突进 7.5 米并释放青色风环，快速闪避海盗攻击或疾速赶路。',
  },
  {
    id: 'whirlwind',
    key: 'C',
    code: 'KeyC',
    name: '剑气旋风斩',
    shortName: '旋风斩',
    icon: '🌪️',
    cooldownSec: 8,
    accentColor: '#ff78b6',
    description: '以自身为中心释放 360° 剑气旋风，对 6.8 米内所有敌人与靶标造成 135+ 范围斩伤！',
  },
  {
    id: 'heal_nova',
    key: 'X',
    code: 'KeyX',
    name: '森间治愈光环',
    shortName: '治愈',
    icon: '💚',
    cooldownSec: 14,
    accentColor: '#52e88a',
    description: '召唤森间治愈光柱，立即恢复 +65 生命值并增加暖心时光能量！',
  },
  {
    id: 'thunder_storm',
    key: 'Z',
    code: 'KeyZ',
    name: '雷霆天罚风暴',
    shortName: '雷霆',
    icon: '⚡',
    cooldownSec: 18,
    accentColor: '#ffd447',
    description: '锁定 26 米内最多 3 名敌人召唤天雷轰击，每道雷霆造成 180 巨额伤害！',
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
