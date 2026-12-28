import type { RecipeDef } from '../types.ts';

export const RECIPES: RecipeDef[] = [
  {
    id: 'forest_drip',
    name: '森间手冲咖啡',
    icon: '☕',
    basePrice: 8,
    heartChance: 0.25,
    unlockUpgradeId: null,
    description: '林间晨露冲泡的中浅烘手冲，带着淡淡坚果与柑橘余韵。',
    tag: '招牌经典',
  },
  {
    id: 'berry_tea',
    name: '野莓蜜露果茶',
    icon: '🍓',
    basePrice: 12,
    heartChance: 0.35,
    unlockUpgradeId: null,
    description: '现摘庭院小草莓配微甜花蜜，酸甜清爽。',
    tag: '果香特饮',
  },
  {
    id: 'caramel_latte',
    name: '焦糖海盐拿铁',
    icon: '🥛',
    basePrice: 22,
    heartChance: 0.45,
    unlockUpgradeId: 'craft_espresso',
    description: '绵密猫爪拉花与丝滑海盐焦糖的温柔邂逅。',
    tag: '意式浓香',
  },
  {
    id: 'matcha_cloud',
    name: '森雾抹茶欧蕾',
    icon: '🍵',
    basePrice: 34,
    heartChance: 0.55,
    unlockUpgradeId: 'craft_matcha',
    description: '石磨鲜碾抹茶融入温热燕麦奶，像清晨穿过林间的薄雾。',
    tag: '茶韵限定',
  },
  {
    id: 'souffle_roll',
    name: '草莓舒芙蕾配肉桂卷',
    icon: '🍰',
    basePrice: 64,
    heartChance: 0.7,
    unlockUpgradeId: 'craft_bakery',
    description: '刚出炉仍微微颤抖的松软舒芙蕾，满屋暖香。',
    tag: '现烤甜点',
  },
  {
    id: 'starlight_special',
    name: '星尘云朵特调',
    icon: '✨',
    basePrice: 125,
    heartChance: 0.9,
    unlockUpgradeId: 'craft_starlight',
    description: '蝶豆花、柠檬蜜与可食用星光糖霜交织出的梦幻微醺特饮。',
    tag: '秘方珍藏',
  },
];

export function getRecipeById(id: string): RecipeDef | undefined {
  return RECIPES.find((r) => r.id === id);
}
