import type {
  ActiveQuest,
  CatAccessoryDef,
  PostcardDef,
  QuestKind,
  SpecialGuestDef,
  WeatherType,
} from '../types.ts';

export const WEATHER_META: Record<
  WeatherType,
  { name: string; icon: string; bonusText: string }
> = {
  sunny: {
    name: '晴日微风',
    icon: '🌤️',
    bonusText: '暖阳透过树叶，悠闲好时光',
  },
  rainy: {
    name: '林间细雨',
    icon: '🌧️',
    bonusText: '花圃自动湿润，作物生长 ×1.6',
  },
  blossom: {
    name: '落樱缤纷',
    icon: '🌸',
    bonusText: '飘落大量樱花瓣，收集额外 +1💖',
  },
  snowy: {
    name: '初雪暖灯',
    icon: '❄️',
    bonusText: '热饮格外暖心，饮品售价 +25%',
  },
};

export const CAT_ACCESSORIES: CatAccessoryDef[] = [
  {
    id: 'none',
    name: '自然蓬松',
    icon: '✨',
    heartCost: 0,
    description: '什么都不戴，露出毛茸茸的圆脑袋。',
  },
  {
    id: 'leaf',
    name: '森林幸运叶',
    icon: '🍃',
    heartCost: 0,
    description: '清晨从林间落下的嫩绿小树叶，初始自带！',
  },
  {
    id: 'ribbon',
    name: '草莓蝴蝶结',
    icon: '🎀',
    heartCost: 12,
    description: '甜美丝带蝴蝶结，戴上后摇尾巴格外俏皮。',
  },
  {
    id: 'beret',
    name: '焦糖画家帽',
    icon: '🎨',
    heartCost: 20,
    description: '文艺咖啡馆必备的暖棕色羊毛贝雷帽。',
  },
  {
    id: 'chef',
    name: '星级小厨帽',
    icon: '👨‍🍳',
    heartCost: 30,
    description: '软乎乎的白色烘焙高帽，专业感满满。',
  },
  {
    id: 'flower',
    name: '早樱小发卡',
    icon: '🌸',
    heartCost: 40,
    description: '散发淡淡花香的粉樱发饰，春风十里不如你。',
  },
  {
    id: 'crown',
    name: '星光小皇冠',
    icon: '👑',
    heartCost: 65,
    description: '猫咖最尊贵的金色迷你皇冠，闪闪发亮。',
  },
];

export const SPECIAL_GUESTS: Record<string, SpecialGuestDef> = {
  owl_poet: {
    id: 'owl_poet',
    name: '白枭诗人',
    title: '林间吟游贵宾',
    icon: '🦉',
    greeting: '“咖啡香漫过松针，让我为你吟一首短诗吧！”',
    rewardText: '赠予 3 倍丰厚金币、治愈心意与明信片',
  },
  deer_postman: {
    id: 'deer_postman',
    name: '梅花鹿邮差',
    title: '远方信使',
    icon: '🦌',
    greeting: '“叮咚！有一张来自山谷彼端的猫咖明信片！”',
    rewardText: '签收全新林间明信片并获得邮差谢礼',
  },
  raccoon_critic: {
    id: 'raccoon_critic',
    name: '小浣熊美食家',
    title: '五星品味家',
    icon: '🦝',
    greeting: '“听说这里的焦糖拿铁和舒芙蕾远近闻名！”',
    rewardText: '留下五星好评，触发 18 秒「口碑爆棚」双倍收益',
  },
};

export const POSTCARDS: PostcardDef[] = [
  {
    id: 'pc_morning_dew',
    title: '松林晨雾来信',
    sender: '白枭诗人',
    icon: '🌄',
    palette: ['#f6d6a9', '#88b89b'],
    message: '清晨五点的松林还挂着露珠，我在山坡上闻到了你们第一壶手冲的香气，便知道今天一定是温柔的一天。',
  },
  {
    id: 'pc_rainy_window',
    title: '雨打木檐的午后',
    sender: '梅花鹿邮差',
    icon: '🌧️',
    palette: ['#8ca9be', '#d8c2a4'],
    message: '送完山谷最后一封信时下起了小雨，好在远远望见猫咖暖黄色的灯笼，热可可驱散了所有寒意。',
  },
  {
    id: 'pc_sakura_breeze',
    title: '落在奶泡上的樱花',
    sender: '小兔奶糖',
    icon: '🌸',
    palette: ['#f7c6d7', '#f8ebd2'],
    message: '一阵风吹过院子，一片粉嫩的樱花恰好停在了我的拿铁杯沿，年糕店长还歪着头看了半天呢！',
  },
  {
    id: 'pc_golden_bakery',
    title: '五星美食手记',
    sender: '小浣熊美食家',
    icon: '🥐',
    palette: ['#f2c179', '#d48255'],
    message: '今日评鉴：舒芙蕾像云朵一样蓬松，抹茶回甘清冽，更重要的是这里有全世界最会呼噜呼噜的猫咪团队！',
  },
  {
    id: 'pc_firefly_night',
    title: '萤火星夜之约',
    sender: '黑猫煤球的朋友',
    icon: '🌌',
    palette: ['#2c4263', '#f5d47a'],
    message: '夜晚的庭院像坠落了一地碎星，听着黑胶唱片轻轻旋转，时间在这里仿佛也放慢了脚步。',
  },
  {
    id: 'pc_first_snow',
    title: '初雪与暖炉',
    sender: '森林全体老顾客',
    icon: '❄️',
    palette: ['#a9c8dd', '#f5d8b2'],
    message: '今年的第一场雪落下时，大家不约而同地沿着石板路走来——只要森间猫咖的灯还亮着，冬天就不冷。',
  },
];

export function createQuest(uid: number, completedCount: number, excludeKinds: QuestKind[] = []): ActiveQuest {
  const pool: Array<{ kind: QuestKind; title: (n: number) => string; icon: string; base: number }> = [
    { kind: 'brew', title: (n) => `在吧台手冲 ${n} 杯咖啡`, icon: '☕', base: 5 },
    { kind: 'pet', title: (n) => `抚摸小猫 ${n} 次`, icon: '🐾', base: 3 },
    { kind: 'harvest', title: (n) => `收获花圃作物 ${n} 次`, icon: '🌱', base: 2 },
    { kind: 'serve', title: (n) => `招待 ${n} 位森林访客`, icon: '🛎️', base: 4 },
    { kind: 'collect', title: (n) => `收集 ${n} 颗萤火/花瓣/雪晶`, icon: '✨', base: 2 },
  ];

  const candidates = pool.filter((p) => !excludeKinds.includes(p.kind));
  const picked = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
  const scale = 1 + Math.floor(completedCount / 4) * 0.5;
  const target = Math.max(2, Math.round(picked.base * scale));
  const rewardCoins = Math.round((28 + completedCount * 16) * (0.9 + Math.random() * 0.25));
  const rewardHearts = Math.max(3, Math.round(3 + completedCount * 0.8));

  return {
    uid,
    kind: picked.kind,
    title: picked.title(target),
    icon: picked.icon,
    target,
    progress: 0,
    rewardCoins,
    rewardHearts,
  };
}
