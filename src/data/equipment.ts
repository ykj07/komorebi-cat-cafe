import type { EquipmentId, FirearmId, GearPassiveId } from '../types.ts';

export interface WeaponRuntimeStats {
  damage: number;
  magSize: number;
  reloadSec: number;
  fireCooldown: number;
  pellets: number;
  spread: number;
  recoilPitch: number;
}

export interface EquipmentDef {
  id: EquipmentId;
  kind: 'firearm' | 'passive';
  slotNumber?: number; // 3..7 for firearms
  name: string;
  icon: string;
  tag: string;
  description: string;
  unlockCost: number; // 0 = owned by default
  upgradeBaseCost: number;
  maxLevel: number;
  // Base firearm stats (only for kind === 'firearm')
  baseDamage?: number;
  baseMagSize?: number;
  baseReloadSec?: number;
  baseCooldown?: number;
  pellets?: number;
  spread?: number;
  recoilPitch?: number;
}

export const EQUIPMENT_CATALOG: EquipmentDef[] = [
  {
    id: 'sniper',
    kind: 'firearm',
    slotNumber: 3,
    name: 'AWP 光学狙击枪',
    icon: '🎯',
    tag: '4× 开镜 · 高伤穿甲',
    description: '高倍率光学狙击步枪，红心暴击造成 2× 穿透伤害，适合远距狙击海湾靶船与浮标。',
    unlockCost: 0,
    upgradeBaseCost: 90,
    maxLevel: 5,
    baseDamage: 65,
    baseMagSize: 5,
    baseReloadSec: 1.9,
    baseCooldown: 0.72,
    pellets: 1,
    spread: 0,
    recoilPitch: 0.028,
  },
  {
    id: 'rifle',
    kind: 'firearm',
    slotNumber: 4,
    name: 'AK-47 突击步枪',
    icon: '🔫',
    tag: '均衡火力 · 30发大弹夹',
    description: '稳定连射的经典突击步枪，单发伤害扎实，兼顾中近距靶场与巡逻重甲靶。',
    unlockCost: 0,
    upgradeBaseCost: 80,
    maxLevel: 5,
    baseDamage: 24,
    baseMagSize: 30,
    baseReloadSec: 1.6,
    baseCooldown: 0.15,
    pellets: 1,
    spread: 0.008,
    recoilPitch: 0.011,
  },
  {
    id: 'pistol',
    kind: 'firearm',
    slotNumber: 5,
    name: '战术手枪',
    icon: '🔫',
    tag: '极速换弹 · 轻便副手',
    description: '轻巧灵活的战术配枪，换弹速度极快，适合快速补刀残血靶标。',
    unlockCost: 0,
    upgradeBaseCost: 60,
    maxLevel: 5,
    baseDamage: 20,
    baseMagSize: 12,
    baseReloadSec: 1.05,
    baseCooldown: 0.22,
    pellets: 1,
    spread: 0.005,
    recoilPitch: 0.009,
  },
  {
    id: 'shotgun',
    kind: 'firearm',
    slotNumber: 6,
    name: 'M870 战术霰弹枪',
    icon: '💥',
    tag: '5发弹丸散布 · 近战爆发',
    description: '商店解锁的 6 号槽重火力！单次轰出 5 颗灼热弹丸，近中距一枪秒碎重甲靶。',
    unlockCost: 140,
    upgradeBaseCost: 110,
    maxLevel: 5,
    baseDamage: 21, // x5 pellets = 105 max close-range!
    baseMagSize: 6,
    baseReloadSec: 2.0,
    baseCooldown: 0.65,
    pellets: 5,
    spread: 0.042,
    recoilPitch: 0.032,
  },
  {
    id: 'smg',
    kind: 'firearm',
    slotNumber: 7,
    name: 'MP7 高速冲锋枪',
    icon: '⚡',
    tag: '超快射速 · 36发风暴',
    description: '商店解锁的 7 号槽极速冲锋枪！倾泻密集弹幕，轻松维持高连击金币加成。',
    unlockCost: 180,
    upgradeBaseCost: 120,
    maxLevel: 5,
    baseDamage: 16,
    baseMagSize: 36,
    baseReloadSec: 1.25,
    baseCooldown: 0.095,
    pellets: 1,
    spread: 0.014,
    recoilPitch: 0.007,
  },
  {
    id: 'tac_vest',
    kind: 'passive',
    name: '扩容战术背心',
    icon: '🦺',
    tag: '全枪弹夹 +25%/级',
    description: '携带更多备用弹匣，每级为所有枪械提升 25% 弹夹容量并缩短 8% 换弹时间。',
    unlockCost: 110,
    upgradeBaseCost: 120,
    maxLevel: 3,
  },
  {
    id: 'hollow_ammo',
    kind: 'passive',
    name: '穿甲达姆弹匣',
    icon: '🧨',
    tag: '全枪伤害 +20%/级',
    description: '特制高动能铜芯弹药，每级为所有枪械增加 20% 伤害并对 Boss 靶造成额外金币掉落。',
    unlockCost: 150,
    upgradeBaseCost: 160,
    maxLevel: 3,
  },
  {
    id: 'sprint_boots',
    kind: 'passive',
    name: '疾风轻羽跑鞋',
    icon: '👟',
    tag: '移速 +14%/级 · 跳跃更高',
    description: '探索广袤海岛必备！每级提升 14% 移动速度与 10% 跳跃高度，翻山越岭更轻松。',
    unlockCost: 95,
    upgradeBaseCost: 105,
    maxLevel: 3,
  },
  {
    id: 'pro_rod',
    kind: 'passive',
    name: '星辉碳素钓竿',
    icon: '🎣',
    tag: '钓鱼金币 +25%/级 · 渔力 +35',
    description: '精密碳纤维双水域钓竿，每级提升 25% 钓鱼卖鱼收益并大幅拓宽绿色上钩甜区。',
    unlockCost: 125,
    upgradeBaseCost: 135,
    maxLevel: 3,
  },
  {
    id: 'golden_bait',
    kind: 'passive',
    name: '黄金爆护诱饵',
    icon: '🪱',
    tag: '巨物/鱼王概率 +25%/级 · 咬钩提速',
    description: '《渔力全开》秘制金粉窝料！大幅提高巨物与传说鱼王上钩率，咬钩等待大幅缩短。',
    unlockCost: 115,
    upgradeBaseCost: 125,
    maxLevel: 3,
  },
  {
    id: 'sonar_radar',
    kind: 'passive',
    name: '深海鱼群声呐',
    icon: '📡',
    tag: '渔力全开倍率 +30%/级 · 巨物加权',
    description: '锁定沸腾鱼群窝点！每级提升 30%「渔力全开」连竿爆发收益并增加鱼重体型。',
    unlockCost: 165,
    upgradeBaseCost: 175,
    maxLevel: 3,
  },
  {
    id: 'boat_engine',
    kind: 'passive',
    name: '船只涡轮引擎',
    icon: '🚤',
    tag: '出海航速 +30%/级 · 越野提速',
    description: '《渔力全开》核心载具改装！升级快艇涡轮与海岛越野车马力，极速破浪远航宝藏岛。',
    unlockCost: 130,
    upgradeBaseCost: 145,
    maxLevel: 3,
  },
  {
    id: 'armor_vest',
    kind: 'passive',
    name: '海岛战术防护甲',
    icon: '🛡️',
    tag: '生命上限 +40/级 · 战斗减伤',
    description: '迎战海盗与重甲骷髅必备！每级增加 40 点最大生命值并减少 12% 敌人近战伤害。',
    unlockCost: 120,
    upgradeBaseCost: 135,
    maxLevel: 3,
  },
  {
    id: 'skill_mastery',
    kind: 'passive',
    name: '奥义技能秘典',
    icon: '📜',
    tag: '全技能冷却 -15%/级 · 威力 +25%/级',
    description: '解锁高阶奥义掌控！大幅缩短瞬步/旋风斩/治愈/雷霆冷却，并强化全部技能伤害与治疗。',
    unlockCost: 160,
    upgradeBaseCost: 185,
    maxLevel: 3,
  },
];

export const FIREARM_IDS: FirearmId[] = ['sniper', 'rifle', 'pistol', 'shotgun', 'smg'];

export function getEquipmentDef(id: EquipmentId): EquipmentDef {
  return EQUIPMENT_CATALOG.find((e) => e.id === id) ?? EQUIPMENT_CATALOG[0];
}

export function getEquipmentActionCost(def: EquipmentDef, currentLevel: number): number {
  if (currentLevel <= 0) return def.unlockCost;
  return Math.round(def.upgradeBaseCost * Math.pow(1.55, currentLevel - 1));
}

export function getWeaponRuntimeStats(
  id: FirearmId,
  weaponLevel: number,
  tacVestLevel: number,
  hollowAmmoLevel: number,
): WeaponRuntimeStats {
  const def = getEquipmentDef(id);
  const lv = Math.max(1, weaponLevel);
  const dmgMult = (1 + (lv - 1) * 0.24) * (1 + hollowAmmoLevel * 0.2);
  const magMult = (1 + (lv - 1) * 0.16) * (1 + tacVestLevel * 0.25);
  const reloadMult = Math.max(0.5, (1 - (lv - 1) * 0.08) * (1 - tacVestLevel * 0.08));
  const cdMult = Math.max(0.68, 1 - (lv - 1) * 0.06);

  return {
    damage: Math.round((def.baseDamage ?? 20) * dmgMult),
    magSize: Math.max(2, Math.round((def.baseMagSize ?? 12) * magMult)),
    reloadSec: Number(((def.baseReloadSec ?? 1.5) * reloadMult).toFixed(2)),
    fireCooldown: Number(((def.baseCooldown ?? 0.25) * cdMult).toFixed(3)),
    pellets: def.pellets ?? 1,
    spread: def.spread ?? 0,
    recoilPitch: def.recoilPitch ?? 0.012,
  };
}

export function isFirearmId(id: string): id is FirearmId {
  return (FIREARM_IDS as string[]).includes(id);
}

export function isGearPassiveId(id: string): id is GearPassiveId {
  return (
    id === 'sprint_boots' ||
    id === 'tac_vest' ||
    id === 'pro_rod' ||
    id === 'hollow_ammo' ||
    id === 'golden_bait' ||
    id === 'sonar_radar' ||
    id === 'boat_engine' ||
    id === 'armor_vest' ||
    id === 'skill_mastery'
  );
}
