import { rollFishCatchWeight, rollRandomFish } from '../data/valleyGameplay.ts';
import type { GameEngine } from '../engine/game.ts';
import type { FishDef, WaterZone } from '../types.ts';

type FishingPhase = 'idle' | 'waiting' | 'reeling' | 'result';

export interface FishingVisualState {
  active: boolean;
  biting: boolean;
  zone: WaterZone;
}

/**
 * Dual-Water 《渔力全开》 Fishing Mini-Game Controller:
 * - Power rating, Fishing Frenzy 3-streak burst mode, real fish kg weights & Trophy King records
 * - Shop tackle synergy (pro_rod, golden_bait, sonar_radar) + instant Quick-Sell button
 */
export class FishingController {
  private engine: GameEngine;
  private onSplash?: (zone: WaterZone) => void;
  private modalEl: HTMLElement;
  private titleEl: HTMLElement | null;
  private frenzyBarEl: HTMLElement | null;
  private powerValEl: HTMLElement | null;
  private streakValEl: HTMLElement | null;
  private statusEl: HTMLElement;
  private trackWrapEl: HTMLElement;
  private sweetZoneEl: HTMLElement;
  private perfectZoneEl: HTMLElement;
  private cursorEl: HTMLElement;
  private actionBtn: HTMLButtonElement;
  private sellBtn: HTMLButtonElement | null;
  private closeBtn: HTMLButtonElement;

  private phase: FishingPhase = 'idle';
  private zone: WaterZone = 'freshwater';
  private currentFish: FishDef | null = null;
  private waitTimer = 0;
  private cursorPos = 0.5;
  private cursorDir = 1;
  private cursorSpeed = 1.15;
  private sweetStart = 0.35;
  private sweetWidth = 0.25;

  constructor(engine: GameEngine, onSplash?: (zone: WaterZone) => void) {
    this.engine = engine;
    this.onSplash = onSplash;

    this.modalEl = this.mustGet('fishing-modal');
    this.titleEl = this.modalEl.querySelector('.fishing-head strong');
    this.frenzyBarEl = document.getElementById('fishing-frenzy-bar');
    this.powerValEl = document.getElementById('fishing-power-val');
    this.streakValEl = document.getElementById('fishing-streak-val');
    this.statusEl = this.mustGet('fishing-status');
    this.trackWrapEl = this.mustGet('fishing-track-wrap');
    this.sweetZoneEl = this.mustGet('fishing-sweet-zone');
    this.perfectZoneEl = this.mustGet('fishing-perfect-zone');
    this.cursorEl = this.mustGet('fishing-cursor');
    this.actionBtn = this.mustGet('btn-fishing-action') as HTMLButtonElement;
    this.sellBtn = document.getElementById('btn-fishing-sell') as HTMLButtonElement | null;
    this.closeBtn = this.mustGet('btn-fishing-close') as HTMLButtonElement;

    this.actionBtn.addEventListener('click', () => {
      this.actionBtn.blur();
      this.handleActionPress();
    });
    if (this.sellBtn) {
      this.sellBtn.addEventListener('click', () => {
        this.sellBtn?.blur();
        this.engine.sellAllFishStock();
        this.syncFrenzyHud();
      });
    }
    this.closeBtn.addEventListener('click', () => {
      this.close();
    });

    window.addEventListener('keydown', (e) => {
      if (this.phase === 'idle') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' || e.key === ' ' || e.code === 'KeyE' || (e.key || '').toLowerCase() === 'e') {
        e.preventDefault();
        e.stopPropagation();
        this.handleActionPress();
      } else if (e.code === 'Escape' || e.key === 'Escape') {
        this.close();
      }
    });
  }

  private mustGet(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing fishing DOM element #${id}`);
    return el;
  }

  public isOpen(): boolean {
    return this.phase !== 'idle';
  }

  public getVisualState(): FishingVisualState {
    return {
      active: this.phase !== 'idle',
      biting: this.phase === 'reeling',
      zone: this.zone,
    };
  }

  private syncFrenzyHud(): void {
    const power = this.engine.getFishingPower();
    const streak = this.engine.state.fishingStreak ?? 0;
    const frenzySec = Math.ceil(this.engine.fishingFrenzyRemaining);
    if (this.powerValEl) {
      this.powerValEl.textContent = `⚡ 渔力 ${power}`;
    }
    if (this.streakValEl) {
      this.streakValEl.textContent =
        frenzySec > 0 ? `🔥 渔力全开 ${frenzySec}s (连竿${streak})` : `🔥 连竿 ${streak}/3`;
    }
    if (this.frenzyBarEl) {
      this.frenzyBarEl.classList.toggle('is-frenzy', frenzySec > 0);
    }
    if (this.sellBtn) {
      const stock = this.engine.state.fishStock;
      this.sellBtn.textContent = stock > 0 ? `🪙 卖鱼(${stock})` : '🪙 卖鱼';
      this.sellBtn.disabled = stock <= 0;
    }
  }

  public open(zone: WaterZone = 'freshwater'): void {
    this.engine.audio.unlock();
    this.zone = zone;
    if (this.titleEl) {
      this.titleEl.textContent =
        zone === 'saltwater' ? '🌊 渔力全开 · 咸水深海栈桥' : '🏞️ 渔力全开 · 荷塘淡水小栈';
    }
    this.modalEl.hidden = false;
    this.syncFrenzyHud();
    this.castLine();
  }

  public close(): void {
    this.phase = 'idle';
    this.modalEl.hidden = true;
  }

  private castLine(): void {
    this.phase = 'waiting';
    const isNight = this.engine.getTimePhase() === 'night' || this.engine.getTimePhase() === 'sunset';
    const hasOceanRod = this.engine.hasUpgrade('angler_ocean_rod');
    const hasLegendLure = this.engine.hasUpgrade('angler_legend_lure');
    const hasBambooRod = this.engine.hasUpgrade('angler_bamboo_rod');
    const proRodLv = this.engine.getEquipmentLevel('pro_rod');
    const goldenBaitLv = this.engine.getEquipmentLevel('golden_bait');
    const frenzyActive = this.engine.fishingFrenzyRemaining > 0;

    this.currentFish = rollRandomFish(
      this.zone,
      isNight,
      hasOceanRod,
      hasLegendLure,
      frenzyActive,
      goldenBaitLv,
    );
    const speedFactor = Math.max(0.45, (frenzyActive ? 0.6 : 1) * (1 - goldenBaitLv * 0.14));
    this.waitTimer = (0.85 + Math.random() * 0.95) * speedFactor;

    const sweetBoost = (hasBambooRod ? 1.18 : 1.0) * (1 + proRodLv * 0.1 + goldenBaitLv * 0.08);
    this.sweetWidth = Math.min(0.48, this.currentFish.sweetZoneWidth * sweetBoost);
    this.sweetStart = 0.14 + Math.random() * (0.72 - this.sweetWidth);
    this.cursorPos = 0.08;
    this.cursorDir = 1;
    this.cursorSpeed =
      this.currentFish.rarity === '传说' ? 1.48 : this.currentFish.rarity === '稀有' ? 1.24 : 1.02;

    this.trackWrapEl.hidden = true;
    this.statusEl.textContent = frenzyActive
      ? '⚡ 渔力全开中！黄金鱼群蜂拥而至，即将咬钩…'
      : this.zone === 'saltwater'
        ? '🌊 海竿已远抛入碧海，静候巨物咬钩…'
        : '🎣 已抛竿入荷塘鱼窝，等待浮漂下沉…';
    this.actionBtn.textContent = '耐心等待中…';
    this.actionBtn.disabled = true;
    this.syncFrenzyHud();
    this.engine.audio.playWater();
    this.onSplash?.(this.zone);
  }

  private startBite(): void {
    this.phase = 'reeling';
    this.trackWrapEl.hidden = false;
    this.sweetZoneEl.style.left = `${(this.sweetStart * 100).toFixed(1)}%`;
    this.sweetZoneEl.style.width = `${(this.sweetWidth * 100).toFixed(1)}%`;
    const perfWidth = this.sweetWidth * 0.36;
    const perfStart = this.sweetStart + (this.sweetWidth - perfWidth) * 0.5;
    this.perfectZoneEl.style.left = `${(perfStart * 100).toFixed(1)}%`;
    this.perfectZoneEl.style.width = `${(perfWidth * 100).toFixed(1)}%`;

    this.statusEl.textContent = `💦 大鱼咬钩啦！快在绿色区域按下收杆！（${this.currentFish?.rarity ?? '普通'}鱼讯）`;
    this.actionBtn.textContent = '⚡ 猛拉收杆！(Space / E)';
    this.actionBtn.disabled = false;
    this.engine.audio.playSparkle();
  }

  private handleActionPress(): void {
    if (this.phase === 'reeling' && this.currentFish) {
      const sweetEnd = this.sweetStart + this.sweetWidth;
      const inSweet = this.cursorPos >= this.sweetStart && this.cursorPos <= sweetEnd;
      const perfWidth = this.sweetWidth * 0.36;
      const perfStart = this.sweetStart + (this.sweetWidth - perfWidth) * 0.5;
      const inPerfect = this.cursorPos >= perfStart && this.cursorPos <= perfStart + perfWidth;

      this.phase = 'result';
      this.trackWrapEl.hidden = true;

      if (inSweet) {
        const frenzy = this.engine.fishingFrenzyRemaining > 0;
        const baitLv = this.engine.getEquipmentLevel('golden_bait');
        const sonarLv = this.engine.getEquipmentLevel('sonar_radar');
        const w = rollFishCatchWeight(this.currentFish, frenzy, baitLv, sonarLv);
        const res = this.engine.recordFishCatch(this.currentFish.id, inPerfect, w.kg, w.grade, w.priceMult);
        const gradeBadge = w.grade === '普通' ? '' : `【${w.grade}】`;
        const recBadge = res.isRecord ? ' 🏆破纪录!' : '';
        this.statusEl.textContent = `${this.currentFish.icon} ${gradeBadge}${this.currentFish.name} · ${w.kg}kg${recBadge} (+${res.coins}🪙 +${res.hearts}💖)`;
        this.onSplash?.(this.zone);
      } else {
        this.engine.resetFishingStreak();
        this.statusEl.textContent = '💨 差一点点！大鱼甩尾挣脱了，连竿重置，再抛一竿吧～';
        this.engine.audio.playWater();
      }
      this.actionBtn.textContent = '🎣 再抛一竿 (Space / E)';
      this.actionBtn.disabled = false;
      this.syncFrenzyHud();
    } else if (this.phase === 'result') {
      this.castLine();
    }
  }

  public update(dt: number): void {
    if (this.phase === 'idle') return;
    this.syncFrenzyHud();
    if (this.phase === 'waiting') {
      this.waitTimer -= dt;
      if (this.waitTimer <= 0) {
        this.startBite();
      }
    } else if (this.phase === 'reeling') {
      this.cursorPos += this.cursorDir * this.cursorSpeed * dt;
      if (this.cursorPos >= 0.96) {
        this.cursorPos = 0.96;
        this.cursorDir = -1;
      } else if (this.cursorPos <= 0.04) {
        this.cursorPos = 0.04;
        this.cursorDir = 1;
      }
      this.cursorEl.style.left = `${(this.cursorPos * 100).toFixed(1)}%`;
    }
  }
}
