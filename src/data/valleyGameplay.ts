import type { FishDef, FishId, ForageDef, ForageKind, SpecialBrewDef, WaterZone } from '../types.ts';

/** Balanced permanent café income bonus per unique fish species discovered (+1.5% each, max +24% for all 16) */
export const FISH_CODEX_BONUS_PER_SPECIES = 0.015;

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

/**
 * 16 Collectible Fish Species split cleanly into:
 * - 8 Freshwater (淡水鱼 — caught at the eastern Lotus Pond & Stream)
 * - 8 Saltwater (咸水鱼 — caught at the southern Sunlit Beach & Ocean Pier)
 * Fishing primarily earns generous Coins to fuel the Upgrade Tree!
 */
export const FISH_DEFS: FishDef[] = [
  // ======================== 淡水鱼 (Freshwater · 8 种) ========================
  {
    id: 'koi_fry',
    name: '绯红小锦鲤',
    icon: '🐟',
    water: 'freshwater',
    rarity: '普通',
    color: '#f06d38',
    coinReward: 26,
    heartReward: 1,
    weight: 30,
    sweetZoneWidth: 0.28,
    lore: '荷塘里最活泼的红白小锦鲤，常追着落在水面的花瓣转圈。',
  },
  {
    id: 'amber_crucian',
    name: '琥珀金鲫',
    icon: '🐠',
    water: 'freshwater',
    rarity: '普通',
    color: '#f2b642',
    coinReward: 32,
    heartReward: 1,
    weight: 26,
    sweetZoneWidth: 0.27,
    lore: '鳞片在午后阳光下泛着蜂蜜般光泽的温顺溪流小鱼。',
  },
  {
    id: 'moss_crab',
    name: '青苔小河蟹',
    icon: '🦀',
    water: 'freshwater',
    rarity: '普通',
    color: '#d9694c',
    coinReward: 38,
    heartReward: 1,
    weight: 18,
    sweetZoneWidth: 0.25,
    lore: '躲在水车下方青苔石缝里的小横行客，钳子举得高高的。',
  },
  {
    id: 'jade_perch',
    name: '翠影溪鲈',
    icon: '🐡',
    water: 'freshwater',
    rarity: '普通',
    color: '#5fa876',
    coinReward: 46,
    heartReward: 2,
    weight: 15,
    sweetZoneWidth: 0.23,
    lore: '爱在木桥阴影处伏击浮游昆虫的青绿色溪鲈，肉质格外鲜嫩。',
  },
  {
    id: 'sakura_trout',
    name: '樱花溪鳟',
    icon: '🌸',
    water: 'freshwater',
    rarity: '稀有',
    color: '#f59eb8',
    coinReward: 78,
    heartReward: 2,
    weight: 10,
    sweetZoneWidth: 0.2,
    lore: '唯有清冽山泉上游才游出的粉鳞溪鳟，带着淡淡早樱香气。',
  },
  {
    id: 'moon_eel',
    name: '月影银鳗',
    icon: '〰️',
    water: 'freshwater',
    rarity: '稀有',
    color: '#8e9bd6',
    coinReward: 95,
    heartReward: 3,
    weight: 7,
    sweetZoneWidth: 0.18,
    lore: '黄昏与星夜才悄然浮出溪底深潭的银色长鳗，极受集市食客追捧。',
  },
  {
    id: 'starlight_glass',
    name: '星光琉璃鱼',
    icon: '✨',
    water: 'freshwater',
    rarity: '稀有',
    color: '#7ec8f2',
    coinReward: 115,
    heartReward: 3,
    weight: 5,
    sweetZoneWidth: 0.17,
    lore: '通体半透明如月光琉璃，夜晚游过荷塘会拖出微光尾迹。',
  },
  {
    id: 'sunlight_dragon_koi',
    name: '传说·日光龙鲤',
    icon: '👑',
    water: 'freshwater',
    rarity: '传说',
    color: '#ffd652',
    coinReward: 260,
    heartReward: 6,
    weight: 2.5,
    sweetZoneWidth: 0.14,
    lore: '日光小筑流传百年的淡水守护龙鲤，市集拍卖价堪称天价！',
  },

  // ======================== 咸水鱼 (Saltwater · 8 种) ========================
  {
    id: 'sea_sardine',
    name: '碧海银沙丁',
    icon: '🐟',
    water: 'saltwater',
    rarity: '普通',
    color: '#6bb4e8',
    coinReward: 38,
    heartReward: 1,
    weight: 29,
    sweetZoneWidth: 0.27,
    lore: '成群结队在浪花里闪烁银光的海岸小鱼，猫猫们闻到味就喵喵叫。',
  },
  {
    id: 'coral_clownfish',
    name: '珊瑚小丑鱼',
    icon: '🐠',
    water: 'saltwater',
    rarity: '普通',
    color: '#ff7b3b',
    coinReward: 48,
    heartReward: 2,
    weight: 24,
    sweetZoneWidth: 0.25,
    lore: '橙白相间的热带浅海小可爱，常在海钓栈桥桩柱旁躲猫猫。',
  },
  {
    id: 'silver_mackerel',
    name: '海风青花鱼',
    icon: '🐟',
    water: 'saltwater',
    rarity: '普通',
    color: '#4c80b8',
    coinReward: 60,
    heartReward: 2,
    weight: 19,
    sweetZoneWidth: 0.23,
    lore: '背披海浪蓝纹的健壮海鱼，炭烤后香气能飘过整座灯塔。',
  },
  {
    id: 'golden_bream',
    name: '日光真鲷',
    icon: '🐡',
    water: 'saltwater',
    rarity: '普通',
    color: '#f28b79',
    coinReward: 74,
    heartReward: 2,
    weight: 15,
    sweetZoneWidth: 0.21,
    lore: '通体泛着樱红金霞的吉祥海鲷，是港湾鱼市最畅销的招牌货。',
  },
  {
    id: 'reef_grouper',
    name: '翡翠礁石斑',
    icon: '🐋',
    water: 'saltwater',
    rarity: '稀有',
    color: '#3f998c',
    coinReward: 118,
    heartReward: 3,
    weight: 9,
    sweetZoneWidth: 0.19,
    lore: '栖息在南部海崖礁石下的沉稳大鱼，拉竿时手感十足。',
  },
  {
    id: 'azure_flyingfish',
    name: '琉璃海飞鱼',
    icon: '🪽',
    water: 'saltwater',
    rarity: '稀有',
    color: '#5ec9f2',
    coinReward: 145,
    heartReward: 3,
    weight: 6.5,
    sweetZoneWidth: 0.17,
    lore: '展开透明蓝翅能滑翔数十米海面的梦幻鱼儿，上钩极其考验反应！',
  },
  {
    id: 'bluefin_tuna',
    name: '深海蓝鳍金枪鱼',
    icon: '🦈',
    water: 'saltwater',
    rarity: '稀有',
    color: '#2c5ba8',
    coinReward: 210,
    heartReward: 4,
    weight: 4.5,
    sweetZoneWidth: 0.15,
    lore: '巡游外海的银蓝疾风巨物，钓上一尾就能直接换好几项猫咖升级！',
  },
  {
    id: 'starlight_manta',
    name: '传说·星穹月光鳐',
    icon: '🌟',
    water: 'saltwater',
    rarity: '传说',
    color: '#a389ff',
    coinReward: 390,
    heartReward: 8,
    weight: 2.2,
    sweetZoneWidth: 0.13,
    lore: '只在海面风平浪静时现身的深海星光之灵，双翼如缀满银河碎钻！',
  },
  // v13.0 《渔力全开》新增 4 种鱼王/巨物鱼种（总计 20 种）
  {
    id: 'jade_catfish',
    name: '翡翠深潭巨鲶',
    icon: '🐉',
    water: 'freshwater',
    rarity: '稀有',
    color: '#4db88a',
    coinReward: 150,
    heartReward: 3,
    weight: 5.5,
    sweetZoneWidth: 0.16,
    lore: '潜伏于荷塘水车暗礁下的大胡须巨鲶，拉力惊人，常年稳居溪流体重榜前列！',
  },
  {
    id: 'golden_emperor_koi',
    name: '鱼王·金鳞御锦鲤',
    icon: '🏆',
    water: 'freshwater',
    rarity: '传说',
    color: '#ffb72b',
    coinReward: 350,
    heartReward: 7,
    weight: 1.9,
    sweetZoneWidth: 0.13,
    lore: '渔力全开时现身的溪流帝王锦鲤，通体流金，一尾即可抵十杯特调！',
  },
  {
    id: 'golden_sailfish',
    name: '深海黄金旗鱼',
    icon: '🗡️',
    water: 'saltwater',
    rarity: '稀有',
    color: '#f2b84b',
    coinReward: 225,
    heartReward: 5,
    weight: 4.0,
    sweetZoneWidth: 0.145,
    lore: '背鳍如金色风帆破浪疾驰的远海游侠，极考验遛鱼手速！',
  },
  {
    id: 'star_whale_shark',
    name: '鱼王·星海巨鲸鲨',
    icon: '🐋',
    water: 'saltwater',
    rarity: '传说',
    color: '#5fa4f5',
    coinReward: 480,
    heartReward: 10,
    weight: 1.5,
    sweetZoneWidth: 0.125,
    lore: '海湾传说级巨无霸鱼王，背负星辰斑纹，钓起它即登顶全岛渔神榜！',
  },
];

export type FishWeightGrade = '普通' | '肥美' | '巨物' | '鱼王';

export function rollFishCatchWeight(
  fish: FishDef,
  frenzyActive: boolean,
  goldenBaitLv: number,
  sonarLv: number,
): { kg: number; grade: FishWeightGrade; priceMult: number } {
  const baseKg =
    fish.id === 'star_whale_shark'
      ? 58
      : fish.id === 'bluefin_tuna' || fish.id === 'golden_sailfish' || fish.id === 'starlight_manta'
        ? 24
        : fish.id === 'golden_emperor_koi' || fish.id === 'sunlight_dragon_koi' || fish.id === 'jade_catfish'
          ? 12
          : fish.rarity === '稀有'
            ? 4.6
            : 1.4;

  const luckBoost = (frenzyActive ? 0.22 : 0) + goldenBaitLv * 0.1 + sonarLv * 0.06;
  const r = Math.random() + luckBoost;
  let grade: FishWeightGrade = '普通';
  let sizeFactor = 0.72 + Math.random() * 0.45;
  let priceMult = 1.0;

  if (r > 1.06) {
    grade = '鱼王';
    sizeFactor = 2.05 + Math.random() * 0.65;
    priceMult = 2.8;
  } else if (r > 0.84) {
    grade = '巨物';
    sizeFactor = 1.45 + Math.random() * 0.45;
    priceMult = 1.75;
  } else if (r > 0.52) {
    grade = '肥美';
    sizeFactor = 1.12 + Math.random() * 0.28;
    priceMult = 1.25;
  }

  const kg = Math.max(0.2, Number((baseKg * sizeFactor).toFixed(1)));
  return { kg, grade, priceMult };
}

export function getFishById(id: FishId): FishDef {
  return FISH_DEFS.find((f) => f.id === id) ?? FISH_DEFS[0];
}

export function getFishByWater(water: WaterZone): FishDef[] {
  return FISH_DEFS.filter((f) => f.water === water);
}

export function rollRandomFish(
  water: WaterZone,
  isNight: boolean,
  hasOceanRod = false,
  hasLegendLure = false,
  frenzyActive = false,
  goldenBaitLv = 0,
): FishDef {
  const pool = getFishByWater(water);
  const weighted = pool.map((f) => {
    let w = f.weight;
    if (isNight && (f.id === 'starlight_glass' || f.id === 'moon_eel' || f.id === 'starlight_manta')) {
      w *= 2.0;
    }
    if (hasOceanRod && f.rarity === '稀有') {
      w *= water === 'saltwater' ? 1.85 : 1.35;
    }
    if (hasLegendLure) {
      if (f.rarity === '传说') w *= 2.6;
      else if (f.rarity === '稀有') w *= 1.45;
    }
    if (frenzyActive) {
      if (f.rarity === '传说') w *= 2.8;
      else if (f.rarity === '稀有') w *= 1.65;
    }
    if (goldenBaitLv > 0) {
      if (f.rarity === '传说') w *= 1 + goldenBaitLv * 0.45;
      else if (f.rarity === '稀有') w *= 1 + goldenBaitLv * 0.25;
    }
    return { fish: f, w };
  });
  const total = weighted.reduce((acc, x) => acc + x.w, 0);
  let r = Math.random() * total;
  for (const item of weighted) {
    r -= item.w;
    if (r <= 0) return item.fish;
  }
  return pool[0];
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
    description: '用溪海现钓鲜鱼烹制的猫咪奢华大餐，全店猫咪立刻获得大量羁绊经验并开启狂欢！',
  },
];
