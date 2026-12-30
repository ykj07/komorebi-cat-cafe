import { ACHIEVEMENTS } from '../data/achievements.ts';
import {
  getEquipmentActionCost,
  getEquipmentDef,
  getWeaponRuntimeStats,
  type WeaponRuntimeStats,
} from '../data/equipment.ts';
import { CATS, getCatById } from '../data/cats.ts';
import {
  CAT_ACCESSORIES,
  POSTCARDS,
  SPECIAL_GUESTS,
  WEATHER_META,
  createQuest,
} from '../data/extras.ts';
import { getKnifeModelDef, getKnifeSkinDef } from '../data/knives.ts';
import { RECIPES, getRecipeById } from '../data/recipes.ts';
import { UPGRADES, getUpgradeById } from '../data/upgrades.ts';
import { FORAGE_DEFS, getFishById, SPECIAL_BREWS } from '../data/valleyGameplay.ts';
import type {
  AmbientCollectible,
  CatAccessoryId,
  CatEntity,
  CropType,
  EquipmentId,
  FirearmId,
  FishId,
  FloatingText,
  ForageKind,
  GameSaveState,
  KnifeModelId,
  KnifeSkinId,
  OfflineRewardReport,
  Particle,
  QuestKind,
  SpecialBrewId,
  SpecialGuestEntity,
  SpecialGuestId,
  TimePhase,
  VisitorEntity,
  VisitorSpecies,
  WeatherType,
} from '../types.ts';
import { AudioEngine } from './audio.ts';
import {
  clearSaveStorage,
  createInitialSaveState,
  exportSaveCode,
  importSaveCode,
  loadSaveFromStorage,
  persistSaveToStorage,
} from './storage.ts';

export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 780;

export const PLOT_POSITIONS: ReadonlyArray<{ x: number; y: number; crop: CropType; label: string }> = [
  { x: 185, y: 455, crop: 'coffee', label: '森间咖啡豆' },
  { x: 335, y: 455, crop: 'berry', label: '庭院甜草莓' },
  { x: 185, y: 585, crop: 'matcha', label: '嫩绿抹茶叶' },
  { x: 335, y: 585, crop: 'honey', label: '暖阳蜂蜜花' },
];

export const SEAT_POSITIONS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 540, y: 575 },
  { x: 705, y: 605 },
  { x: 865, y: 558 },
];

export const COUNTER_ZONE = { x: 500, y: 315, w: 380, h: 120 };

const VISITOR_NAMES: Record<VisitorSpecies, string[]> = {
  shiba: ['阿柴', '豆包', '大福'],
  fox: ['绒绒', '赤枫', '柚子'],
  bunny: ['奶糖', '雪球', '糯米'],
  bear: ['栗子', '可可', '松果'],
  owl: ['波波', '星野', '墨墨'],
};

const VISITOR_SPECIES: VisitorSpecies[] = ['shiba', 'fox', 'bunny', 'bear', 'owl'];
const WEATHER_CYCLE: WeatherType[] = ['sunny', 'rainy', 'blossom', 'snowy'];
const SPECIAL_GUEST_IDS: SpecialGuestId[] = ['owl_poet', 'deer_postman', 'raccoon_critic'];

export type ValleyLandmarkId = 'koi' | 'ocean_pier' | 'campfire' | 'well' | 'telescope' | 'picnic';

export interface ToastMessage {
  id: number;
  icon: string;
  title: string;
  detail: string;
}

const TELESCOPE_POEMS_DAY = [
  '「远山松浪起，白桦映晴空，风里都是烘焙咖啡豆的香气。」',
  '「一尾红白锦鲤穿过荷叶影，把午后的阳光摇碎成了金箔。」',
  '「云朵像刚打发好的奶泡，慢悠悠飘过日光小筑的红瓦屋顶。」',
  '「山泉从青苔石间跌落，连林间的蝴蝶都在赶赴今天的下午茶。」',
];

const TELESCOPE_POEMS_NIGHT = [
  '「银河低垂在八角凉亭之上，木桥灯笼与星光在池面连成双星。」',
  '「猫头鹰诗人正掠过树梢，林间萤火为晚归的旅人点亮石径。」',
  '「暖炉与篝火把星夜烘得微甜，愿每一颗路过的星都落进咖啡杯里。」',
  '「听见松林深处的风铃了吗？那是山谷寄给店长的一封晚安信。」',
];

export class GameEngine {
  public state: GameSaveState;
  public audio: AudioEngine;

  public cats: CatEntity[] = [];
  public visitors: VisitorEntity[] = [];
  public specialGuest: SpecialGuestEntity | null = null;
  public floatingTexts: FloatingText[] = [];
  public particles: Particle[] = [];
  public collectibles: AmbientCollectible[] = [];

  public counterBounce = 0;
  public sprinklerPulse = 0;
  public photoFlash = 0;
  public offlineReport: OfflineRewardReport | null = null;
  public pendingToasts: ToastMessage[] = [];
  public landmarkCooldowns: Record<ValleyLandmarkId, number> = {
    koi: 0,
    ocean_pier: 0,
    campfire: 0,
    well: 0,
    telescope: 0,
    picnic: 0,
  };

  private nextUid = 1;
  private visitorSpawnTimer = 1.6;
  private specialGuestTimer = 22;
  private autoBakeTimer = 0;
  private sprinklerTimer = 0;
  private collectibleTimer = 3.0;
  private steamTimer = 0;
  private weatherParticleTimer = 0;
  private saveTimer = 0;
  private listeners: Array<() => void> = [];

  constructor(audio: AudioEngine) {
    this.audio = audio;
    const loaded = loadSaveFromStorage();
    if (loaded) {
      this.state = loaded;
      this.syncPlotsWithUpgrades();
      this.offlineReport = this.calculateAndApplyOfflineProgress();
    } else {
      this.state = createInitialSaveState();
    }

    this.audio.setSfxEnabled(this.state.settings.sfxEnabled);
    this.audio.setBgmEnabled(this.state.settings.bgmEnabled);
    this.audio.setRainAudioEnabled(this.state.settings.rainAudioEnabled);
    this.audio.setWeatherRaining(this.getWeather() === 'rainy');
    this.syncCatEntities();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public pushToast(icon: string, title: string, detail: string): void {
    this.pendingToasts.push({ id: this.nextUid++, icon, title, detail });
    this.notify();
  }

  public consumeToasts(): ToastMessage[] {
    if (this.pendingToasts.length === 0) return [];
    const copy = [...this.pendingToasts];
    this.pendingToasts = [];
    return copy;
  }

  public hasUpgrade(id: string): boolean {
    return this.state.purchasedUpgrades.includes(id);
  }

  public getCatDisplayName(catId: string): string {
    const custom = this.state.catCustomNames[catId]?.trim();
    if (custom) return custom;
    return getCatById(catId)?.name ?? catId;
  }

  public getCatLevel(catId: string): number {
    return Math.max(1, this.state.catLevels[catId] ?? 1);
  }

  public getCatXpNeeded(level: number): number {
    return 18 + (level - 1) * 14;
  }

  public getCatBonusMultiplier(): number {
    let totalBonusLevels = 0;
    for (const c of CATS) {
      const unlocked = c.unlockUpgradeId === null || this.hasUpgrade(c.unlockUpgradeId);
      if (unlocked) {
        totalBonusLevels += Math.max(0, this.getCatLevel(c.id) - 1);
      }
    }
    return 1 + totalBonusLevels * 0.06;
  }

  public canUnlockUpgrade(id: string): {
    available: boolean;
    purchased: boolean;
    prereqMet: boolean;
    canAfford: boolean;
  } {
    const def = getUpgradeById(id);
    if (!def) {
      return { available: false, purchased: false, prereqMet: false, canAfford: false };
    }
    const purchased = this.hasUpgrade(id);
    const prereqMet = def.requires.every((req) => this.hasUpgrade(req));
    const canAfford =
      this.state.coins >= def.coinCost && this.state.hearts >= def.heartCost;
    return {
      available: !purchased && prereqMet && canAfford,
      purchased,
      prereqMet,
      canAfford,
    };
  }

  public getTimePhase(): TimePhase {
    if (this.state.settings.lockedPhase !== 'auto') {
      return this.state.settings.lockedPhase;
    }
    const t = this.state.timeOfDay;
    if (t < 0.25) return 'morning';
    if (t < 0.56) return 'afternoon';
    if (t < 0.78) return 'sunset';
    return 'night';
  }

  public getWeather(): WeatherType {
    if (this.state.settings.lockedWeather !== 'auto') {
      return this.state.settings.lockedWeather;
    }
    return this.state.weather;
  }

  private lastEmoteRewardAt = 0;

  public grantEmoteBonus(catsNearby: number): number {
    const now = performance.now();
    if (now - this.lastEmoteRewardAt < 3200) return 0;
    this.lastEmoteRewardAt = now;
    const gain = Math.max(1, 1 + Math.min(4, catsNearby));
    this.state.hearts += gain;
    this.notify();
    return gain;
  }

  public getGlobalMultiplier(): number {
    let mult = this.getCatBonusMultiplier();
    if (this.hasUpgrade('decor_lanterns')) mult *= 1.3;
    if (this.hasUpgrade('decor_fountain')) mult *= 1.5;
    if (this.hasUpgrade('cat_soot')) mult *= 1.6;

    const phase = this.getTimePhase();
    if ((phase === 'sunset' || phase === 'night') && this.hasUpgrade('craft_starlight')) {
      mult *= 1.8;
    }

    if (this.getWeather() === 'snowy') {
      mult *= 1.25;
    }

    if (this.state.cozyRushRemaining > 0) {
      mult *= this.hasUpgrade('decor_vinyl') ? 1.8 : 1.5;
    }
    if (this.state.criticRushRemaining > 0) {
      mult *= 2.0;
    }
    // v8.0 Balanced Fish Codex permanent collection bonus (+1.5% per unique species, max +24% across 16)
    const uniqueFish = this.getUniqueFishCount();
    if (uniqueFish > 0) {
      mult *= 1 + uniqueFish * 0.015;
    }
    // v7.0 Active Signature Special Brew fever buff
    if (this.state.specialBuffRemaining > 0 && this.state.specialBuffId) {
      if (this.state.specialBuffId === 'truffle_latte') mult *= 2.0;
      else if (this.state.specialBuffId === 'honey_coldbrew') mult *= 2.2;
      else if (this.state.specialBuffId === 'golden_cat_feast') mult *= 2.4;
      else if (this.state.specialBuffId === 'berry_souffle') mult *= 1.4;
    }
    return mult;
  }

  public getBrewClickValue(): number {
    let base = 3;
    if (this.hasUpgrade('craft_pour_over')) base *= 2;
    if (this.hasUpgrade('craft_espresso')) base *= 1.35;
    if (this.hasUpgrade('craft_bakery')) base *= 1.5;
    return Math.max(1, Math.round(base * this.getGlobalMultiplier()));
  }

  public getUnlockedRecipes() {
    return RECIPES.filter(
      (r) => r.unlockUpgradeId === null || this.hasUpgrade(r.unlockUpgradeId),
    );
  }

  public getRecipePrice(recipeId: string): number {
    const rec = getRecipeById(recipeId) ?? RECIPES[0];
    let price = rec.basePrice;
    if (this.hasUpgrade('craft_pour_over')) price *= 1.4;
    if (this.hasUpgrade('craft_matcha')) price *= 1.25;
    if (this.hasUpgrade('craft_bakery')) price *= 1.75;
    return Math.max(1, Math.round(price * this.getGlobalMultiplier()));
  }

  public getPlotHarvestReward(crop: CropType): number {
    const baseMap: Record<CropType, number> = {
      coffee: 9,
      berry: 13,
      matcha: 24,
      honey: 45,
    };
    let val = baseMap[crop];
    if (this.hasUpgrade('garden_watering')) val *= 1.6;
    if (this.hasUpgrade('garden_sprinkler')) val *= 1.6;
    if (this.hasUpgrade('garden_greenhouse')) val *= 2;
    return Math.max(1, Math.round(val * this.getGlobalMultiplier()));
  }

  public getEstimatedCoinsPerSecond(): number {
    const unlockedRecipes = this.getUnlockedRecipes();
    const avgPrice =
      unlockedRecipes.reduce((acc, r) => acc + this.getRecipePrice(r.id), 0) /
      unlockedRecipes.length;

    const visitInterval = this.hasUpgrade('cat_dango') ? 4.4 : 6.8;
    const customerCps = avgPrice / visitInterval;

    const mochiRate = this.hasUpgrade('cat_mochi_treat') ? 2.8 : 1.4;
    const mochiCps = (this.getBrewClickValue() * 0.45 * mochiRate) / 3.2;

    const cloudCps = this.hasUpgrade('cat_cloud') ? 9 * this.getGlobalMultiplier() : 0;

    let gardenCps = 0;
    if (this.hasUpgrade('cat_oreo')) {
      const weatherMult = this.getWeather() === 'rainy' ? 1.6 : 1;
      const growthSpeed =
        0.075 *
        weatherMult *
        (this.hasUpgrade('garden_watering') ? 1.45 : 1) *
        (this.hasUpgrade('garden_sprinkler') ? 1.4 : 1);
      for (const plot of this.state.plots) {
        if (plot.unlocked) {
          gardenCps += this.getPlotHarvestReward(plot.crop) * growthSpeed;
        }
      }
    }

    return customerCps + mochiCps + cloudCps + gardenCps;
  }

  public getMaxOfflineHours(): number {
    return this.hasUpgrade('decor_fountain') ? 12 : 4;
  }

  private calculateAndApplyOfflineProgress(): OfflineRewardReport | null {
    const now = Date.now();
    const elapsedSeconds = Math.floor((now - this.state.savedAt) / 1000);
    if (elapsedSeconds < 25) return null;

    const maxSec = this.getMaxOfflineHours() * 3600;
    const effectiveSeconds = Math.min(elapsedSeconds, maxSec);
    const cps = Math.max(1.2, this.getEstimatedCoinsPerSecond());
    const coinsEarned = Math.max(1, Math.round(cps * effectiveSeconds * 0.65));
    const cupsServed = Math.max(1, Math.floor(effectiveSeconds / 12));
    const heartsEarned = Math.max(
      1,
      Math.floor(cupsServed * (this.hasUpgrade('cat_dango') ? 0.55 : 0.25)),
    );

    this.addCoins(coinsEarned);
    this.addHearts(heartsEarned);
    this.state.stats.totalServed += cupsServed;
    this.state.savedAt = now;
    persistSaveToStorage(this.state);

    return {
      elapsedSeconds,
      effectiveSeconds,
      coinsEarned,
      heartsEarned,
      cupsServed,
    };
  }

  public dismissOfflineReport(): void {
    this.offlineReport = null;
    this.notify();
  }

  public buyUpgrade(id: string): boolean {
    const def = getUpgradeById(id);
    if (!def) return false;
    const status = this.canUnlockUpgrade(id);
    if (!status.available) return false;

    this.state.coins -= def.coinCost;
    this.state.hearts -= def.heartCost;
    this.state.purchasedUpgrades.push(id);

    this.syncPlotsWithUpgrades();
    this.syncCatEntities();
    this.audio.playUpgrade();

    this.spawnFloatingText(680, 290, `解锁 ${def.name}！`, '#d97736', 1.25);
    this.spawnBurst(680, 320, 'sparkle', 18, '#f7c96b');
    this.pushToast(def.icon, `已解锁：${def.name}`, def.effectTag);
    this.saveNow();
    this.notify();
    return true;
  }

  public buyOrEquipAccessory(catId: string, accId: CatAccessoryId): boolean {
    const acc = CAT_ACCESSORIES.find((a) => a.id === accId);
    if (!acc) return false;

    if (!this.state.unlockedAccessories.includes(accId)) {
      if (this.state.hearts < acc.heartCost) return false;
      this.state.hearts -= acc.heartCost;
      this.state.unlockedAccessories.push(accId);
      this.audio.playUpgrade();
      this.pushToast(acc.icon, `解锁头饰：${acc.name}`, '现在所有猫咪都可以自由佩戴啦！');
    } else {
      this.audio.playSparkle();
    }

    this.state.catAccessories[catId] = accId;
    const entity = this.cats.find((c) => c.id === catId);
    if (entity) {
      entity.bounceY = 14;
      entity.squash = 0.28;
      entity.speechText = accId === 'none' ? '轻装上阵喵~' : `喜欢我的${acc.name}吗？`;
      entity.speechTimer = 2.6;
      this.spawnBurst(entity.x, entity.y - 28, 'sparkle', 8, '#f7c96b');
    }
    this.saveNow();
    this.notify();
    return true;
  }

  public feedCatTreat(catId: string): boolean {
    const level = this.getCatLevel(catId);
    if (level >= 10) return false;
    const heartCost = 3 + Math.floor(level / 2);
    if (this.state.hearts < heartCost) return false;

    this.state.hearts -= heartCost;
    this.addCatXp(catId, 16);
    const entity = this.cats.find((c) => c.id === catId);
    if (entity) {
      entity.state = 'happy';
      entity.stateTimer = 2.4;
      entity.bounceY = 16;
      entity.squash = 0.35;
      entity.speechText = '小鱼干太香啦 🐟💖';
      entity.speechTimer = 2.8;
      this.spawnBurst(entity.x, entity.y - 26, 'heart', 9, '#f0717a');
    }
    this.audio.playPurr();
    this.saveNow();
    this.notify();
    return true;
  }

  public renameCat(catId: string, newName: string): void {
    const cleaned = newName.trim().slice(0, 8);
    if (cleaned) {
      this.state.catCustomNames[catId] = cleaned;
    } else {
      delete this.state.catCustomNames[catId];
    }
    this.saveNow();
    this.notify();
  }

  private addCatXp(catId: string, amount: number): void {
    const level = this.getCatLevel(catId);
    if (level >= 10) return;
    let xp = (this.state.catXp[catId] ?? 0) + amount;
    let curLevel = level;
    while (curLevel < 10 && xp >= this.getCatXpNeeded(curLevel)) {
      xp -= this.getCatXpNeeded(curLevel);
      curLevel += 1;
      const name = this.getCatDisplayName(catId);
      this.audio.playUpgrade();
      this.pushToast('🌟', `${name} 升至 Lv.${curLevel}！`, '全店收益永久 +6%');
    }
    this.state.catLevels[catId] = curLevel;
    this.state.catXp[catId] = curLevel >= 10 ? 0 : xp;
  }

  public claimQuest(uid: number): boolean {
    const idx = this.state.activeQuests.findIndex((q) => q.uid === uid);
    if (idx === -1) return false;
    const q = this.state.activeQuests[idx];
    if (q.progress < q.target) return false;

    this.addCoins(q.rewardCoins);
    this.addHearts(q.rewardHearts);
    this.state.questsCompleted += 1;
    this.audio.playUpgrade();
    this.pushToast(
      q.icon,
      `委托完成：${q.title}`,
      `获得 +${q.rewardCoins} 🪙 · +${q.rewardHearts} 💖`,
    );

    const otherKinds = this.state.activeQuests
      .filter((x) => x.uid !== uid)
      .map((x) => x.kind);
    this.state.activeQuests[idx] = createQuest(
      Date.now() + Math.floor(Math.random() * 1000),
      this.state.questsCompleted,
      otherKinds,
    );
    this.saveNow();
    this.notify();
    return true;
  }

  private advanceQuest(kind: QuestKind, delta = 1): void {
    let changed = false;
    for (const q of this.state.activeQuests) {
      if (q.kind === kind && q.progress < q.target) {
        q.progress = Math.min(q.target, q.progress + delta);
        changed = true;
      }
    }
    if (changed) this.notify();
  }

  public claimAchievement(id: string): boolean {
    if (this.state.claimedAchievements.includes(id)) return false;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def || !def.check(this.state)) return false;

    this.state.claimedAchievements.push(id);
    this.addCoins(def.rewardCoins);
    this.addHearts(def.rewardHearts);
    this.audio.playUpgrade();
    this.pushToast(
      def.icon,
      `成就达成：${def.name}`,
      `获得 +${def.rewardCoins} 金币 · +${def.rewardHearts} 心意`,
    );
    this.saveNow();
    this.notify();
    return true;
  }

  public getClaimableGoalsBadgeCount(): number {
    const achReady = ACHIEVEMENTS.filter(
      (a) => !this.state.claimedAchievements.includes(a.id) && a.check(this.state),
    ).length;
    const questReady = this.state.activeQuests.filter((q) => q.progress >= q.target).length;
    return achReady + questReady;
  }

  public getAvailableUpgradeCount(): number {
    return UPGRADES.filter((u) => this.canUnlockUpgrade(u.id).available).length;
  }

  public toggleSfx(): void {
    this.state.settings.sfxEnabled = !this.state.settings.sfxEnabled;
    this.audio.setSfxEnabled(this.state.settings.sfxEnabled);
    this.saveNow();
    this.notify();
  }

  public toggleBgm(): void {
    this.state.settings.bgmEnabled = !this.state.settings.bgmEnabled;
    this.audio.setBgmEnabled(this.state.settings.bgmEnabled);
    this.saveNow();
    this.notify();
  }

  public cycleTimeLock(): void {
    const order: Array<TimePhase | 'auto'> = ['auto', 'morning', 'afternoon', 'sunset', 'night'];
    const idx = order.indexOf(this.state.settings.lockedPhase);
    this.state.settings.lockedPhase = order[(idx + 1) % order.length];
    this.saveNow();
    this.notify();
  }

  public cycleWeatherLock(): void {
    const order: Array<WeatherType | 'auto'> = ['auto', 'sunny', 'rainy', 'blossom', 'snowy'];
    const idx = order.indexOf(this.state.settings.lockedWeather);
    this.state.settings.lockedWeather = order[(idx + 1) % order.length];
    const w = this.getWeather();
    this.audio.setWeatherRaining(w === 'rainy');
    const meta = WEATHER_META[w];
    this.pushToast(
      meta.icon,
      this.state.settings.lockedWeather === 'auto' ? `天气：自然轮换（${meta.name}）` : `天气定格：${meta.name}`,
      meta.bonusText,
    );
    this.saveNow();
    this.notify();
  }

  public setLookSensitivity(value: number): void {
    const clamped = Math.max(0.3, Math.min(2.0, Math.round(value * 20) / 20));
    if (Math.abs(this.state.settings.lookSensitivity - clamped) < 0.001) return;
    this.state.settings.lookSensitivity = clamped;
    this.saveNow();
    this.notify();
  }

  public toggleInvertLookY(): void {
    this.state.settings.invertLookY = !this.state.settings.invertLookY;
    this.saveNow();
    this.notify();
  }

  public recordPhotoTaken(): void {
    this.photoFlash = 1;
    this.state.stats.totalPhotosTaken += 1;
    this.audio.playShutter();
    this.pushToast('📸', '拍立得留念已保存！', '已定格此刻温柔的猫咖时光');
    this.saveNow();
    this.notify();
  }

  public saveNow(): void {
    persistSaveToStorage(this.state);
  }

  public exportSave(): string {
    return exportSaveCode(this.state);
  }

  public importSave(code: string): boolean {
    const parsed = importSaveCode(code);
    if (!parsed) return false;
    this.state = parsed;
    this.syncPlotsWithUpgrades();
    this.syncCatEntities();
    this.visitors = [];
    this.specialGuest = null;
    this.audio.setSfxEnabled(this.state.settings.sfxEnabled);
    this.audio.setBgmEnabled(this.state.settings.bgmEnabled);
    this.audio.setWeatherRaining(this.getWeather() === 'rainy');
    this.saveNow();
    this.pushToast('📦', '存档导入成功', '欢迎回到你的森间猫咖！');
    this.notify();
    return true;
  }

  public resetGame(): void {
    clearSaveStorage();
    this.state = createInitialSaveState();
    this.visitors = [];
    this.specialGuest = null;
    this.collectibles = [];
    this.floatingTexts = [];
    this.particles = [];
    this.syncCatEntities();
    this.audio.setSfxEnabled(this.state.settings.sfxEnabled);
    this.audio.setBgmEnabled(this.state.settings.bgmEnabled);
    this.audio.setWeatherRaining(false);
    this.saveNow();
    this.pushToast('🌱', '已开启新的日光篇章', '年糕店长已就位，欢迎重新开店！');
    this.notify();
  }

  public petCatById(catId: string): void {
    const cat = this.cats.find((c) => c.id === catId);
    if (cat) {
      this.handlePetCat(cat);
    }
  }

  public getLandmarkCooldown(id: ValleyLandmarkId): number {
    return this.landmarkCooldowns[id];
  }

  /** Interactive v6.0 valley landmark activities with generous cozy rewards & soft cooldowns */
  public interactValleyLandmark(id: ValleyLandmarkId): boolean {
    this.audio.unlock();
    const rem = this.landmarkCooldowns[id];
    if (rem > 0.1) {
      this.pushToast('⏳', '稍作歇息一下', `还需 ${Math.ceil(rem)} 秒即可再次互动`);
      return false;
    }

    const cps = Math.max(1.5, this.getEstimatedCoinsPerSecond());

    if (id === 'well') {
      this.landmarkCooldowns.well = 10;
      let watered = 0;
      for (let i = 0; i < this.state.plots.length; i++) {
        const plot = this.state.plots[i];
        if (!plot.unlocked) continue;
        watered += 1;
        plot.squash = 0.3;
        plot.waterBoost = 8;
        plot.progress = Math.min(1, plot.progress + 0.36);
        const pos = PLOT_POSITIONS[i];
        this.spawnBurst(pos.x, pos.y - 12, 'water', 8, '#6bb7d6');
      }
      this.addHearts(2);
      this.addCozyMeter(9);
      this.audio.playWater();
      this.pushToast('🪣', '打起清冽山泉！', `已同步灌溉 ${watered} 块花圃加速生长，获 +2 💖`);
    } else if (id === 'koi') {
      this.landmarkCooldowns.koi = 9;
      const coins = Math.max(10, Math.round(cps * 6));
      this.addCoins(coins);
      this.addHearts(2);
      this.addCozyMeter(11);
      this.audio.playSparkle();
      this.pushToast('🐟', '荷塘锦鲤跃波抢食', `锦鲤绕着莲叶欢快转圈：+${coins} 🪙 · +2 💖`);
    } else if (id === 'campfire') {
      this.landmarkCooldowns.campfire = 11;
      const phase = this.getTimePhase();
      const nightBonus = phase === 'night' || phase === 'sunset' ? 1 : 0;
      const coins = Math.max(12, Math.round(cps * 7));
      const hearts = 2 + nightBonus;
      this.addCoins(coins);
      this.addHearts(hearts);
      this.addCozyMeter(15);
      this.audio.playSparkle();
      this.pushToast(
        '🔥',
        nightBonus ? '星夜篝火烤棉花糖 ✨' : '林间篝火添柴烤棉花糖',
        `暖意融融，暖心槽大幅提升！+${coins} 🪙 · +${hearts} 💖`,
      );
    } else if (id === 'telescope') {
      this.landmarkCooldowns.telescope = 12;
      const phase = this.getTimePhase();
      const pool =
        phase === 'night' || phase === 'sunset' ? TELESCOPE_POEMS_NIGHT : TELESCOPE_POEMS_DAY;
      const poem = pool[Math.floor(Math.random() * pool.length)];
      const coins = Math.max(15, Math.round(cps * 8));
      this.addCoins(coins);
      this.addHearts(3);
      this.addCozyMeter(12);
      this.audio.playSpecialGuest();
      this.pushToast('🔭', `观星亭风物诗签（+${coins}🪙 +3💖）`, poem);
    } else if (id === 'picnic') {
      this.landmarkCooldowns.picnic = 10;
      const coins = Math.max(10, Math.round(cps * 6));
      this.addCoins(coins);
      this.addHearts(2);
      this.addCozyMeter(13);
      for (const cat of this.cats) {
        cat.state = 'happy';
        cat.stateTimer = 2.6;
        cat.bounceY = 14;
        cat.squash = 0.28;
        cat.speechText = '野餐草莓塔好香喵～ 🍓';
        cat.speechTimer = 3.0;
      }
      this.audio.playPurr();
      this.pushToast('🧺', '草坪野餐下午茶', `全店猫咪都被香气吸引过来啦！+${coins} 🪙 · +2 💖`);
    }

    this.notify();
    return true;
  }

  public getUniqueFishCount(): number {
    return Object.values(this.state.fishCaught).filter((n) => n > 0).length;
  }

  public getCraftableSpecialCount(): number {
    return SPECIAL_BREWS.filter((b) => this.canCraftSpecial(b.id)).length;
  }

  public collectForageItem(kind: ForageKind): { coins: number; hearts: number } {
    this.audio.unlock();
    const def = FORAGE_DEFS[kind];
    this.state.inventory[kind] = (this.state.inventory[kind] ?? 0) + 1;
    this.state.totalForaged += 1;

    const coins = kind === 'pinecone' ? 18 : kind === 'honeycomb' ? 12 : 8;
    const hearts = kind === 'pinecone' ? 3 : 1;
    this.addCoins(coins);
    this.addHearts(hearts);
    this.addCozyMeter(6);
    this.advanceQuest('collect', 1);
    this.audio.playSparkle();
    this.pushToast(
      def.icon,
      `采到 ${def.name} ×1`,
      `已入袋（共 ${this.state.inventory[kind]} 份，可去「手账 → 特调厨房」合成）· +${coins}🪙 +${hearts}💖`,
    );
    this.notify();
    return { coins, hearts };
  }

  public fishingFrenzyRemaining = 0;

  public getFishingPower(): number {
    const proRod = this.getEquipmentLevel('pro_rod');
    const bait = this.getEquipmentLevel('golden_bait');
    const sonar = this.getEquipmentLevel('sonar_radar');
    const uniqueFish = Object.keys(this.state.fishCaught).length;
    let power = 50 + proRod * 35 + bait * 28 + sonar * 32 + uniqueFish * 8;
    if (this.hasUpgrade('angler_bamboo_rod')) power += 25;
    if (this.hasUpgrade('angler_ocean_rod')) power += 40;
    if (this.hasUpgrade('angler_legend_lure')) power += 60;
    if (this.fishingFrenzyRemaining > 0) power = Math.round(power * 1.5);
    return power;
  }

  public resetFishingStreak(): void {
    this.state.fishingStreak = 0;
  }

  public getFishPriceMultiplier(water: 'freshwater' | 'saltwater'): number {
    let mult = 1;
    if (this.hasUpgrade('angler_bamboo_rod')) mult *= 1.45;
    if (water === 'saltwater' && this.hasUpgrade('angler_ocean_rod')) mult *= 1.6;
    if (this.hasUpgrade('angler_fish_market')) mult *= 1.85;
    if (this.hasUpgrade('angler_legend_lure')) mult *= 1.6;
    const proRodLv = this.getEquipmentLevel('pro_rod');
    if (proRodLv > 0) mult *= 1 + proRodLv * 0.25;
    if (this.fishingFrenzyRemaining > 0) {
      mult *= 1.65 + this.getEquipmentLevel('sonar_radar') * 0.3;
    }
    return mult;
  }

  public getFishMarketStockPrice(): number {
    const unit = this.hasUpgrade('angler_fish_market') ? 55 : 28;
    const bonus = (this.hasUpgrade('angler_legend_lure') ? 1.4 : 1) * (1 + this.getEquipmentLevel('pro_rod') * 0.2);
    return Math.round(unit * bonus);
  }

  public sellAllFishStock(): { sold: number; coins: number } {
    if (this.state.fishStock <= 0) return { sold: 0, coins: 0 };
    const sold = this.state.fishStock;
    const coins = sold * this.getFishMarketStockPrice();
    this.state.fishStock = 0;
    this.addCoins(coins);
    this.audio.playCoin();
    this.pushToast('🐟', `渔市售出 ${sold} 尾鲜鱼！`, `获得 +${coins} 🪙，快去商店强化渔具与枪械吧！`);
    this.saveNow();
    this.notify();
    return { sold, coins };
  }

  public recordFishCatch(
    fishId: FishId,
    perfect: boolean,
    kg = 1.0,
    grade: '普通' | '肥美' | '巨物' | '鱼王' = '普通',
    priceMult = 1.0,
  ): { coins: number; hearts: number; isNew: boolean; isRecord: boolean; frenzyActive: boolean } {
    this.audio.unlock();
    const def = getFishById(fishId);
    const prev = this.state.fishCaught[fishId] ?? 0;
    const isNew = prev === 0;
    this.state.fishCaught[fishId] = prev + 1;
    this.state.fishStock += 1;
    this.state.totalFishCaught += 1;

    // Update fishing streak & trigger 《渔力全开》 (Fishing Frenzy) at 3+ consecutive catches!
    this.state.fishingStreak = (this.state.fishingStreak ?? 0) + 1;
    if (this.state.fishingStreak > (this.state.maxFishingStreak ?? 0)) {
      this.state.maxFishingStreak = this.state.fishingStreak;
    }
    const justTriggeredFrenzy = this.state.fishingStreak === 3 && this.fishingFrenzyRemaining <= 0;
    if (this.state.fishingStreak >= 3) {
      this.fishingFrenzyRemaining = 18;
    }

    // Track personal best weight record per species
    const prevRec = this.state.fishRecords[fishId] ?? 0;
    const isRecord = kg > prevRec;
    if (isRecord) {
      this.state.fishRecords[fishId] = kg;
    }

    const perfMult = perfect ? 1.4 : 1.0;
    const rodMult = this.getFishPriceMultiplier(def.water);
    const recordBonus = isRecord && !isNew ? 1.25 : 1.0;
    const coins = Math.round(def.coinReward * perfMult * rodMult * priceMult * recordBonus);
    const hearts = Math.round(def.heartReward * (perfect ? 1.5 : 1) * (grade === '鱼王' ? 2 : 1));
    this.addCoins(coins);
    this.addHearts(hearts);
    this.addCozyMeter(perfect ? 14 : 9);
    this.audio.playSpecialGuest();

    const waterTag = def.water === 'saltwater' ? '🌊 咸水' : '🏞️ 淡水';
    const gradeTag = grade === '普通' ? '' : `[${grade}] `;
    this.pushToast(
      grade === '鱼王' ? '👑' : def.icon,
      justTriggeredFrenzy
        ? `⚡ 渔力全开！${gradeTag}${def.name} (${kg}kg)`
        : isRecord && !isNew
          ? `🏆 破纪录！${gradeTag}${def.name} ${kg}kg`
          : isNew
            ? `🎣 新图鉴：[${waterTag}] ${def.name} (${kg}kg)`
            : `🎣 ${gradeTag}${def.name} · ${kg}kg`,
      `卖出 +${coins} 🪙 · +${hearts} 💖 · 连竿 ${this.state.fishingStreak}${this.fishingFrenzyRemaining > 0 ? ' · ⚡渔力全开中!' : ''}`,
    );
    this.saveNow();
    this.notify();
    return { coins, hearts, isNew, isRecord, frenzyActive: this.fishingFrenzyRemaining > 0 };
  }

  public getEquipmentLevel(id: EquipmentId): number {
    return Math.max(0, Math.floor(this.state.equipmentLevels[id] ?? 0));
  }

  public hasEquipment(id: EquipmentId): boolean {
    return this.getEquipmentLevel(id) > 0 || this.state.unlockedEquipment.includes(id);
  }

  public getWeaponStats(id: FirearmId): WeaponRuntimeStats {
    return getWeaponRuntimeStats(
      id,
      Math.max(1, this.getEquipmentLevel(id)),
      this.getEquipmentLevel('tac_vest'),
      this.getEquipmentLevel('hollow_ammo'),
    );
  }

  public getMoveSpeedMultiplier(): number {
    return 1 + this.getEquipmentLevel('sprint_boots') * 0.14;
  }

  public getJumpVelocityMultiplier(): number {
    return 1 + this.getEquipmentLevel('sprint_boots') * 0.1;
  }

  public getBoatEngineLevel(): number {
    return this.getEquipmentLevel('boat_engine');
  }

  public getArmorVestLevel(): number {
    return this.getEquipmentLevel('armor_vest');
  }

  public getMaxPlayerHp(): number {
    const lv = Math.max(1, this.state.playerLevel ?? 1);
    return 100 + this.getArmorVestLevel() * 40 + (lv - 1) * 10;
  }

  public getXpForNextLevel(level = this.state.playerLevel ?? 1): number {
    return Math.round(80 + (level - 1) * 55 + Math.pow(level - 1, 1.35) * 18);
  }

  public getLevelDamageMultiplier(): number {
    const lv = Math.max(1, this.state.playerLevel ?? 1);
    return 1 + (lv - 1) * 0.06;
  }

  public getSkillCooldownMultiplier(): number {
    return Math.max(0.5, 1 - this.getEquipmentLevel('skill_mastery') * 0.15);
  }

  public getSkillPowerMultiplier(): number {
    return (1 + this.getEquipmentLevel('skill_mastery') * 0.25) * this.getLevelDamageMultiplier();
  }

  public toggleSyncGunSkin(): boolean {
    this.state.syncGunSkin = !this.state.syncGunSkin;
    this.audio.unlock();
    this.audio.playSparkle();
    this.pushToast(
      '🔫',
      this.state.syncGunSkin ? '已开启枪皮同步涂装！' : '已切换回原版战术枪身',
      this.state.syncGunSkin ? '当前刀皮炫彩材质将同步涂装所有枪械！' : '枪械恢复默认金属涂装',
    );
    this.saveNow();
    this.notify();
    return this.state.syncGunSkin;
  }

  public onPlayerLevelUp?: (newLevel: number) => void;

  public grantXp(amount: number): boolean {
    if (amount <= 0) return false;
    this.state.playerLevel = Math.max(1, this.state.playerLevel ?? 1);
    this.state.playerXp = (this.state.playerXp ?? 0) + Math.round(amount);
    let leveledUp = false;
    while (this.state.playerXp >= this.getXpForNextLevel(this.state.playerLevel)) {
      this.state.playerXp -= this.getXpForNextLevel(this.state.playerLevel);
      this.state.playerLevel += 1;
      leveledUp = true;
      const lv = this.state.playerLevel;
      const bonusCoins = 35 + lv * 15;
      this.addCoins(bonusCoins);
      this.audio.playSkillHeal();
      this.pushToast(
        '🌟',
        `恭喜升级！达到 Lv.${lv}！`,
        `生命上限 +10 · 全伤害 +6% · 升级礼金 +${bonusCoins} 🪙`,
      );
      this.onPlayerLevelUp?.(lv);
    }
    return leveledUp;
  }

  public recordEnemyKill(name: string, coins: number, hearts: number): void {
    this.audio.unlock();
    this.state.totalTargetsHit += 1;
    this.state.totalTargetsDestroyed += 1;
    const lvCoinMult = 1 + ((this.state.playerLevel ?? 1) - 1) * 0.05;
    const finalCoins = Math.round(coins * lvCoinMult);
    this.addCoins(finalCoins);
    if (hearts > 0) this.addHearts(hearts);
    const xpGain = coins >= 180 ? 150 : coins >= 80 ? 65 : 35;
    this.grantXp(xpGain);
    this.audio.playCoin();
    this.audio.playSparkle();
    this.pushToast('⚔️', `击败敌人：${name}！`, `战利品 +${finalCoins} 🪙 +${hearts} 💛 +${xpGain} EXP`);
    this.saveNow();
    this.notify();
  }

  public claimPirateTreasureChest(): void {
    this.audio.unlock();
    this.audio.playCoin();
    this.audio.playSparkle();
    this.addCoins(120);
    this.addHearts(6);
    this.grantXp(80);
    this.pushToast('👑', '开启海盗宝藏岛黄金宝箱！', '获得传奇秘宝 +120 🪙 +6 💛 +80 EXP（90秒后刷新）');
    this.saveNow();
    this.notify();
  }

  public grantSocialReward(coins: number, hearts: number, title: string, detail: string): void {
    this.audio.unlock();
    this.audio.playCoin();
    this.audio.playSparkle();
    if (coins > 0) this.addCoins(coins);
    if (hearts > 0) this.addHearts(hearts);
    this.pushToast('🎁', title, detail);
    this.saveNow();
    this.notify();
  }

  public getEquippedKnife(): KnifeModelId {
    return this.state.equippedKnife ?? 'tactical';
  }

  public getEquippedKnifeSkin(): KnifeSkinId {
    return this.state.equippedKnifeSkin ?? 'steel';
  }

  public hasKnifeModel(id: KnifeModelId): boolean {
    return (this.state.ownedKnives ?? ['tactical']).includes(id);
  }

  public hasKnifeSkin(id: KnifeSkinId): boolean {
    return (this.state.ownedKnifeSkins ?? ['steel']).includes(id);
  }

  public buyOrEquipKnifeModel(id: KnifeModelId): boolean {
    const def = getKnifeModelDef(id);
    if (!this.hasKnifeModel(id)) {
      if (this.state.coins < def.cost) return false;
      this.audio.unlock();
      this.state.coins -= def.cost;
      this.state.ownedKnives.push(id);
      this.state.equippedKnife = id;
      this.audio.playCoin();
      this.audio.playKnifeInspect();
      this.pushToast(def.icon, `已解锁并装备刀模组：${def.name}！`, `按 8 切刀 · 按 F 体验「${def.inspectLabel}」`);
    } else {
      this.audio.unlock();
      this.state.equippedKnife = id;
      this.audio.playKnifeInspect();
      this.pushToast(def.icon, `已切换战刀：${def.name}`, `攻伤 ${def.damage} · 刀距 ${def.reach}m · 按 F 检视转刀`);
    }
    this.saveNow();
    this.notify();
    return true;
  }

  public buyOrEquipKnifeSkin(id: KnifeSkinId): boolean {
    const def = getKnifeSkinDef(id);
    if (!this.hasKnifeSkin(id)) {
      if (this.state.coins < def.cost) return false;
      this.audio.unlock();
      this.state.coins -= def.cost;
      this.state.ownedKnifeSkins.push(id);
      this.state.equippedKnifeSkin = id;
      this.audio.playCoin();
      this.audio.playSparkle();
      this.pushToast('✨', `已购入并装配刀皮：${def.name}！`, `[${def.rarity}] 刀身已实时涂装，按 8 切刀按 F 欣赏！`);
    } else {
      this.audio.unlock();
      this.state.equippedKnifeSkin = id;
      this.audio.playSparkle();
      this.pushToast('🎨', `已切换刀皮：${def.name}`, `[${def.rarity}] 涂装已实时应用至当前战刀`);
    }
    this.saveNow();
    this.notify();
    return true;
  }

  public buyOrUpgradeEquipment(id: EquipmentId): boolean {
    const def = getEquipmentDef(id);
    const curLv = this.getEquipmentLevel(id);
    if (curLv >= def.maxLevel) return false;
    const cost = getEquipmentActionCost(def, curLv);
    if (this.state.coins < cost) return false;

    this.audio.unlock();
    this.state.coins -= cost;
    const nextLv = curLv + 1;
    this.state.equipmentLevels[id] = nextLv;
    if (!this.state.unlockedEquipment.includes(id)) {
      this.state.unlockedEquipment.push(id);
    }
    this.audio.playCoin();
    this.audio.playSparkle();
    this.pushToast(
      def.icon,
      curLv === 0 ? `已购入新装备：${def.name}！` : `装备强化成功：${def.name} Lv.${nextLv}`,
      curLv === 0 && def.slotNumber
        ? `已加入 ${def.slotNumber} 号物品栏，按 ${def.slotNumber} 键立即切换！`
        : `${def.tag} 已生效`,
    );
    this.saveNow();
    this.notify();
    return true;
  }

  public recordTargetHit(
    bullseye: boolean,
    distanceMeters: number,
    targetLabel: string,
    weaponKind: FirearmId,
    destroyed = true,
    bountyMult = 1,
  ): { coins: number } {
    this.audio.unlock();
    this.state.totalTargetsHit += 1;
    if (destroyed) this.state.totalTargetsDestroyed += 1;
    this.grantXp(destroyed ? 14 : 4);

    let base = destroyed ? (bullseye ? 42 : 26) : (bullseye ? 9 : 4);
    base = Math.round(base * bountyMult);
    if (weaponKind === 'sniper' && distanceMeters >= 24) {
      base = Math.round(base * (1 + Math.min(0.85, (distanceMeters - 18) * 0.025)));
    }
    if (this.hasUpgrade('angler_sniper_scope')) base = Math.round(base * 1.45);
    if (this.hasUpgrade('angler_legend_lure')) base = Math.round(base * 1.35);
    if (destroyed && bountyMult >= 2 && this.getEquipmentLevel('hollow_ammo') > 0) {
      base = Math.round(base * (1 + this.getEquipmentLevel('hollow_ammo') * 0.18));
    }

    const coins = Math.max(destroyed ? 12 : 3, base);
    this.addCoins(coins);
    this.addCozyMeter(destroyed ? (bullseye ? 9 : 5) : 2);
    this.audio.playTargetHit(bullseye || destroyed);

    if (destroyed && (bullseye || distanceMeters >= 28 || bountyMult >= 2)) {
      this.pushToast(
        bountyMult >= 2 ? '💥' : '🎯',
        bountyMult >= 2
          ? `击毁强敌！${targetLabel}`
          : bullseye
            ? `正中红心击毁！${targetLabel}`
            : `远距击毁！${targetLabel}`,
        `${distanceMeters.toFixed(0)}米 · 赏金 +${coins} 🪙`,
      );
    }
    this.notify();
    return { coins };
  }

  public canCraftSpecial(id: SpecialBrewId): boolean {
    const def = SPECIAL_BREWS.find((b) => b.id === id);
    if (!def) return false;
    if (this.state.fishStock < def.fishCost) return false;
    for (const [k, need] of Object.entries(def.ingredients) as Array<[ForageKind, number]>) {
      if ((this.state.inventory[k] ?? 0) < need) return false;
    }
    return true;
  }

  public craftSpecialBrew(id: SpecialBrewId): boolean {
    const def = SPECIAL_BREWS.find((b) => b.id === id);
    if (!def || !this.canCraftSpecial(id)) return false;

    this.audio.unlock();
    this.state.fishStock -= def.fishCost;
    for (const [k, need] of Object.entries(def.ingredients) as Array<[ForageKind, number]>) {
      this.state.inventory[k] = Math.max(0, (this.state.inventory[k] ?? 0) - need);
    }

    this.state.totalSpecialsBrewed += 1;
    this.state.specialBuffId = id;
    this.state.specialBuffRemaining = def.durationSec;
    this.counterBounce = 1;
    this.audio.playCozyRush();

    // Instant signature side-effects!
    if (id === 'berry_souffle') {
      for (const p of this.state.plots) {
        if (p.unlocked) {
          p.progress = 1;
          p.waterBoost = 15;
          p.squash = 0.35;
        }
      }
    } else if (id === 'golden_cat_feast') {
      for (const cat of this.cats) {
        this.addCatXp(cat.id, 18);
        cat.state = 'happy';
        cat.stateTimer = 3.6;
        cat.bounceY = 18;
        cat.squash = 0.36;
        cat.speechText = '鲜鱼盛宴太幸福啦喵！！🐟✨';
        cat.speechTimer = 4.0;
      }
    } else if (id === 'honey_coldbrew') {
      this.addCozyMeter(35);
    } else if (id === 'truffle_latte') {
      this.addHearts(4);
    }

    this.pushToast(def.icon, `招牌特调出炉：${def.name}！`, def.buffLabel);
    this.saveNow();
    this.notify();
    return true;
  }

  public handleWorldClick(wx: number, wy: number): void {
    this.audio.unlock();

    // 0. Check VIP Special Guest first!
    if (
      this.specialGuest &&
      this.specialGuest.state === 'waiting' &&
      Math.hypot(wx - this.specialGuest.x, wy - (this.specialGuest.y - 28)) <= 56
    ) {
      this.interactWithSpecialGuest();
      return;
    }

    // 1. Check floating collectibles (fireflies / sakura petals / snowflakes)
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      const dist = Math.hypot(wx - col.x, wy - col.y);
      if (dist <= 38) {
        this.collectibles.splice(i, 1);
        this.rewardCollectible(col);
        return;
      }
    }

    // 2. Check cats (petting!)
    for (const cat of this.cats) {
      if (Math.hypot(wx - cat.x, wy - (cat.y - 14)) <= 44) {
        this.handlePetCat(cat);
        return;
      }
    }

    // 3. Check waiting visitors (instant cozy serve!)
    for (const v of this.visitors) {
      if (v.state === 'waiting' && Math.hypot(wx - v.x, wy - (v.y - 26)) <= 50) {
        this.serveVisitor(v, true);
        return;
      }
    }

    // 4. Check garden plots
    for (let i = 0; i < this.state.plots.length; i++) {
      const plot = this.state.plots[i];
      if (!plot.unlocked) continue;
      const pos = PLOT_POSITIONS[i];
      if (Math.abs(wx - pos.x) <= 62 && Math.abs(wy - pos.y) <= 44) {
        plot.squash = 0.28;
        if (plot.progress >= 1) {
          this.harvestPlot(i, true);
        } else {
          plot.progress = Math.min(
            1,
            plot.progress + (this.hasUpgrade('garden_watering') ? 0.38 : 0.24),
          );
          plot.waterBoost = 6;
          this.audio.playWater();
          this.spawnBurst(pos.x, pos.y - 12, 'water', 8, '#6bb7d6');
          if (plot.progress >= 1) {
            this.spawnFloatingText(pos.x, pos.y - 34, '成熟啦 ✨', '#4e8a5e', 1);
          } else {
            this.spawnFloatingText(pos.x, pos.y - 32, '浇水加速 💧', '#4a98ba', 0.9);
          }
          this.notify();
        }
        return;
      }
    }

    // 5. Check café counter (hand-brew coffee!)
    if (
      wx >= COUNTER_ZONE.x &&
      wx <= COUNTER_ZONE.x + COUNTER_ZONE.w &&
      wy >= COUNTER_ZONE.y &&
      wy <= COUNTER_ZONE.y + COUNTER_ZONE.h
    ) {
      this.handBrewAt(wx, wy);
      return;
    }

    // 6. Gentle fallback sparkle
    this.spawnBurst(wx, wy, 'sparkle', 4, '#f2d388');
  }

  private interactWithSpecialGuest(): void {
    const guest = this.specialGuest;
    if (!guest || guest.state !== 'waiting') return;
    const def = SPECIAL_GUESTS[guest.id];
    guest.state = 'leaving';
    guest.bounceY = 18;
    this.state.stats.totalSpecialGuests += 1;

    const baseReward = Math.max(45, Math.round(this.getEstimatedCoinsPerSecond() * 22));
    this.addCoins(baseReward);
    this.addHearts(6);
    this.addCozyMeter(25);
    this.audio.playSpecialGuest();

    // Unlock a new uncollected postcard if available!
    const missing = POSTCARDS.filter((p) => !this.state.collectedPostcards.includes(p.id));
    let postcardNote = `+${baseReward} 🪙 · +6 💖`;
    if (missing.length > 0 && (guest.id === 'deer_postman' || Math.random() < 0.72)) {
      const card = missing[Math.floor(Math.random() * missing.length)];
      this.state.collectedPostcards.push(card.id);
      postcardNote = `收到明信片「${card.title}」📮 · +${baseReward} 🪙`;
    }

    if (guest.id === 'raccoon_critic') {
      this.state.criticRushRemaining = 18;
      postcardNote = `五星口碑爆棚！18秒双倍收益 · +${baseReward} 🪙`;
    }

    this.spawnBurst(guest.x, guest.y - 36, 'sparkle', 18, '#ffd66b');
    this.spawnBurst(guest.x, guest.y - 40, 'heart', 8, '#f0717a');
    this.spawnFloatingText(guest.x, guest.y - 62, `${def.icon} +${baseReward} 🪙 +6 💖`, '#c46c22', 1.2);
    this.pushToast(def.icon, `${def.name}来访留念`, postcardNote);
    this.saveNow();
    this.notify();
  }

  private handBrewAt(wx: number, wy: number): void {
    const val = this.getBrewClickValue();
    this.addCoins(val);
    this.state.stats.totalBrewClicks += 1;
    this.advanceQuest('brew', 1);
    this.addCozyMeter(3.5);
    this.counterBounce = 1;
    this.audio.playBrew();
    this.spawnFloatingText(wx, wy - 20, `+${val} 🪙`, '#c97b2b', 1.05);
    this.spawnBurst(wx, wy - 10, 'steam', 5, '#fffaf0');

    const waiting = this.visitors.find((v) => v.state === 'waiting');
    if (waiting) {
      waiting.waitProgress += 0.35;
      if (waiting.waitProgress >= 1) {
        this.serveVisitor(waiting, true);
      }
    }
    this.notify();
  }

  private handlePetCat(cat: CatEntity): void {
    const def = getCatById(cat.id);
    const heartGain = this.hasUpgrade('cat_mochi_treat') ? 2 : 1;
    const coinTip = Math.max(2, Math.round(this.getBrewClickValue() * 0.6));

    this.addHearts(heartGain);
    this.addCoins(coinTip);
    this.state.stats.totalPets += 1;
    this.state.catPetCounts[cat.id] = (this.state.catPetCounts[cat.id] ?? 0) + 1;
    this.addCatXp(cat.id, 4);
    this.advanceQuest('pet', 1);
    this.addCozyMeter(this.hasUpgrade('decor_vinyl') ? 16 : 9);

    cat.state = 'happy';
    cat.stateTimer = 2.4;
    cat.bounceY = 15;
    cat.squash = 0.32;
    if (def) {
      cat.speechText = def.quotes[Math.floor(Math.random() * def.quotes.length)];
      cat.speechTimer = 3.2;
    }

    this.audio.playPurr();
    this.spawnBurst(cat.x, cat.y - 26, 'heart', 6, '#e6767a');
    this.spawnFloatingText(cat.x, cat.y - 44, `+${heartGain} 💖`, '#d95b66', 1.05);
    this.notify();
  }

  private harvestPlot(index: number, manual: boolean): void {
    const plot = this.state.plots[index];
    if (!plot || !plot.unlocked || plot.progress < 1) return;

    const pos = PLOT_POSITIONS[index];
    const reward = this.getPlotHarvestReward(plot.crop);
    plot.progress = 0;
    plot.waterBoost = 0;
    plot.squash = 0.32;
    this.addCoins(reward);
    this.state.stats.totalHarvests += 1;
    this.advanceQuest('harvest', 1);
    if (manual) {
      this.addCozyMeter(5);
      this.audio.playHarvest();
    }

    this.spawnBurst(pos.x, pos.y - 12, 'leaf', 9, '#6ca96f');
    this.spawnFloatingText(pos.x, pos.y - 34, `+${reward} 🪙`, '#4a8556', 1);
    this.notify();
  }

  private serveVisitor(visitor: VisitorEntity, manualBonus: boolean): void {
    if (visitor.state !== 'waiting') return;
    visitor.state = 'drinking';
    visitor.drinkProgress = 0;
    visitor.squash = 0.28;

    const recipe = getRecipeById(visitor.orderRecipeId) ?? RECIPES[0];
    let reward = this.getRecipePrice(recipe.id);
    if (manualBonus) {
      reward = Math.round(reward * 1.15);
    }

    this.addCoins(reward);
    this.state.stats.totalServed += 1;
    this.advanceQuest('serve', 1);
    this.addCozyMeter(manualBonus ? 8 : 4);

    let heartGain = 0;
    const chance = recipe.heartChance + (this.hasUpgrade('cat_dango') ? 0.35 : 0);
    if (Math.random() < chance || manualBonus) {
      heartGain = this.hasUpgrade('cat_dango') ? 2 : 1;
      this.addHearts(heartGain);
    }

    if (manualBonus) {
      this.audio.playCoin();
    }

    this.spawnBurst(visitor.x, visitor.y - 36, 'sparkle', 7, '#f5c767');
    this.spawnFloatingText(
      visitor.x,
      visitor.y - 52,
      heartGain > 0 ? `+${reward} 🪙  +${heartGain} 💖` : `+${reward} 🪙`,
      '#c77726',
      1.05,
    );
    this.notify();
  }

  private rewardCollectible(col: AmbientCollectible): void {
    const bonusCoins = Math.max(8, Math.round(this.getBrewClickValue() * 3.2));
    const weatherExtraHeart = this.getWeather() === 'blossom' ? 1 : 0;
    const bonusHearts = (col.kind === 'firefly' ? 3 : 2) + weatherExtraHeart;
    this.addCoins(bonusCoins);
    this.addHearts(bonusHearts);
    this.state.stats.totalFirefliesCaught += 1;
    this.advanceQuest('collect', 1);
    this.addCozyMeter(12);
    this.audio.playSparkle();
    this.spawnBurst(
      col.x,
      col.y,
      col.kind === 'firefly' ? 'sparkle' : col.kind === 'snowflake' ? 'snow' : 'petal',
      10,
      col.kind === 'firefly' ? '#ffe585' : col.kind === 'snowflake' ? '#e8f6ff' : '#f7b2c4',
    );
    this.spawnFloatingText(
      col.x,
      col.y - 16,
      `+${bonusCoins} 🪙 +${bonusHearts} 💖`,
      col.kind === 'firefly' ? '#e5a429' : col.kind === 'snowflake' ? '#5ea0c9' : '#d66f8d',
      1.05,
    );
    this.notify();
  }

  private addCoins(amount: number): void {
    if (amount <= 0) return;
    this.state.coins += amount;
    this.state.stats.totalCoinsEarned += amount;
  }

  private addHearts(amount: number): void {
    if (amount <= 0) return;
    this.state.hearts += amount;
    this.state.stats.totalHeartsEarned += amount;
  }

  private addCozyMeter(delta: number): void {
    if (this.state.cozyRushRemaining > 0) return;
    this.state.cozyMeter += delta;
    if (this.state.cozyMeter >= 100) {
      this.state.cozyMeter = 0;
      this.state.cozyRushRemaining = 22;
      this.audio.playCozyRush();
      this.spawnBurst(680, 360, 'heart', 14, '#f07b82');
      this.pushToast(
        '☀️',
        '暖心时光开启！',
        this.hasUpgrade('decor_vinyl')
          ? '黑胶旋律流淌，22秒内全店收益 +80%！'
          : '猫咪心情绝佳，22秒内全店收益 +50%！',
      );
    }
  }

  private syncPlotsWithUpgrades(): void {
    this.state.plots[0].unlocked = true;
    this.state.plots[1].unlocked = true;
    this.state.plots[2].unlocked = this.hasUpgrade('garden_plot_3');
    this.state.plots[3].unlocked = this.hasUpgrade('garden_greenhouse');
  }

  private syncCatEntities(): void {
    for (const def of CATS) {
      const unlocked = def.unlockUpgradeId === null || this.hasUpgrade(def.unlockUpgradeId);
      const exists = this.cats.some((c) => c.id === def.id);
      if (unlocked && !exists) {
        const homeX = def.homeX * WORLD_WIDTH;
        const homeY = def.homeY * WORLD_HEIGHT;
        this.cats.push({
          id: def.id,
          x: homeX,
          y: homeY,
          targetX: homeX,
          targetY: homeY,
          facing: 1,
          state: 'idle',
          stateTimer: 1.5 + Math.random() * 2,
          walkPhase: Math.random() * Math.PI * 2,
          blinkTimer: 2 + Math.random() * 3,
          bounceY: 0,
          squash: 0,
          speechText: null,
          speechTimer: 0,
        });
      }
    }
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.1);
    this.state.stats.playTimeSeconds += safeDt;

    // 1. Day/night cycle
    if (this.state.settings.lockedPhase === 'auto') {
      this.state.timeOfDay += safeDt / 160;
      if (this.state.timeOfDay >= 1) {
        this.state.timeOfDay -= 1;
        this.state.dayCount += 1;
      }
    }

    // 2. Dynamic weather cycle
    if (this.state.settings.lockedWeather === 'auto') {
      this.state.weatherTimer -= safeDt;
      if (this.state.weatherTimer <= 0) {
        const idx = WEATHER_CYCLE.indexOf(this.state.weather);
        this.state.weather = WEATHER_CYCLE[(idx + 1) % WEATHER_CYCLE.length];
        this.state.weatherTimer = 85 + Math.random() * 45;
        const meta = WEATHER_META[this.state.weather];
        this.audio.setWeatherRaining(this.state.weather === 'rainy');
        this.pushToast(meta.icon, `天气转为：${meta.name}`, meta.bonusText);
      }
    }

    // 3. Rush & flash timers
    if (this.state.cozyRushRemaining > 0) {
      this.state.cozyRushRemaining = Math.max(0, this.state.cozyRushRemaining - safeDt);
    }
    if (this.state.criticRushRemaining > 0) {
      this.state.criticRushRemaining = Math.max(0, this.state.criticRushRemaining - safeDt);
    }
    if (this.fishingFrenzyRemaining > 0) {
      this.fishingFrenzyRemaining = Math.max(0, this.fishingFrenzyRemaining - safeDt);
    }
    if (this.state.specialBuffRemaining > 0) {
      this.state.specialBuffRemaining = Math.max(0, this.state.specialBuffRemaining - safeDt);
      if (this.state.specialBuffRemaining <= 0) {
        this.state.specialBuffId = null;
      }
    }
    if (this.photoFlash > 0) {
      this.photoFlash = Math.max(0, this.photoFlash - safeDt * 2.8);
    }
    for (const key of ['koi', 'campfire', 'well', 'telescope', 'picnic'] as const) {
      if (this.landmarkCooldowns[key] > 0) {
        this.landmarkCooldowns[key] = Math.max(0, this.landmarkCooldowns[key] - safeDt);
      }
    }

    // 4. Visual elastic bounce decays
    if (this.counterBounce > 0) {
      this.counterBounce = Math.max(0, this.counterBounce - safeDt * 5);
    }
    if (this.sprinklerPulse > 0) {
      this.sprinklerPulse = Math.max(0, this.sprinklerPulse - safeDt * 1.4);
    }

    // 5. Crops & auto-sprinkler & rain boost
    const isRainy = this.getWeather() === 'rainy';
    if (this.hasUpgrade('garden_sprinkler')) {
      this.sprinklerTimer += safeDt;
      if (this.sprinklerTimer >= 8) {
        this.sprinklerTimer = 0;
        this.sprinklerPulse = 1;
        for (let i = 0; i < this.state.plots.length; i++) {
          const p = this.state.plots[i];
          if (p.unlocked && p.progress < 1) {
            p.waterBoost = 5;
            const pos = PLOT_POSITIONS[i];
            this.spawnBurst(pos.x, pos.y - 14, 'water', 5, '#6bb7d6');
          }
        }
      }
    }

    const souffleMult =
      this.state.specialBuffRemaining > 0 && this.state.specialBuffId === 'berry_souffle' ? 2.8 : 1;
    const baseGrowth =
      0.068 * (this.hasUpgrade('garden_watering') ? 1.45 : 1) * (isRainy ? 1.6 : 1) * souffleMult;
    for (const plot of this.state.plots) {
      if (plot.squash && plot.squash > 0) {
        plot.squash = Math.max(0, plot.squash - safeDt * 2.2);
      }
      if (!plot.unlocked) continue;
      if (plot.waterBoost > 0) {
        plot.waterBoost = Math.max(0, plot.waterBoost - safeDt);
      }
      if (plot.progress < 1) {
        const boost = plot.waterBoost > 0 ? 1.9 : 1;
        plot.progress = Math.min(1, plot.progress + baseGrowth * boost * safeDt);
      }
    }

    // 6. Weather ambient particles (raindrops + ripples, blossom drift, snow)
    this.updateWeatherAmbience(safeDt);

    // 7. Passive baking from Cloud cat
    if (this.hasUpgrade('cat_cloud')) {
      this.autoBakeTimer += safeDt;
      if (this.autoBakeTimer >= 3.2) {
        this.autoBakeTimer = 0;
        const bakeCoins = Math.max(4, Math.round(28 * this.getGlobalMultiplier()));
        this.addCoins(bakeCoins);
        const cloudCat = this.cats.find((c) => c.id === 'cloud');
        if (cloudCat) {
          cloudCat.squash = 0.2;
          this.spawnFloatingText(cloudCat.x, cloudCat.y - 36, `🥐 +${bakeCoins}`, '#c77c43', 0.92);
          this.spawnBurst(cloudCat.x, cloudCat.y - 18, 'steam', 3, '#fff5e4');
        }
      }
    }

    // 8. Café steam ambiance
    this.steamTimer += safeDt;
    if (this.steamTimer >= 0.65) {
      this.steamTimer = 0;
      this.particles.push({
        x: 615 + (Math.random() - 0.5) * 18,
        y: 356,
        vx: (Math.random() - 0.5) * 10,
        vy: -22 - Math.random() * 14,
        size: 5 + Math.random() * 5,
        color: '#fffaf0',
        alpha: 0.55,
        life: 0,
        maxLife: 1.5,
        kind: 'steam',
        rotation: 0,
        vRot: 0,
      });
    }

    // 9. Visitors & VIP special guests
    this.updateVisitors(safeDt);
    this.updateSpecialGuest(safeDt);

    // 10. Cats AI
    this.updateCats(safeDt);

    // 11. Ambient collectibles
    this.updateCollectibles(safeDt);

    // 12. Particles & floating texts
    this.updateEffects(safeDt);

    // 13. Periodic autosave every 10s
    this.saveTimer += safeDt;
    if (this.saveTimer >= 10) {
      this.saveTimer = 0;
      this.saveNow();
      this.notify();
    }
  }

  private updateWeatherAmbience(dt: number): void {
    const weather = this.getWeather();
    if (weather === 'sunny') return;

    this.weatherParticleTimer += dt;
    if (weather === 'rainy' && this.weatherParticleTimer >= 0.11) {
      this.weatherParticleTimer = 0;
      // Subtle patio raindrop ripples
      this.particles.push({
        x: 120 + Math.random() * (WORLD_WIDTH - 240),
        y: 430 + Math.random() * 310,
        vx: 0,
        vy: 0,
        size: 3,
        color: 'rgba(210, 236, 252, 0.65)',
        alpha: 0.7,
        life: 0,
        maxLife: 0.65,
        kind: 'ripple',
        rotation: 0,
        vRot: 0,
      });
    } else if (weather === 'blossom' && this.weatherParticleTimer >= 0.16) {
      this.weatherParticleTimer = 0;
      this.particles.push({
        x: 200 + Math.random() * (WORLD_WIDTH - 100),
        y: -15,
        vx: -28 - Math.random() * 25,
        vy: 35 + Math.random() * 24,
        size: 5 + Math.random() * 3,
        color: Math.random() < 0.5 ? '#fbc8d8' : '#fde0e9',
        alpha: 0.85,
        life: 0,
        maxLife: 6.5,
        kind: 'petal',
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 3,
      });
    } else if (weather === 'snowy' && this.weatherParticleTimer >= 0.1) {
      this.weatherParticleTimer = 0;
      this.particles.push({
        x: Math.random() * WORLD_WIDTH,
        y: -12,
        vx: (Math.random() - 0.5) * 18,
        vy: 30 + Math.random() * 22,
        size: 3 + Math.random() * 3.5,
        color: '#ffffff',
        alpha: 0.82,
        life: 0,
        maxLife: 7.5,
        kind: 'snow',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  private updateSpecialGuest(dt: number): void {
    if (!this.specialGuest) {
      this.specialGuestTimer -= dt;
      if (this.specialGuestTimer <= 0) {
        const guestId =
          SPECIAL_GUEST_IDS[Math.floor(Math.random() * SPECIAL_GUEST_IDS.length)];
        this.specialGuest = {
          uid: this.nextUid++,
          id: guestId,
          x: WORLD_WIDTH + 40,
          y: 660,
          targetX: 930,
          targetY: 645,
          state: 'arriving',
          lifeTimer: 26,
          walkPhase: 0,
          bounceY: 0,
        };
        const def = SPECIAL_GUESTS[guestId];
        this.audio.playSpecialGuest();
        this.pushToast(def.icon, `林间奇遇：${def.name}到访！`, '快在庭院右下方点击他打招呼吧');
        this.specialGuestTimer = 46 + Math.random() * 24;
      }
      return;
    }

    const g = this.specialGuest;
    if (g.bounceY > 0) g.bounceY = Math.max(0, g.bounceY - dt * 40);

    if (g.state === 'arriving') {
      const dx = g.targetX - g.x;
      const dy = g.targetY - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 6) {
        g.x = g.targetX;
        g.y = g.targetY;
        g.state = 'waiting';
      } else {
        g.x += (dx / dist) * 105 * dt;
        g.y += (dy / dist) * 105 * dt;
        g.walkPhase += dt * 9;
      }
    } else if (g.state === 'waiting') {
      g.lifeTimer -= dt;
      if (g.lifeTimer <= 0) {
        g.state = 'leaving';
      }
    } else {
      const exitX = WORLD_WIDTH + 70;
      const dx = exitX - g.x;
      if (Math.abs(dx) < 10) {
        this.specialGuest = null;
      } else {
        g.x += Math.sign(dx) * 115 * dt;
        g.walkPhase += dt * 9;
      }
    }
  }

  private updateVisitors(dt: number): void {
    this.visitorSpawnTimer -= dt;
    if (this.visitorSpawnTimer <= 0 && this.visitors.length < SEAT_POSITIONS.length) {
      const occupied = new Set(this.visitors.map((v) => v.seatIndex));
      const freeSeat = SEAT_POSITIONS.findIndex((_, idx) => !occupied.has(idx));
      if (freeSeat !== -1) {
        this.spawnVisitor(freeSeat);
      }
      const criticFactor = this.state.criticRushRemaining > 0 ? 0.6 : 1;
      this.visitorSpawnTimer =
        (this.hasUpgrade('cat_dango')
          ? 3.2 + Math.random() * 2.2
          : 5.0 + Math.random() * 3.0) * criticFactor;
    }

    const serveSpeed =
      (this.hasUpgrade('craft_espresso') ? 0.25 : 0.18) *
      (this.hasUpgrade('cat_mochi_treat') ? 1.45 : 1);

    for (let i = this.visitors.length - 1; i >= 0; i--) {
      const v = this.visitors[i];
      if (v.squash > 0) v.squash = Math.max(0, v.squash - dt * 2.4);
      const seat = SEAT_POSITIONS[v.seatIndex];

      if (v.state === 'entering') {
        const dx = seat.x - v.x;
        const dy = seat.y - v.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 6) {
          v.x = seat.x;
          v.y = seat.y;
          v.state = 'waiting';
          v.waitProgress = 0;
        } else {
          const speed = 115;
          v.x += (dx / dist) * speed * dt;
          v.y += (dy / dist) * speed * dt;
          v.facing = dx >= 0 ? 1 : -1;
          v.walkPhase += dt * 9;
        }
      } else if (v.state === 'waiting') {
        v.waitProgress += serveSpeed * dt;
        if (v.waitProgress >= 1) {
          this.serveVisitor(v, false);
        }
      } else if (v.state === 'drinking') {
        v.drinkProgress += 0.22 * dt;
        if (v.drinkProgress >= 1) {
          v.state = 'leaving';
        }
      } else if (v.state === 'leaving') {
        const exitX = 595;
        const exitY = WORLD_HEIGHT + 45;
        const dx = exitX - v.x;
        const dy = exitY - v.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          this.visitors.splice(i, 1);
        } else {
          const speed = 105;
          v.x += (dx / dist) * speed * dt;
          v.y += (dy / dist) * speed * dt;
          v.facing = dx >= 0 ? 1 : -1;
          v.walkPhase += dt * 8.5;
        }
      }
    }
  }

  private spawnVisitor(seatIndex: number): void {
    const species = VISITOR_SPECIES[Math.floor(Math.random() * VISITOR_SPECIES.length)];
    const names = VISITOR_NAMES[species];
    const name = names[Math.floor(Math.random() * names.length)];
    const unlocked = this.getUnlockedRecipes();
    const recipe = unlocked[Math.floor(Math.random() * unlocked.length)];

    this.visitors.push({
      uid: this.nextUid++,
      species,
      name,
      x: 590 + (Math.random() - 0.5) * 30,
      y: WORLD_HEIGHT + 30,
      seatIndex,
      state: 'entering',
      orderRecipeId: recipe.id,
      waitProgress: 0,
      drinkProgress: 0,
      walkPhase: 0,
      facing: 1,
      moodColor: '#f7d694',
      squash: 0,
    });
  }

  private updateCats(dt: number): void {
    for (const cat of this.cats) {
      const def = getCatById(cat.id);
      if (!def) continue;

      if (cat.bounceY > 0) {
        cat.bounceY = Math.max(0, cat.bounceY - dt * 36);
      }
      if (cat.squash > 0) {
        cat.squash = Math.max(0, cat.squash - dt * 2.5);
      }
      if (cat.speechTimer > 0) {
        cat.speechTimer = Math.max(0, cat.speechTimer - dt);
        if (cat.speechTimer === 0) cat.speechText = null;
      }

      cat.blinkTimer -= dt;
      if (cat.blinkTimer <= -0.15) {
        cat.blinkTimer = 2.6 + Math.random() * 3.5;
      }

      cat.stateTimer -= dt;

      if (cat.id === 'oreo' && cat.state !== 'happy') {
        const ripeIdx = this.state.plots.findIndex((p) => p.unlocked && p.progress >= 1);
        if (ripeIdx !== -1) {
          const pos = PLOT_POSITIONS[ripeIdx];
          cat.targetX = pos.x + 26;
          cat.targetY = pos.y + 12;
          const dist = Math.hypot(cat.targetX - cat.x, cat.targetY - cat.y);
          if (dist < 14) {
            this.harvestPlot(ripeIdx, false);
            cat.bounceY = 10;
            cat.squash = 0.22;
            cat.speechText = '采摘完成~';
            cat.speechTimer = 2;
          } else {
            cat.state = 'walk';
            cat.x += ((cat.targetX - cat.x) / dist) * 86 * dt;
            cat.y += ((cat.targetY - cat.y) / dist) * 86 * dt;
            cat.facing = cat.targetX >= cat.x ? 1 : -1;
            cat.walkPhase += dt * 9;
          }
          continue;
        }
      }

      if (cat.id === 'soot' && this.collectibles.length > 0 && cat.state !== 'happy') {
        const col = this.collectibles[0];
        const dist = Math.hypot(col.x - cat.x, col.y - cat.y);
        if (dist < 32) {
          this.collectibles.shift();
          this.rewardCollectible(col);
          cat.bounceY = 12;
          cat.squash = 0.26;
          continue;
        } else if (col.y > 260) {
          cat.state = 'walk';
          cat.x += ((col.x - cat.x) / dist) * 95 * dt;
          cat.y += ((col.y - cat.y) / dist) * 95 * dt;
          cat.facing = col.x >= cat.x ? 1 : -1;
          cat.walkPhase += dt * 10;
          continue;
        }
      }

      if (cat.state === 'walk') {
        const dx = cat.targetX - cat.x;
        const dy = cat.targetY - cat.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 6) {
          cat.state = Math.random() < 0.35 ? 'sleep' : 'idle';
          cat.stateTimer = 2.5 + Math.random() * 3.5;
        } else {
          const spd = 62;
          cat.x += (dx / dist) * spd * dt;
          cat.y += (dy / dist) * spd * dt;
          cat.facing = dx >= 0 ? 1 : -1;
          cat.walkPhase += dt * 8;
        }
      } else if (cat.stateTimer <= 0) {
        if (Math.random() < 0.65) {
          const homeX = def.homeX * WORLD_WIDTH;
          const homeY = def.homeY * WORLD_HEIGHT;
          cat.targetX = Math.max(
            95,
            Math.min(WORLD_WIDTH - 95, homeX + (Math.random() - 0.5) * 180),
          );
          cat.targetY = Math.max(
            390,
            Math.min(WORLD_HEIGHT - 80, homeY + (Math.random() - 0.5) * 110),
          );
          cat.state = 'walk';
          cat.stateTimer = 5;
        } else {
          cat.state = Math.random() < 0.4 ? 'sleep' : 'idle';
          cat.stateTimer = 2.4 + Math.random() * 3;
        }
      }
    }
  }

  private updateCollectibles(dt: number): void {
    this.collectibleTimer -= dt;
    const phase = this.getTimePhase();
    const weather = this.getWeather();
    const hasSakura = this.hasUpgrade('decor_sakura') || weather === 'blossom';

    if (this.collectibleTimer <= 0 && this.collectibles.length < 5) {
      if (weather === 'snowy') {
        this.collectibles.push({
          id: this.nextUid++,
          kind: 'snowflake',
          x: 160 + Math.random() * (WORLD_WIDTH - 320),
          y: 160 + Math.random() * 80,
          vx: (Math.random() - 0.5) * 24,
          vy: 20 + Math.random() * 14,
          phase: Math.random() * Math.PI * 2,
          life: 14,
        });
      } else if (phase === 'sunset' || phase === 'night' || !hasSakura) {
        this.collectibles.push({
          id: this.nextUid++,
          kind: 'firefly',
          x: 140 + Math.random() * (WORLD_WIDTH - 280),
          y: 240 + Math.random() * 360,
          vx: (Math.random() - 0.5) * 28,
          vy: (Math.random() - 0.5) * 18,
          phase: Math.random() * Math.PI * 2,
          life: 14,
        });
      } else {
        this.collectibles.push({
          id: this.nextUid++,
          kind: 'petal',
          x: 780 + Math.random() * 340,
          y: 170 + Math.random() * 90,
          vx: -28 - Math.random() * 22,
          vy: 18 + Math.random() * 14,
          phase: Math.random() * Math.PI * 2,
          life: 13,
        });
      }
      this.collectibleTimer =
        weather === 'blossom'
          ? 2.8 + Math.random() * 1.8
          : hasSakura
            ? 4.0 + Math.random() * 2.5
            : 5.8 + Math.random() * 3.0;
    }

    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const c = this.collectibles[i];
      c.phase += dt * 3;
      c.life -= dt;
      c.x += (c.vx + Math.sin(c.phase) * 14) * dt;
      c.y += (c.vy + Math.cos(c.phase * 0.8) * 10) * dt;
      if (c.life <= 0 || c.x < 40 || c.x > WORLD_WIDTH - 40 || c.y > WORLD_HEIGHT - 30) {
        this.collectibles.splice(i, 1);
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.y += f.vy * dt;
      f.alpha -= dt * 0.85;
      if (f.alpha <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'water' || p.kind === 'leaf') {
        p.vy += 180 * dt;
      } else if (p.kind === 'ripple') {
        p.size += 32 * dt;
      } else if (p.kind === 'snow') {
        p.x += Math.sin(p.life * 2.5 + p.size) * 12 * dt;
      }
      p.rotation += p.vRot * dt;
      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
      }
    }
  }

  public spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1,
  ): void {
    this.floatingTexts.push({
      id: this.nextUid++,
      x,
      y,
      vy: -42,
      text,
      color,
      alpha: 1,
      scale,
    });
  }

  public spawnBurst(
    x: number,
    y: number,
    kind: Particle['kind'],
    count: number,
    color: string,
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = kind === 'steam' ? 16 + Math.random() * 18 : 40 + Math.random() * 75;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy:
          kind === 'steam'
            ? -25 - Math.random() * 20
            : Math.sin(angle) * speed - (kind === 'water' || kind === 'leaf' ? 55 : 18),
        size: kind === 'heart' ? 7 + Math.random() * 4 : 4 + Math.random() * 4,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.5,
        kind,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 6,
      });
    }
  }
}
