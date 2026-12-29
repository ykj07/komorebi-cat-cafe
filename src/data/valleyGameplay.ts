import type { FishDef, FishId, ForageDef, ForageKind, SpecialBrewDef } from '../types.ts';

export const FORAGE_DEFS: Record<ForageKind, ForageDef> = {
  truffle: {
    id: 'truffle',
    name: '林间松露菇',
    icon: '🍄',
    color: '#d95b54',
    accent: '#fff5df',
    rarity: '常见',
    description: '长在老松树与青苔岩缝间的香气小菇，适合调制浓郁松露拿铁。',
  },
  blueberry: {
    id: 'blueberry',
    name: '山谷野蓝莓',
    icon: '🫐',
    color: '#5a78c9',
    accent: '#98b4f5',
    rarity: '常见',
    description: '清晨沾着露珠的酸甜蓝莓簇，烘焙舒芙蕾的灵魂点缀。',
  },
  honeycomb: {
    id: 'honeycomb',
    name: '橡木野花蜜',
    icon: '🍯',
    color: '#f2b84b',
    accent: '#ffe89e',
    rarity: '精选',
    description: '山谷野花酿出的金黄蜜露，入口自带阳光与青草芬芳。',
  },
  pinecone: {
    id: 'pinecone',
    name: '日光金松果',
    icon: '🌰',
    color: '#d98e3b',
    accent: '#ffe082',
    rarity: '稀有',
    description: '沐浴山谷日光结晶而成的稀有松果，猫咪与美食家都爱不释手。',
  },
};

export const FORAGE_LIST: ForageDef[] = [
  FORAGE_DEFS.truffle,
  FORAGE_DEFS.blueberry,
  FORAGE_DEFS.honeycomb,
  FORAGE_DEFS.pinecone,
];

export const FISH_DEFS: FishDef[] = [
  {
    id: 'koi_fry',
    name: '绯红小锦鲤',
    icon: '🐟',
    rarity: '普通',
    color: '#f06d38',
    coinReward: 18,
    heartReward: 2,
    weight: 34,
    sweetZoneWidth: 0.28,
    lore: '荷塘里最活泼的红白小锦鲤，常追着落在水面的花瓣转圈。',
  },
  {
    id: 'amber_crucian',
    name: '琥珀金鲫',
    icon: '🐠',
    rarity: '普通',
    color: '#f2b642',
    coinReward: 22,
    heartReward: 2,
    weight: 28,
    sweetZoneWidth: 0.26,
    lore: '鳞片在午后阳光下泛着蜂蜜般光泽的温顺小鱼。',
  },
  {
    id: 'moss_crab',
    name: '青苔小河蟹',
    icon: '🦀',
    rarity: '普通',
    color: '#d9694c',
    coinReward: 26,
    heartReward: 3,
    weight: 18,
    sweetZoneWidth: 0.24,
    lore: '躲在水车下方青苔石缝里的小横行客，钳子举得高高的。',
  },
  {
    id: 'sakura_trout',
    name: '樱花溪鳟',
    icon: '🌸',
    rarity: '稀有',
    color: '#f59eb8',
    coinReward: 42,
    heartReward: 4,
    weight: 11,
    sweetZoneWidth: 0.2,
    lore: '唯有清冽山泉上游才游出的粉鳞溪鳟，带着淡淡早樱香气。',
  },
  {
    id: 'starlight_glass',
    name: '星光琉璃鱼',
    icon: '✨',
    rarity: '稀有',
    color: '#7ec8f2',
    coinReward: 56,
    heartReward: 5,
    weight: 6,
    sweetZoneWidth: 0.18,
    lore: '通体半透明如月光琉璃，夜晚游过荷塘会拖出微光尾迹。',
  },
  {
    id: 'sunlight_dragon_koi',
    name: '传说·日光龙鲤',
    icon: '👑',
    rarity: '传说',
    color: '#ffd652',
    coinReward: 120,
    heartReward: 10,
    weight: 3,
    sweetZoneWidth: 0.15,
    lore: '日光小筑流传百年的守护锦鲤，跃出水面时仿佛洒满整片金霞！',
  },
];

export function getFishById(id: FishId): FishDef {
  return FISH_DEFS.find((f) => f.id === id) ?? FISH_DEFS[0];
}

export function rollRandomFish(isNight: boolean): FishDef {
  const weighted = FISH_DEFS.map((f) => ({
    fish: f,
    w: isNight && f.id === 'starlight_glass' ? f.weight * 2.2 : f.weight,
  }));
  const total = weighted.reduce((acc, x) => acc + x.w, 0);
  let r = Math.random() * total;
  for (const item of weighted) {
    r -= item.w;
    if (r <= 0) return item.fish;
  }
  return FISH_DEFS[0];
}

export const SPECIAL_BREWS: SpecialBrewDef[] = [
  {
    id: 'truffle_latte',
    name: '松露奶盖拿铁',
    icon: '🍄',
    ingredients: { truffle: 2, honeycomb: 1 },
    fishCost: 0,
    durationSec: 40,
    buffLabel: '全店收益 ×2.0 (40秒)',
    description: '林间现采松露搭配野花蜜奶盖，让整条山谷飘满醇厚焦糖香！',
  },
  {
    id: 'berry_souffle',
    name: '蓝莓森林舒芙蕾',
    icon: '🫐',
    ingredients: { blueberry: 2, truffle: 1 },
    fishCost: 0,
    durationSec: 38,
    buffLabel: '花圃瞬熟 + 生长 ×2.8 (38秒)',
    description: '云朵般蓬松的莓果舒芙蕾，香气立刻催熟全部已解锁花圃并大幅加速生长。',
  },
  {
    id: 'honey_coldbrew',
    name: '金果蜜柠星冷萃',
    icon: '🍯',
    ingredients: { honeycomb: 1, pinecone: 1 },
    fishCost: 0,
    durationSec: 45,
    buffLabel: '收益 ×2.2 + 访客涌入 ×1.8 (45秒)',
    description: '以稀有日光金松果与野花蜜慢萃而成的限定神饮，引爆山谷人气！',
  },
  {
    id: 'golden_cat_feast',
    name: '鲜鱼冻干猫猫盛宴',
    icon: '🐟',
    ingredients: { blueberry: 1 },
    fishCost: 2,
    durationSec: 42,
    buffLabel: '全体猫咪升经验 + 收益 ×2.4 (42秒)',
    description: '用荷塘现钓鲜鱼烹制的猫咪奢华大餐，全店猫咪立刻获得大量羁绊经验并开启狂欢！',
  },
];
