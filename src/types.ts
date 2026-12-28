export type BranchId = 'craft' | 'garden' | 'cats' | 'decor';

export type TimePhase = 'morning' | 'afternoon' | 'sunset' | 'night';

export type CropType = 'coffee' | 'berry' | 'matcha' | 'honey';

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

export interface PlotState {
  index: number;
  crop: CropType;
  progress: number; // 0..1
  unlocked: boolean;
  waterBoost: number; // seconds remaining
}

export interface GameStats {
  totalCoinsEarned: number;
  totalHeartsEarned: number;
  totalServed: number;
  totalHarvests: number;
  totalPets: number;
  totalFirefliesCaught: number;
  totalBrewClicks: number;
  playTimeSeconds: number;
}

export interface GameSettings {
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  lockedPhase: TimePhase | 'auto';
}

export interface GameSaveState {
  version: number;
  savedAt: number;
  coins: number;
  hearts: number;
  dayCount: number;
  /** 0..1 continuous cycle: 0-0.25 morning, 0.25-0.55 afternoon, 0.55-0.78 sunset, 0.78-1 night */
  timeOfDay: number;
  cozyMeter: number; // 0..100
  cozyRushRemaining: number; // seconds
  purchasedUpgrades: string[];
  claimedAchievements: string[];
  catPetCounts: Record<string, number>;
  plots: PlotState[];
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
  kind: 'sparkle' | 'heart' | 'steam' | 'water' | 'petal' | 'leaf';
  rotation: number;
  vRot: number;
}

export interface AmbientCollectible {
  id: number;
  kind: 'firefly' | 'petal';
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  life: number;
}
