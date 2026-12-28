import { ACHIEVEMENTS } from '../data/achievements.ts';
import { CATS, getCatById } from '../data/cats.ts';
import { RECIPES, getRecipeById } from '../data/recipes.ts';
import { UPGRADES, getUpgradeById } from '../data/upgrades.ts';
import type {
  AmbientCollectible,
  CatEntity,
  CropType,
  FloatingText,
  GameSaveState,
  OfflineRewardReport,
  Particle,
  TimePhase,
  VisitorEntity,
  VisitorSpecies,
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

export interface ToastMessage {
  id: number;
  icon: string;
  title: string;
  detail: string;
}

export class GameEngine {
  public state: GameSaveState;
  public audio: AudioEngine;

  public cats: CatEntity[] = [];
  public visitors: VisitorEntity[] = [];
  public floatingTexts: FloatingText[] = [];
  public particles: Particle[] = [];
  public collectibles: AmbientCollectible[] = [];

  public counterBounce = 0;
  public sprinklerPulse = 0;
  public offlineReport: OfflineRewardReport | null = null;
  public pendingToasts: ToastMessage[] = [];

  private nextUid = 1;
  private visitorSpawnTimer = 1.6;
  private autoBakeTimer = 0;
  private sprinklerTimer = 0;
  private collectibleTimer = 3.2;
  private steamTimer = 0;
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

  public getGlobalMultiplier(): number {
    let mult = 1;
    if (this.hasUpgrade('decor_lanterns')) mult *= 1.3;
    if (this.hasUpgrade('decor_fountain')) mult *= 1.5;
    if (this.hasUpgrade('cat_soot')) mult *= 1.6;

    const phase = this.getTimePhase();
    if ((phase === 'sunset' || phase === 'night') && this.hasUpgrade('craft_starlight')) {
      mult *= 1.8;
    }

    if (this.state.cozyRushRemaining > 0) {
      mult *= this.hasUpgrade('decor_vinyl') ? 1.8 : 1.5;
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

    // Mochi auto-brew passive contribution
    const mochiRate = this.hasUpgrade('cat_mochi_treat') ? 2.8 : 1.4;
    const mochiCps = (this.getBrewClickValue() * 0.45 * mochiRate) / 3.2;

    // Cloud passive baker contribution
    const cloudCps = this.hasUpgrade('cat_cloud')
      ? 9 * this.getGlobalMultiplier()
      : 0;

    // Oreo auto-garden contribution
    let gardenCps = 0;
    if (this.hasUpgrade('cat_oreo')) {
      const growthSpeed =
        0.075 *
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
    this.checkAchievements();
    this.saveNow();
    this.notify();
    return true;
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

  public getClaimableAchievementCount(): number {
    return ACHIEVEMENTS.filter(
      (a) => !this.state.claimedAchievements.includes(a.id) && a.check(this.state),
    ).length;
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
    this.audio.setSfxEnabled(this.state.settings.sfxEnabled);
    this.audio.setBgmEnabled(this.state.settings.bgmEnabled);
    this.saveNow();
    this.pushToast('📦', '存档导入成功', '欢迎回到你的森间猫咖！');
    this.notify();
    return true;
  }

  public resetGame(): void {
    clearSaveStorage();
    this.state = createInitialSaveState();
    this.visitors = [];
    this.collectibles = [];
    this.floatingTexts = [];
    this.particles = [];
    this.syncCatEntities();
    this.audio.setSfxEnabled(this.state.settings.sfxEnabled);
    this.audio.setBgmEnabled(this.state.settings.bgmEnabled);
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

  public handleWorldClick(wx: number, wy: number): void {
    this.audio.unlock();

    // 1. Check floating collectibles (fireflies / sakura petals)
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      const dist = Math.hypot(wx - col.x, wy - col.y);
      if (dist <= 36) {
        this.collectibles.splice(i, 1);
        this.rewardCollectible(col);
        return;
      }
    }

    // 2. Check cats (petting!)
    for (const cat of this.cats) {
      if (Math.hypot(wx - cat.x, wy - (cat.y - 14)) <= 42) {
        this.handlePetCat(cat);
        return;
      }
    }

    // 3. Check waiting visitors (instant cozy serve!)
    for (const v of this.visitors) {
      if (v.state === 'waiting' && Math.hypot(wx - v.x, wy - (v.y - 26)) <= 48) {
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
        if (plot.progress >= 1) {
          this.harvestPlot(i, true);
        } else {
          plot.progress = Math.min(1, plot.progress + (this.hasUpgrade('garden_watering') ? 0.38 : 0.24));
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

    // 6. Gentle fallback sparkle on tap anywhere so the world always feels responsive
    this.spawnBurst(wx, wy, 'sparkle', 4, '#f2d388');
  }

  private handBrewAt(wx: number, wy: number): void {
    const val = this.getBrewClickValue();
    this.addCoins(val);
    this.state.stats.totalBrewClicks += 1;
    this.addCozyMeter(3.5);
    this.counterBounce = 1;
    this.audio.playBrew();
    this.spawnFloatingText(wx, wy - 20, `+${val} 🪙`, '#c97b2b', 1.05);
    this.spawnBurst(wx, wy - 10, 'steam', 5, '#fffaf0');

    // If a visitor is waiting, clicking the counter speeds up their order noticeably!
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
    this.addCozyMeter(this.hasUpgrade('decor_vinyl') ? 16 : 9);

    cat.state = 'happy';
    cat.stateTimer = 2.4;
    cat.bounceY = 14;
    if (def) {
      cat.speechText = def.quotes[Math.floor(Math.random() * def.quotes.length)];
      cat.speechTimer = 3.2;
    }

    this.audio.playPurr();
    this.spawnBurst(cat.x, cat.y - 26, 'heart', 6, '#e6767a');
    this.spawnFloatingText(cat.x, cat.y - 44, `+${heartGain} 💖`, '#d95b66', 1.05);
    this.checkAchievements();
    this.notify();
  }

  private harvestPlot(index: number, manual: boolean): void {
    const plot = this.state.plots[index];
    if (!plot || !plot.unlocked || plot.progress < 1) return;

    const pos = PLOT_POSITIONS[index];
    const reward = this.getPlotHarvestReward(plot.crop);
    plot.progress = 0;
    plot.waterBoost = 0;
    this.addCoins(reward);
    this.state.stats.totalHarvests += 1;
    if (manual) {
      this.addCozyMeter(5);
      this.audio.playHarvest();
    }

    this.spawnBurst(pos.x, pos.y - 12, 'leaf', 9, '#6ca96f');
    this.spawnFloatingText(pos.x, pos.y - 34, `+${reward} 🪙`, '#4a8556', 1);
    this.checkAchievements();
    this.notify();
  }

  private serveVisitor(visitor: VisitorEntity, manualBonus: boolean): void {
    if (visitor.state !== 'waiting') return;
    visitor.state = 'drinking';
    visitor.drinkProgress = 0;

    const recipe = getRecipeById(visitor.orderRecipeId) ?? RECIPES[0];
    let reward = this.getRecipePrice(recipe.id);
    if (manualBonus) {
      reward = Math.round(reward * 1.15);
    }

    this.addCoins(reward);
    this.state.stats.totalServed += 1;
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
    this.checkAchievements();
    this.notify();
  }

  private rewardCollectible(col: AmbientCollectible): void {
    const bonusCoins = Math.max(8, Math.round(this.getBrewClickValue() * 3.2));
    const bonusHearts = col.kind === 'firefly' ? 3 : 2;
    this.addCoins(bonusCoins);
    this.addHearts(bonusHearts);
    this.state.stats.totalFirefliesCaught += 1;
    this.addCozyMeter(12);
    this.audio.playSparkle();
    this.spawnBurst(
      col.x,
      col.y,
      col.kind === 'firefly' ? 'sparkle' : 'petal',
      10,
      col.kind === 'firefly' ? '#ffe585' : '#f7b2c4',
    );
    this.spawnFloatingText(
      col.x,
      col.y - 16,
      `+${bonusCoins} 🪙 +${bonusHearts} 💖`,
      col.kind === 'firefly' ? '#e5a429' : '#d66f8d',
      1.05,
    );
    this.checkAchievements();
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
          speechText: null,
          speechTimer: 0,
        });
      }
    }
  }

  private checkAchievements(): void {
    // Achievements can be claimed manually in UI, but notify when new ones become ready
    this.notify();
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.1);
    this.state.stats.playTimeSeconds += safeDt;

    // 1. Day/night cycle (1 full cozy day = 160 seconds)
    if (this.state.settings.lockedPhase === 'auto') {
      this.state.timeOfDay += safeDt / 160;
      if (this.state.timeOfDay >= 1) {
        this.state.timeOfDay -= 1;
        this.state.dayCount += 1;
      }
    }

    // 2. Cozy Rush timer
    if (this.state.cozyRushRemaining > 0) {
      this.state.cozyRushRemaining = Math.max(0, this.state.cozyRushRemaining - safeDt);
    }

    // 3. Visual bounce decays
    if (this.counterBounce > 0) {
      this.counterBounce = Math.max(0, this.counterBounce - safeDt * 5);
    }
    if (this.sprinklerPulse > 0) {
      this.sprinklerPulse = Math.max(0, this.sprinklerPulse - safeDt * 1.4);
    }

    // 4. Crops & auto-sprinkler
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

    const baseGrowth = 0.068 * (this.hasUpgrade('garden_watering') ? 1.45 : 1);
    for (const plot of this.state.plots) {
      if (!plot.unlocked) continue;
      if (plot.waterBoost > 0) {
        plot.waterBoost = Math.max(0, plot.waterBoost - safeDt);
      }
      if (plot.progress < 1) {
        const boost = plot.waterBoost > 0 ? 1.9 : 1;
        plot.progress = Math.min(1, plot.progress + baseGrowth * boost * safeDt);
      }
    }

    // 5. Passive baking from Cloud cat
    if (this.hasUpgrade('cat_cloud')) {
      this.autoBakeTimer += safeDt;
      if (this.autoBakeTimer >= 3.2) {
        this.autoBakeTimer = 0;
        const bakeCoins = Math.max(4, Math.round(28 * this.getGlobalMultiplier()));
        this.addCoins(bakeCoins);
        const cloudCat = this.cats.find((c) => c.id === 'cloud');
        if (cloudCat) {
          this.spawnFloatingText(cloudCat.x, cloudCat.y - 36, `🥐 +${bakeCoins}`, '#c77c43', 0.92);
          this.spawnBurst(cloudCat.x, cloudCat.y - 18, 'steam', 3, '#fff5e4');
        }
      }
    }

    // 6. Café steam ambiance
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

    // 7. Visitors lifecycle
    this.updateVisitors(safeDt);

    // 8. Cats AI
    this.updateCats(safeDt);

    // 9. Ambient collectibles (fireflies & sakura petals)
    this.updateCollectibles(safeDt);

    // 10. Particles & floating texts
    this.updateEffects(safeDt);

    // 11. Periodic autosave every 10s
    this.saveTimer += safeDt;
    if (this.saveTimer >= 10) {
      this.saveTimer = 0;
      this.saveNow();
      this.notify();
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
      this.visitorSpawnTimer = this.hasUpgrade('cat_dango')
        ? 3.2 + Math.random() * 2.2
        : 5.0 + Math.random() * 3.0;
    }

    const serveSpeed =
      (this.hasUpgrade('craft_espresso') ? 0.25 : 0.18) *
      (this.hasUpgrade('cat_mochi_treat') ? 1.45 : 1);

    for (let i = this.visitors.length - 1; i >= 0; i--) {
      const v = this.visitors[i];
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
    });
  }

  private updateCats(dt: number): void {
    for (const cat of this.cats) {
      const def = getCatById(cat.id);
      if (!def) continue;

      if (cat.bounceY > 0) {
        cat.bounceY = Math.max(0, cat.bounceY - dt * 36);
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

      // Role-specific helpful AI behaviors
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
          cat.targetX = Math.max(95, Math.min(WORLD_WIDTH - 95, homeX + (Math.random() - 0.5) * 180));
          cat.targetY = Math.max(390, Math.min(WORLD_HEIGHT - 80, homeY + (Math.random() - 0.5) * 110));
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
    const hasSakura = this.hasUpgrade('decor_sakura');

    if (this.collectibleTimer <= 0 && this.collectibles.length < 4) {
      const spawnFirefly = phase === 'sunset' || phase === 'night' || !hasSakura;
      if (spawnFirefly) {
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
          x: 920 + Math.random() * 200,
          y: 180 + Math.random() * 80,
          vx: -26 - Math.random() * 22,
          vy: 18 + Math.random() * 14,
          phase: Math.random() * Math.PI * 2,
          life: 13,
        });
      }
      this.collectibleTimer = hasSakura ? 4.2 + Math.random() * 2.8 : 6.2 + Math.random() * 3.5;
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
