export type BranchId = 'craft' | 'garden' | 'cats' | 'decor' | 'angler';

export type WaterZone = 'freshwater' | 'saltwater';

export type FirearmId = 'sniper' | 'rifle' | 'pistol' | 'shotgun' | 'smg';

export type GearPassiveId =
  | 'sprint_boots'
  | 'tac_vest'
  | 'pro_rod'
  | 'hollow_ammo'
  | 'golden_bait'
  | 'sonar_radar'
  | 'boat_engine'
  | 'armor_vest'
  | 'skill_mastery';

export type EquipmentId = FirearmId | GearPassiveId;

export type KnifeModelId =
  | 'tactical'
  | 'karambit'
  | 'butterfly'
  | 'katana'
  | 'kunai'
  | 'greatsword';

export type KnifeSkinId =
  | 'steel'
  | 'blue_gem'
  | 'marble_fade'
  | 'rgx_cyber'
  | 'kuronami'
  | 'reaver'
  | 'champions_gold'
  | 'printstream'
  | 'ruby'
  | 'emerald'
  | 'fade'
  | 'crimson_web'
  | 'dragon_gold'
  | 'frost_amethyst'
  | 'sakura_neon';

export type HotbarItemId = 'hand' | 'rod' | FirearmId | 'knife';

export type TimePhase = 'morning' | 'afternoon' | 'sunset' | 'night';

export type WeatherType = 'sunny' | 'rainy' | 'blossom' | 'snowy';

export type CropType = 'coffee' | 'berry' | 'matcha' | 'honey';

export type CatAccessoryId = 'none' | 'leaf' | 'ribbon' | 'beret' | 'chef' | 'flower' | 'crown';

export type SpecialGuestId = 'owl_poet' | 'deer_postman' | 'raccoon_critic';

export interface UpgradeNodeDef {
  id: string;
  branch: BranchId;
  name: string;
  subtitle: string;
  description: string;
  icon: string;
  coinCost: number;
  heartCost: number;
  requires: string[];
  /** Grid coordinates inside the branch tree (col 0..2, row 0..4) */
  col: number;
  row: number;
  effectTag: string;
}

export interface CatDef {
  id: string;
  name: string;
  title: string;
  breed: string;
  favorite: string;
  bio: string;
  role: 'barista' | 'gardener' | 'baker' | 'greeter' | 'stargazer';
  unlockUpgradeId: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  earInner: string;
  homeX: number;
  homeY: number;
  quotes: string[];
}

export interface CatAccessoryDef {
  id: CatAccessoryId;
  name: string;
  icon: string;
  heartCost: number;
  description: string;
}

export interface PostcardDef {
  id: string;
  title: string;
  sender: string;
  icon: string;
  palette: [string, string];
  message: string;
}

export interface SpecialGuestDef {
  id: SpecialGuestId;
  name: string;
  title: string;
  icon: string;
  greeting: string;
  rewardText: string;
}

export interface RecipeDef {
  id: string;
  name: string;
  icon: string;
  basePrice: number;
  heartChance: number;
  unlockUpgradeId: string | null;
  description: string;
  tag: string;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  rewardCoins: number;
  rewardHearts: number;
  check: (state: GameSaveState) => boolean;
}

export type QuestKind = 'brew' | 'pet' | 'harvest' | 'serve' | 'collect';

export interface ActiveQuest {
  uid: number;
  kind: QuestKind;
  title: string;
  icon: string;
  target: number;
  progress: number;
  rewardCoins: number;
  rewardHearts: number;
}

export interface PlotState {
  index: number;
  crop: CropType;
  progress: number; // 0..1
  unlocked: boolean;
  waterBoost: number; // seconds remaining
  squash?: number; // transient visual bounce
}

export interface GameStats {
  totalCoinsEarned: number;
  totalHeartsEarned: number;
  totalServed: number;
  totalHarvests: number;
  totalPets: number;
  totalFirefliesCaught: number;
  totalBrewClicks: number;
  totalSpecialGuests: number;
  totalPhotosTaken: number;
  playTimeSeconds: number;
}

export interface GameSettings {
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  rainAudioEnabled: boolean;
  lockedPhase: TimePhase | 'auto';
  lockedWeather: WeatherType | 'auto';
  lookSensitivity: number;
  invertLookY: boolean;
}

export type ForageKind = 'truffle' | 'blueberry' | 'honeycomb' | 'pinecone';

export type FishId =
  | 'koi_fry'
  | 'amber_crucian'
  | 'moss_crab'
  | 'jade_perch'
  | 'sakura_trout'
  | 'moon_eel'
  | 'starlight_glass'
  | 'sunlight_dragon_koi'
  | 'jade_catfish'
  | 'golden_emperor_koi'
  | 'sea_sardine'
  | 'coral_clownfish'
  | 'silver_mackerel'
  | 'golden_bream'
  | 'reef_grouper'
  | 'azure_flyingfish'
  | 'bluefin_tuna'
  | 'starlight_manta'
  | 'golden_sailfish'
  | 'star_whale_shark';

export type SpecialBrewId =
  | 'truffle_latte'
  | 'berry_souffle'
  | 'honey_coldbrew'
  | 'golden_cat_feast';

export interface ForageDef {
  id: ForageKind;
  name: string;
  icon: string;
  color: string;
  accent: string;
  rarity: '常见' | '精选' | '稀有';
  description: string;
}

export interface FishDef {
  id: FishId;
  name: string;
  icon: string;
  water: WaterZone;
  rarity: '普通' | '稀有' | '传说';
  color: string;
  coinReward: number;
  heartReward: number;
  weight: number;
  sweetZoneWidth: number;
  lore: string;
}

export interface SpecialBrewDef {
  id: SpecialBrewId;
  name: string;
  icon: string;
  ingredients: Partial<Record<ForageKind, number>>;
  fishCost: number;
  durationSec: number;
  buffLabel: string;
  description: string;
}

export interface GameSaveState {
  version: number;
  savedAt: number;
  coins: number;
  hearts: number;
  dayCount: number;
  /** 0..1 continuous cycle: 0-0.25 morning, 0.25-0.55 afternoon, 0.55-0.78 sunset, 0.78-1 night */
  timeOfDay: number;
  weather: WeatherType;
  weatherTimer: number;
  cozyMeter: number; // 0..100
  cozyRushRemaining: number; // seconds
  criticRushRemaining: number; // seconds from Raccoon Critic event
  purchasedUpgrades: string[];
  claimedAchievements: string[];
  unlockedAccessories: CatAccessoryId[];
  catAccessories: Record<string, CatAccessoryId>;
  catCustomNames: Record<string, string>;
  catLevels: Record<string, number>;
  catXp: Record<string, number>;
  catPetCounts: Record<string, number>;
  collectedPostcards: string[];
  activeQuests: ActiveQuest[];
  questsCompleted: number;
  plots: PlotState[];
  // v7.0–v8.0 Valley Foraging, Dual-Water Fishing, Special Kitchen & Range
  inventory: Record<ForageKind, number>;
  fishStock: number;
  fishCaught: Record<string, number>;
  fishRecords: Record<string, number>;
  fishingStreak: number;
  maxFishingStreak: number;
  totalFishCaught: number;
  totalForaged: number;
  totalSpecialsBrewed: number;
  totalTargetsHit: number;
  totalTargetsDestroyed: number;
  unlockedEquipment: EquipmentId[];
  equipmentLevels: Record<string, number>;
  ownedKnives: KnifeModelId[];
  ownedKnifeSkins: KnifeSkinId[];
  equippedKnife: KnifeModelId;
  equippedKnifeSkin: KnifeSkinId;
  playerLevel: number;
  playerXp: number;
  syncGunSkin: boolean;
  specialBuffId: SpecialBrewId | null;
  specialBuffRemaining: number;
  stats: GameStats;
  settings: GameSettings;
}

export interface OfflineRewardReport {
  elapsedSeconds: number;
  effectiveSeconds: number;
  coinsEarned: number;
  heartsEarned: number;
  cupsServed: number;
}

export interface CatEntity {
  id: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: -1 | 1;
  state: 'idle' | 'walk' | 'sleep' | 'happy' | 'work';
  stateTimer: number;
  walkPhase: number;
  blinkTimer: number;
  bounceY: number;
  squash: number; // -1..1 elastic squash/stretch
  speechText: string | null;
  speechTimer: number;
}

export type VisitorSpecies = 'shiba' | 'fox' | 'bunny' | 'bear' | 'owl';

export interface VisitorEntity {
  uid: number;
  species: VisitorSpecies;
  name: string;
  x: number;
  y: number;
  seatIndex: number;
  state: 'entering' | 'waiting' | 'drinking' | 'leaving';
  orderRecipeId: string;
  waitProgress: number; // 0..1
  drinkProgress: number; // 0..1
  walkPhase: number;
  facing: -1 | 1;
  moodColor: string;
  squash: number;
}

export interface SpecialGuestEntity {
  uid: number;
  id: SpecialGuestId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  state: 'arriving' | 'waiting' | 'leaving';
  lifeTimer: number;
  walkPhase: number;
  bounceY: number;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  alpha: number;
  scale: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'sparkle' | 'heart' | 'steam' | 'water' | 'petal' | 'leaf' | 'snow' | 'ripple';
  rotation: number;
  vRot: number;
}

export interface AmbientCollectible {
  id: number;
  kind: 'firefly' | 'petal' | 'snowflake';
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  life: number;
}
