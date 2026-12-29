import { rollRandomFish } from '../data/valleyGameplay.ts';
import type { GameEngine } from '../engine/game.ts';
import type { FishDef, WaterZone } from '../types.ts';

type FishingPhase = 'idle' | 'waiting' | 'reeling' | 'result';

export interface FishingVisualState {
  active: boolean;
  biting: boolean;
  zone: WaterZone;
}

/**
 * Dual-Water Fishing Mini-Game Controller (Freshwater Lotus Pond + Saltwater Sunlit Ocean Pier).
 * Keeps the live 3D water & animated red-white bobber visible directly above the compact parchment panel.
 */
export class FishingController {
  private engine: GameEngine;
  private onSplash?: (zone: WaterZone) => void;
  private modalEl: HTMLElement;
  private titleEl: HTMLElement | null;
  private statusEl: HTMLElement;
  private trackWrapEl: HTMLElement;
  private sweetZoneEl: HTMLElement;
  private perfectZoneEl: HTMLElement;
  private cursorEl: HTMLElement;
  private actionBtn: HTMLButtonElement;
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
    this.statusEl = this.mustGet('fishing-status');
    this.trackWrapEl = this.mustGet('fishing-track-wrap');
    this.sweetZoneEl = this.mustGet('fishing-sweet-zone');
    this.perfectZoneEl = this.mustGet('fishing-perfect-zone');
    this.cursorEl = this.mustGet('fishing-cursor');
    this.actionBtn = this.mustGet('btn-fishing-action') as HTMLButtonElement;
    this.closeBtn = this.mustGet('btn-fishing-close') as HTMLButtonElement;

    this.actionBtn.addEventListener('click', () => {
      this.actionBtn.blur();
      this.handleActionPress();
    });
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

  public open(zone: WaterZone = 'freshwater'): void {
    this.engine.audio.unlock();
    this.zone = zone;
    if (this.titleEl) {
      this.titleEl.textContent =
        zone === 'saltwater' ? '🌊 海钓灯塔栈桥 · 咸水海域' : '🏞️ 荷塘垂钓小栈 · 淡水水域';
    }
    this.modalEl.hidden = false;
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

    this.currentFish = rollRandomFish(this.zone, isNight, hasOceanRod, hasLegendLure);
    this.waitTimer = 0.9 + Math.random() * 1.05;
    this.sweetWidth = Math.min(0.42, this.currentFish.sweetZoneWidth * (hasBambooRod ? 1.2 : 1.0));
    this.sweetStart = 0.16 + Math.random() * (0.68 - this.sweetWidth);
    this.cursorPos = 0.08;
    this.cursorDir = 1;
    this.cursorSpeed =
      this.currentFish.rarity === '传说' ? 1.52 : this.currentFish.rarity === '稀有' ? 1.28 : 1.05;

    this.trackWrapEl.hidden = true;
    this.statusEl.textContent =
      this.zone === 'saltwater'
        ? '🌊 海竿已远抛入碧海，等待咸水大鱼咬钩…'
        : '🎣 已抛竿入荷塘，静静等待浮漂下沉…';
    this.actionBtn.textContent = '耐心等待中…';
    this.actionBtn.disabled = true;
    this.engine.audio.playWater();
    this.onSplash?.(this.zone);
  }

  private startBite(): void {
    this.phase = 'reeling';
    this.trackWrapEl.hidden = false;
    this.sweetZoneEl.style.left = `${(this.sweetStart * 100).toFixed(1)}%`;
    this.sweetZoneEl.style.width = `${(this.sweetWidth * 100).toFixed(1)}%`;

    const perfW = this.sweetWidth * 0.36;
    const perfStart = this.sweetStart + (this.sweetWidth - perfW) * 0.5;
    this.perfectZoneEl.style.left = `${(perfStart * 100).toFixed(1)}%`;
    this.perfectZoneEl.style.width = `${(perfW * 100).toFixed(1)}%`;

    this.statusEl.textContent = '💦 浮漂下沉啦！指针进入金绿区立刻按「收杆」！';
    this.actionBtn.textContent = '立刻收杆！(空格 / E)';
    this.actionBtn.disabled = false;
    this.engine.audio.playSparkle();
    this.onSplash?.(this.zone);
  }

  private handleActionPress(): void {
    if (this.phase === 'result') {
      this.castLine();
      return;
    }
    if (this.phase !== 'reeling' || !this.currentFish) return;

    const sweetEnd = this.sweetStart + this.sweetWidth;
    const center = this.sweetStart + this.sweetWidth * 0.5;
    const perfHalf = this.sweetWidth * 0.2;

    this.phase = 'result';
    this.onSplash?.(this.zone);

    if (this.cursorPos >= this.sweetStart && this.cursorPos <= sweetEnd) {
      const perfect = Math.abs(this.cursorPos - center) <= perfHalf;
      const res = this.engine.recordFishCatch(this.currentFish.id, perfect);
      const waterTag = this.currentFish.water === 'saltwater' ? '咸水' : '淡水';
      this.statusEl.innerHTML = `<strong>${this.currentFish.icon} [${waterTag}] 钓到「${this.currentFish.name}」${
        perfect ? '✨ 完美收杆！' : '！'
      }</strong><br/><small>卖出 +${res.coins} 🪙（可升升级树）· +${res.hearts} 💖${
        res.isNew ? ' · 🆕 新图鉴 +1.5%' : ''
      }</small>`;
    } else {
      this.engine.audio.playWater();
      this.statusEl.innerHTML = `<strong>🫧 哎呀，鱼儿轻轻摆尾溜走了～</strong><br/><small>看准绿色/金色区域再按下收杆哦</small>`;
    }
    this.actionBtn.textContent = '再抛一竿 🎣 (空格)';
    this.actionBtn.disabled = false;
  }

  public update(dt: number): void {
    if (this.phase === 'waiting') {
      this.waitTimer -= dt;
      if (this.waitTimer <= 0) {
        this.startBite();
      }
    } else if (this.phase === 'reeling') {
      this.cursorPos += this.cursorDir * this.cursorSpeed * dt;
      if (this.cursorPos >= 0.98) {
        this.cursorPos = 0.98;
        this.cursorDir = -1;
      } else if (this.cursorPos <= 0.02) {
        this.cursorPos = 0.02;
        this.cursorDir = 1;
      }
      this.cursorEl.style.left = `${(this.cursorPos * 100).toFixed(2)}%`;
    }
  }
}
