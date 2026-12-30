import { ACHIEVEMENTS } from '../data/achievements.ts';
import { CATS } from '../data/cats.ts';
import { EQUIPMENT_CATALOG, getEquipmentActionCost, isFirearmId } from '../data/equipment.ts';
import { CAT_ACCESSORIES, POSTCARDS, WEATHER_META } from '../data/extras.ts';
import { KNIFE_MODELS, KNIFE_SKINS } from '../data/knives.ts';
import { RECIPES } from '../data/recipes.ts';
import { BRANCH_META, UPGRADES, getUpgradeById } from '../data/upgrades.ts';
import { FISH_DEFS, FORAGE_DEFS, FORAGE_LIST, SPECIAL_BREWS } from '../data/valleyGameplay.ts';
import { GameEngine } from '../engine/game.ts';
import type {
  BranchId,
  CatAccessoryId,
  EquipmentId,
  ForageKind,
  KnifeModelId,
  KnifeSkinId,
  SpecialBrewId,
  TimePhase,
} from '../types.ts';

type TabId = 'tree' | 'shop' | 'kitchen' | 'codex' | 'goals' | 'save';

const PHASE_LABELS: Record<TimePhase, { icon: string; name: string }> = {
  morning: { icon: '🌅', name: '清晨' },
  afternoon: { icon: '☀️', name: '午后' },
  sunset: { icon: '🌇', name: '黄昏' },
  night: { icon: '🌙', name: '星夜' },
};

function formatNum(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M`;
  if (n >= 10000) return `${(n / 1000).toFixed(1)}k`;
  return Math.floor(n).toLocaleString('zh-CN');
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h} 小时 ${m} 分钟`;
  if (m > 0) return `${m} 分钟 ${rem} 秒`;
  return `${rem} 秒`;
}

export class UIController {
  private engine: GameEngine;
  private onTakePhoto: () => void;
  private activeTab: TabId = 'tree';
  private activeBranch: BranchId = 'craft';
  private selectedUpgradeId: string = 'craft_pour_over';
  private confirmResetArmed = false;
  private lastPanelFingerprint = '';

  private hudCoins: HTMLElement;
  private hudCps: HTMLElement;
  private hudHearts: HTMLElement;
  private phaseIcon: HTMLElement;
  private phaseLabel: HTMLElement;
  private weatherIcon: HTMLElement;
  private weatherLabel: HTMLElement;
  private cozyBox: HTMLElement;
  private cozyLabel: HTMLElement;
  private cozyVal: HTMLElement;
  private cozyFill: HTMLElement;
  private btnSfx: HTMLButtonElement;
  private btnBgm: HTMLButtonElement;
  private btnJournalToggle: HTMLButtonElement;
  private badgeJournalTotal: HTMLElement;
  private journalDrawer: HTMLElement;
  private journalBackdrop: HTMLElement;
  private isDrawerOpen = false;
  private badgeTree: HTMLElement;
  private badgeKitchen: HTMLElement;
  private badgeGoals: HTMLElement;
  private panelBody: HTMLElement;
  private toastContainer: HTMLElement;
  private offlineModal: HTMLElement;

  constructor(engine: GameEngine, onTakePhoto: () => void) {
    this.engine = engine;
    this.onTakePhoto = onTakePhoto;

    this.hudCoins = this.mustGet('hud-coins');
    this.hudCps = this.mustGet('hud-cps');
    this.hudHearts = this.mustGet('hud-hearts');
    this.phaseIcon = this.mustGet('phase-icon');
    this.phaseLabel = this.mustGet('phase-label');
    this.weatherIcon = this.mustGet('weather-icon');
    this.weatherLabel = this.mustGet('weather-label');
    this.cozyBox = this.mustGet('cozy-meter-box');
    this.cozyLabel = this.mustGet('cozy-meter-label');
    this.cozyVal = this.mustGet('cozy-meter-val');
    this.cozyFill = this.mustGet('cozy-bar-fill');
    this.btnSfx = this.mustGet('btn-sfx') as HTMLButtonElement;
    this.btnBgm = this.mustGet('btn-bgm') as HTMLButtonElement;
    this.btnJournalToggle = this.mustGet('btn-journal-toggle') as HTMLButtonElement;
    this.badgeJournalTotal = this.mustGet('badge-journal-total');
    this.journalDrawer = this.mustGet('journal-drawer');
    this.journalBackdrop = this.mustGet('journal-backdrop');
    this.badgeTree = this.mustGet('badge-tree');
    this.badgeKitchen = this.mustGet('badge-kitchen');
    this.badgeGoals = this.mustGet('badge-goals');
    this.panelBody = this.mustGet('panel-body');
    this.toastContainer = this.mustGet('toast-container');
    this.offlineModal = this.mustGet('offline-modal');

    this.bindStaticControls();
    this.engine.subscribe(() => {
      this.flushToasts();
      this.syncHud();
      this.renderActivePanel(false);
    });

    this.syncHud();
    this.renderActivePanel(true);
    this.checkOfflineModal();
  }

  public setDrawerOpen(open: boolean): void {
    if (this.isDrawerOpen === open) return;
    this.isDrawerOpen = open;
    this.journalDrawer.classList.toggle('is-open', open);
    this.journalDrawer.setAttribute('aria-hidden', String(!open));
    this.journalBackdrop.hidden = !open;
    this.btnJournalToggle.classList.toggle('is-open', open);
    this.btnJournalToggle.setAttribute('aria-expanded', String(open));
    if (open) {
      this.renderActivePanel(true);
    }
  }

  public isJournalOpen(): boolean {
    return this.isDrawerOpen;
  }

  public openShopTab(): void {
    this.activeTab = 'shop';
    document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((b) => {
      const active = b.dataset.tab === 'shop';
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    this.setDrawerOpen(true);
    this.renderActivePanel(true);
  }

  private mustGet(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing DOM element #${id}`);
    return el;
  }

  private bindStaticControls(): void {
    this.mustGet('btn-time-phase').addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      this.engine.audio.unlock();
      this.engine.cycleTimeLock();
    });

    this.mustGet('btn-weather').addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      this.engine.audio.unlock();
      this.engine.cycleWeatherLock();
    });

    this.mustGet('btn-photo').addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      this.engine.audio.unlock();
      this.onTakePhoto();
    });

    this.btnSfx.addEventListener('click', () => {
      this.btnSfx.blur();
      this.engine.audio.unlock();
      this.engine.toggleSfx();
    });

    this.btnBgm.addEventListener('click', () => {
      this.btnBgm.blur();
      this.engine.audio.unlock();
      this.engine.toggleBgm();
    });

    this.btnJournalToggle.addEventListener('click', () => {
      this.btnJournalToggle.blur();
      this.engine.audio.unlock();
      this.engine.audio.playSparkle();
      this.setDrawerOpen(!this.isDrawerOpen);
    });

    this.mustGet('btn-journal-close').addEventListener('click', () => {
      this.setDrawerOpen(false);
    });

    this.journalBackdrop.addEventListener('click', () => {
      this.setDrawerOpen(false);
    });

    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Tab') {
        e.preventDefault();
        this.engine.audio.unlock();
        this.setDrawerOpen(!this.isDrawerOpen);
      } else if ((e.code === 'Escape' || e.key === 'Escape') && this.isDrawerOpen) {
        this.setDrawerOpen(false);
      }
    });

    this.mustGet('btn-claim-offline').addEventListener('click', () => {
      this.engine.audio.unlock();
      this.engine.audio.playCoin();
      this.engine.dismissOfflineReport();
      this.offlineModal.hidden = true;
    });

    const tabButtons = document.querySelectorAll<HTMLButtonElement>('.tab-btn');
    tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as TabId | undefined;
        if (!tab || tab === this.activeTab) return;
        this.activeTab = tab;
        this.confirmResetArmed = false;
        tabButtons.forEach((b) => {
          const isCurrent = b.dataset.tab === tab;
          b.classList.toggle('is-active', isCurrent);
          b.setAttribute('aria-selected', String(isCurrent));
        });
        this.renderActivePanel(true);
      });
    });

    this.panelBody.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const actionEl = target.closest<HTMLElement>('[data-action]');
      if (!actionEl) return;

      this.engine.audio.unlock();
      const action = actionEl.dataset.action;

      if (action === 'select-branch') {
        const branch = actionEl.dataset.branch as BranchId;
        if (branch) {
          this.activeBranch = branch;
          const firstNode = UPGRADES.find((u) => u.branch === branch);
          if (firstNode) this.selectedUpgradeId = firstNode.id;
          this.renderActivePanel(true);
        }
      } else if (action === 'select-node') {
        const id = actionEl.dataset.id;
        if (id) {
          if (this.selectedUpgradeId === id && this.engine.canUnlockUpgrade(id).available) {
            this.engine.buyUpgrade(id);
          } else {
            this.selectedUpgradeId = id;
            this.renderActivePanel(true);
          }
        }
      } else if (action === 'buy-upgrade') {
        const id = actionEl.dataset.id;
        if (id) this.engine.buyUpgrade(id);
      } else if (action === 'buy-equipment') {
        const id = actionEl.dataset.id as EquipmentId | undefined;
        if (id) {
          this.engine.buyOrUpgradeEquipment(id);
          this.renderActivePanel(true);
        }
      } else if (action === 'buy-knife-model') {
        const id = actionEl.dataset.id as KnifeModelId | undefined;
        if (id) {
          this.engine.buyOrEquipKnifeModel(id);
          this.renderActivePanel(true);
        }
      } else if (action === 'buy-knife-skin') {
        const id = actionEl.dataset.id as KnifeSkinId | undefined;
        if (id) {
          this.engine.buyOrEquipKnifeSkin(id);
          this.renderActivePanel(true);
        }
      } else if (action === 'toggle-gun-skin') {
        this.engine.toggleSyncGunSkin();
        this.renderActivePanel(true);
      } else if (action === 'craft-special') {
        const id = actionEl.dataset.id as SpecialBrewId | undefined;
        if (id) {
          this.engine.craftSpecialBrew(id);
          this.renderActivePanel(true);
        }
      } else if (action === 'sell-fish-stock') {
        this.engine.sellAllFishStock();
        this.renderActivePanel(true);
      } else if (action === 'pet-cat') {
        const id = actionEl.dataset.id;
        if (id) this.engine.petCatById(id);
      } else if (action === 'feed-cat') {
        const id = actionEl.dataset.id;
        if (id) this.engine.feedCatTreat(id);
      } else if (action === 'rename-cat') {
        const id = actionEl.dataset.id;
        if (id) {
          const current = this.engine.getCatDisplayName(id);
          const next = window.prompt('给这只小猫起一个新名字（最多 8 个字，留空恢复默认）：', current);
          if (next !== null) {
            this.engine.renameCat(id, next);
          }
        }
      } else if (action === 'equip-acc') {
        const catId = actionEl.dataset.cat;
        const accId = actionEl.dataset.acc as CatAccessoryId | undefined;
        if (catId && accId) {
          const ok = this.engine.buyOrEquipAccessory(catId, accId);
          if (!ok) {
            this.engine.pushToast('💖', '治愈心意还差一点点', '多撸猫或招待访客就能解锁这款头饰啦');
          }
        }
      } else if (action === 'claim-quest') {
        const uid = Number(actionEl.dataset.uid);
        if (!Number.isNaN(uid)) this.engine.claimQuest(uid);
      } else if (action === 'claim-achievement') {
        const id = actionEl.dataset.id;
        if (id) this.engine.claimAchievement(id);
      } else if (action === 'manual-save') {
        this.engine.saveNow();
        this.engine.pushToast('💾', '已保存到本地浏览器', '随时回来猫咪都会继续看店');
      } else if (action === 'export-save') {
        const ta = document.getElementById('save-code-box') as HTMLTextAreaElement | null;
        const code = this.engine.exportSave();
        if (ta) {
          ta.value = code;
          ta.select();
        }
        if (navigator.clipboard) {
          void navigator.clipboard.writeText(code);
        }
        this.engine.pushToast('📋', '存档码已生成并复制', '妥善保管即可跨设备恢复进度');
      } else if (action === 'import-save') {
        const ta = document.getElementById('save-code-box') as HTMLTextAreaElement | null;
        if (!ta || !ta.value.trim()) {
          this.engine.pushToast('⚠️', '请先粘贴存档码', '支持 Base64 存档码或 JSON');
          return;
        }
        const ok = this.engine.importSave(ta.value);
        if (!ok) {
          this.engine.pushToast('❌', '存档码格式无效', '请检查是否复制完整');
        }
      } else if (action === 'set-sensitivity') {
        const val = Number(actionEl.dataset.val);
        if (!Number.isNaN(val)) this.engine.setLookSensitivity(val);
      } else if (action === 'toggle-invert-y') {
        this.engine.toggleInvertLookY();
      } else if (action === 'reset-save') {
        if (!this.confirmResetArmed) {
          this.confirmResetArmed = true;
          this.renderActivePanel(true);
        } else {
          this.confirmResetArmed = false;
          this.engine.resetGame();
          this.renderActivePanel(true);
        }
      }
    });

    this.panelBody.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement | null;
      if (target && target.id === 'sens-slider') {
        const v = Number(target.value);
        if (!Number.isNaN(v)) {
          this.engine.setLookSensitivity(v);
          const readout = document.getElementById('sens-slider-val');
          if (readout) readout.textContent = `${v.toFixed(2)}×`;
        }
      }
    });
  }

  private checkOfflineModal(): void {
    const rep = this.engine.offlineReport;
    if (!rep) return;

    this.mustGet('offline-desc').textContent = `你离开了 ${formatDuration(
      rep.elapsedSeconds,
    )}（按 ${formatDuration(rep.effectiveSeconds)} 计），猫猫们用心招待了每一位林间访客：`;
    this.mustGet('offline-coins').textContent = `+${formatNum(rep.coinsEarned)}`;
    this.mustGet('offline-hearts').textContent = `+${formatNum(rep.heartsEarned)}`;
    this.mustGet('offline-cups').textContent = `${rep.cupsServed} 位`;
    this.offlineModal.hidden = false;
  }

  public syncHud(): void {
    const s = this.engine.state;
    const phase = this.engine.getTimePhase();
    const meta = PHASE_LABELS[phase];
    const lockTag = s.settings.lockedPhase === 'auto' ? '' : '·定';

    const weather = this.engine.getWeather();
    const wMeta = WEATHER_META[weather];
    const wShortMap = { sunny: '晴日', rainy: '细雨', blossom: '落樱', snowy: '初雪' } as const;
    const wShort = wShortMap[weather];

    this.hudCoins.textContent = formatNum(s.coins);
    this.hudCps.textContent = `+${this.engine.getEstimatedCoinsPerSecond().toFixed(1)}/秒`;
    this.hudHearts.textContent = formatNum(s.hearts);
    this.phaseIcon.textContent = meta.icon;
    this.phaseLabel.textContent = `第${s.dayCount}天·${meta.name}${lockTag}`;
    this.weatherIcon.textContent = wMeta.icon;
    this.weatherLabel.textContent =
      s.settings.lockedWeather === 'auto' ? wShort : `${wShort}·定`;

    if (s.specialBuffRemaining > 0 && s.specialBuffId) {
      const sp = SPECIAL_BREWS.find((b) => b.id === s.specialBuffId);
      this.cozyBox.classList.add('is-rush');
      this.cozyLabel.textContent = `${sp?.icon ?? '✨'} ${sp?.name ?? '招牌特调'}`;
      this.cozyVal.textContent = `${Math.ceil(s.specialBuffRemaining)}s`;
      this.cozyFill.style.width = `${(s.specialBuffRemaining / (sp?.durationSec ?? 40)) * 100}%`;
    } else if (s.criticRushRemaining > 0) {
      this.cozyBox.classList.add('is-rush');
      this.cozyLabel.textContent = '⭐ 口碑双倍';
      this.cozyVal.textContent = `${Math.ceil(s.criticRushRemaining)}s`;
      this.cozyFill.style.width = `${(s.criticRushRemaining / 18) * 100}%`;
    } else if (s.cozyRushRemaining > 0) {
      this.cozyBox.classList.add('is-rush');
      this.cozyLabel.textContent = '✨ 暖心加速';
      this.cozyVal.textContent = `${Math.ceil(s.cozyRushRemaining)}s`;
      this.cozyFill.style.width = `${(s.cozyRushRemaining / 22) * 100}%`;
    } else {
      this.cozyBox.classList.remove('is-rush');
      this.cozyLabel.textContent = '暖心时光';
      this.cozyVal.textContent = `${Math.floor(s.cozyMeter)}%`;
      this.cozyFill.style.width = `${s.cozyMeter}%`;
    }

    this.btnSfx.classList.toggle('is-off', !s.settings.sfxEnabled);
    this.btnBgm.classList.toggle('is-off', !s.settings.bgmEnabled);

    const availUpgrades = this.engine.getAvailableUpgradeCount();
    this.badgeTree.hidden = availUpgrades === 0;
    this.badgeTree.textContent = String(availUpgrades);

    const craftableSpecials = this.engine.getCraftableSpecialCount();
    this.badgeKitchen.hidden = craftableSpecials === 0;
    this.badgeKitchen.textContent = String(craftableSpecials);

    const claimableGoals = this.engine.getClaimableGoalsBadgeCount();
    this.badgeGoals.hidden = claimableGoals === 0;
    this.badgeGoals.textContent = String(claimableGoals);

    const totalPending = availUpgrades + craftableSpecials + claimableGoals;
    this.badgeJournalTotal.hidden = totalPending === 0;
    this.badgeJournalTotal.textContent = String(totalPending);
  }

  private flushToasts(): void {
    const toasts = this.engine.consumeToasts();
    for (const t of toasts) {
      const el = document.createElement('div');
      el.className = 'toast-item';
      el.innerHTML = `
        <span class="toast-icon">${t.icon}</span>
        <div class="toast-body">
          <strong>${t.title}</strong>
          <span>${t.detail}</span>
        </div>
      `;
      this.toastContainer.appendChild(el);
      window.setTimeout(() => {
        el.remove();
      }, 3600);
    }
  }

  public tickRenderPanel(): void {
    this.syncHud();
    this.renderActivePanel(false);
  }

  private renderActivePanel(force: boolean): void {
    const s = this.engine.state;
    const questSig = s.activeQuests.map((q) => `${q.uid}:${q.progress}`).join(',');
    const catSig = Object.values(s.catLevels).join(',') + '|' + Object.values(s.catAccessories).join(',');
    const invSig = `${s.inventory.truffle},${s.inventory.blueberry},${s.inventory.honeycomb},${s.inventory.pinecone},${s.fishStock},${s.totalFishCaught},${Math.ceil(s.specialBuffRemaining)}`;
    const fp = [
      this.activeTab,
      this.activeBranch,
      this.selectedUpgradeId,
      this.confirmResetArmed,
      Math.floor(s.coins),
      Math.floor(s.hearts),
      s.purchasedUpgrades.length,
      s.claimedAchievements.length,
      s.unlockedAccessories.length,
      s.collectedPostcards.length,
      s.stats.totalServed,
      s.stats.totalPets,
      s.stats.totalHarvests,
      questSig,
      catSig,
      invSig,
      s.settings.lookSensitivity.toFixed(2),
      s.settings.invertLookY,
      JSON.stringify(s.equipmentLevels),
      JSON.stringify(s.catCustomNames),
    ].join('|');

    if (!force && (fp === this.lastPanelFingerprint || document.activeElement?.id === 'sens-slider')) {
      return;
    }
    this.lastPanelFingerprint = fp;

    if (this.activeTab === 'tree') {
      this.panelBody.innerHTML = this.buildTreeHtml();
    } else if (this.activeTab === 'shop') {
      this.panelBody.innerHTML = this.buildShopHtml();
    } else if (this.activeTab === 'kitchen') {
      this.panelBody.innerHTML = this.buildKitchenHtml();
    } else if (this.activeTab === 'codex') {
      this.panelBody.innerHTML = this.buildCodexHtml();
    } else if (this.activeTab === 'goals') {
      this.panelBody.innerHTML = this.buildGoalsHtml();
    } else {
      const existingText =
        (document.getElementById('save-code-box') as HTMLTextAreaElement | null)?.value ?? '';
      this.panelBody.innerHTML = this.buildSaveHtml();
      const nextBox = document.getElementById('save-code-box') as HTMLTextAreaElement | null;
      if (nextBox && existingText) nextBox.value = existingText;
    }
  }

  private buildShopHtml(): string {
    const coins = Math.floor(this.engine.state.coins);
    const firearms = EQUIPMENT_CATALOG.filter((e) => e.kind === 'firearm');
    const passives = EQUIPMENT_CATALOG.filter((e) => e.kind === 'passive');

    const renderCard = (def: (typeof EQUIPMENT_CATALOG)[number]): string => {
      const lv = this.engine.getEquipmentLevel(def.id);
      const isMax = lv >= def.maxLevel;
      const cost = getEquipmentActionCost(def, lv);
      const canAfford = coins >= cost;
      const statsHtml =
        def.kind === 'firearm' && isFirearmId(def.id)
          ? (() => {
              const st = this.engine.getWeaponStats(def.id);
              const dmgLabel = st.pellets > 1 ? `${st.damage}×${st.pellets}` : `${st.damage}`;
              return `<div class="shop-stats-row"><span>💥 伤害 ${dmgLabel}</span><span>📦 弹夹 ${st.magSize}发</span><span>🔄 换弹 ${st.reloadSec}s</span></div>`;
            })()
          : `<div class="shop-stats-row"><span>✨ ${def.tag}</span><span>当前 Lv.${lv}/${def.maxLevel}</span></div>`;

      const btnLabel = isMax
        ? '已满级 ✓'
        : lv === 0
          ? `购买解锁 (${cost} 🪙)`
          : `强化至 Lv.${lv + 1} (${cost} 🪙)`;

      return `
        <div class="shop-card ${lv === 0 ? 'is-unowned' : ''}">
          <div class="shop-card-head">
            <span class="shop-icon">${def.icon}</span>
            <div class="shop-title-wrap">
              <strong>${def.name} ${lv > 0 ? `<span class="shop-lv-badge">Lv.${lv}</span>` : '<span class="shop-lv-badge is-new">未解锁</span>'}</strong>
              <small>${def.tag}</small>
            </div>
          </div>
          <p class="shop-desc">${def.description}</p>
          ${statsHtml}
          <button
            type="button"
            class="${lv === 0 ? 'primary-btn' : 'secondary-btn'} full-width"
            data-action="buy-equipment"
            data-id="${def.id}"
            ${isMax || !canAfford ? 'disabled' : ''}
          >${btnLabel}</button>
        </div>
      `;
    };

    const eqKnife = this.engine.getEquippedKnife();
    const eqSkin = this.engine.getEquippedKnifeSkin();

    const knifeModelCards = KNIFE_MODELS.map((k) => {
      const owned = this.engine.hasKnifeModel(k.id);
      const equipped = eqKnife === k.id;
      const canAfford = coins >= k.cost;
      const btnText = equipped
        ? '已装备 ✓'
        : owned
          ? '立即切换装备'
          : `购买解锁 (${k.cost} 🪙)`;
      return `
        <div class="shop-card ${equipped ? 'is-equipped' : owned ? '' : 'is-unowned'}">
          <div class="shop-card-head">
            <span class="shop-icon">${k.icon}</span>
            <div class="shop-title-wrap">
              <strong>${k.name} ${equipped ? '<span class="shop-lv-badge is-active">使用中</span>' : owned ? '<span class="shop-lv-badge">已拥有</span>' : '<span class="shop-lv-badge is-new">未解锁</span>'}</strong>
              <small>${k.tag}</small>
            </div>
          </div>
          <p class="shop-desc">${k.description}</p>
          <div class="shop-stats-row">
            <span>⚔️ 伤害 ${k.damage}</span>
            <span>📏 刀距 ${k.reach}m</span>
            <span>✨ ${k.inspectLabel}</span>
          </div>
          <button
            type="button"
            class="${equipped ? 'secondary-btn' : owned ? 'secondary-btn' : 'primary-btn'} full-width"
            data-action="buy-knife-model"
            data-id="${k.id}"
            ${equipped || (!owned && !canAfford) ? 'disabled' : ''}
          >${btnText}</button>
        </div>
      `;
    }).join('');

    const knifeSkinCards = KNIFE_SKINS.map((s) => {
      const owned = this.engine.hasKnifeSkin(s.id);
      const equipped = eqSkin === s.id;
      const canAfford = coins >= s.cost;
      const btnText = equipped
        ? '涂装中 ✓'
        : owned
          ? '装配此刀皮'
          : `购入刀皮 (${s.cost} 🪙)`;
      return `
        <div class="knife-skin-card ${equipped ? 'is-equipped' : ''}">
          <div class="knife-skin-swatch" style="background: ${s.swatchCss}">
            <span class="knife-skin-rarity">${s.rarity}</span>
          </div>
          <div class="knife-skin-meta">
            <strong>${s.name}</strong>
            <button
              type="button"
              class="${equipped ? 'secondary-btn' : owned ? 'secondary-btn' : 'primary-btn'} compact-btn"
              data-action="buy-knife-skin"
              data-id="${s.id}"
              ${equipped || (!owned && !canAfford) ? 'disabled' : ''}
            >${btnText}</button>
          </div>
        </div>
      `;
    }).join('');

    return `
      <section class="panel-section">
        <div class="section-head">
          <h3>🏪 岛屿装备商店</h3>
          <span class="meta-pill">🪙 ${coins} · 击毁 ${this.engine.state.totalTargetsDestroyed}</span>
        </div>
        <p class="section-tip">购买新枪械、<strong>近战刀模组</strong>与<strong>炫彩刀皮</strong>！按 <strong>8</strong> 切刀，按 <strong>F</strong> 欣赏专属转刀/甩刀动画，左键近战斩击敌人！</p>
      </section>
      <section class="panel-section">
        <div class="section-head"><h3>🗡️ 近战刀模组</h3><span class="meta-pill">按键 8 切刀 · F 检视</span></div>
        <div class="shop-grid">${knifeModelCards}</div>
      </section>
      <section class="panel-section">
        <div class="section-head">
          <h3>🎨 炫彩刀皮 / 枪皮涂装</h3>
          <button type="button" class="secondary-btn compact-pill-btn" data-action="toggle-gun-skin">
            🔫 同步枪皮：${this.engine.state.syncGunSkin ? '已开启 ✓' : '已关闭'}
          </button>
        </div>
        <div class="knife-skin-grid">${knifeSkinCards}</div>
      </section>
      <section class="panel-section">
        <div class="section-head"><h3>🔫 枪械军火库</h3><span class="meta-pill">按键 3–7 切换</span></div>
        <div class="shop-grid">${firearms.map(renderCard).join('')}</div>
      </section>
      <section class="panel-section">
        <div class="section-head"><h3>🦺 战术与探索装备</h3><span class="meta-pill">全局生效</span></div>
        <div class="shop-grid">${passives.map(renderCard).join('')}</div>
      </section>
    `;
  }

  private buildTreeHtml(): string {
    const branches: BranchId[] = ['craft', 'garden', 'cats', 'decor', 'angler'];
    const branchPills = branches
      .map((b) => {
        const meta = BRANCH_META[b];
        const all = UPGRADES.filter((u) => u.branch === b);
        const done = all.filter((u) => this.engine.hasUpgrade(u.id)).length;
        const activeCls = b === this.activeBranch ? 'is-active' : '';
        return `
          <button type="button" class="branch-pill ${activeCls}" data-action="select-branch" data-branch="${b}">
            <span class="branch-pill-left"><span>${meta.icon}</span><span>${meta.name}</span></span>
            <span class="branch-count">${done}/${all.length}</span>
          </button>
        `;
      })
      .join('');

    const branchNodes = UPGRADES.filter((u) => u.branch === this.activeBranch);
    const maxRow = Math.max(...branchNodes.map((n) => n.row));
    const graphH = (maxRow + 1) * 74 + 14;
    const colX = (col: number) => 17 + col * 33;
    const rowY = (row: number) => 38 + row * 74;

    const svgEdges = branchNodes
      .flatMap((node) =>
        node.requires.map((reqId) => {
          const parent = branchNodes.find((p) => p.id === reqId);
          if (!parent) return '';
          const x1 = colX(parent.col);
          const y1 = rowY(parent.row);
          const x2 = colX(node.col);
          const y2 = rowY(node.row);
          const st = this.engine.canUnlockUpgrade(node.id);
          const edgeCls = st.purchased
            ? 'is-unlocked'
            : st.prereqMet
              ? 'is-ready'
              : '';
          return `<line class="tree-edge ${edgeCls}" x1="${x1}%" y1="${y1}" x2="${x2}%" y2="${y2}" />`;
        }),
      )
      .join('');

    const nodesHtml = branchNodes
      .map((node) => {
        const st = this.engine.canUnlockUpgrade(node.id);
        const cls = [
          'tree-node',
          st.purchased
            ? 'is-purchased'
            : st.available
              ? 'is-available'
              : !st.prereqMet
                ? 'is-locked'
                : '',
          this.selectedUpgradeId === node.id ? 'is-selected' : '',
        ].join(' ');
        const costText = st.purchased
          ? '已解锁 ✓'
          : node.heartCost > 0
            ? `${formatNum(node.coinCost)}🪙 ${node.heartCost}💖`
            : `${formatNum(node.coinCost)}🪙`;

        return `
          <button
            type="button"
            class="${cls}"
            style="left:${colX(node.col)}%; top:${rowY(node.row)}px;"
            data-action="select-node"
            data-id="${node.id}"
          >
            <span class="node-icon">${node.icon}</span>
            <span class="node-name">${node.name}</span>
            <span class="node-cost">${costText}</span>
          </button>
        `;
      })
      .join('');

    const selected =
      branchNodes.find((n) => n.id === this.selectedUpgradeId) ?? branchNodes[0];
    const selStatus = this.engine.canUnlockUpgrade(selected.id);
    const meta = BRANCH_META[this.activeBranch];

    let btnLabel = '解锁升级';
    if (selStatus.purchased) {
      btnLabel = '已点亮此节点 ✓';
    } else if (!selStatus.prereqMet) {
      const reqNames = selected.requires
        .map((id) => getUpgradeById(id)?.name ?? id)
        .join('、');
      btnLabel = `需先解锁：${reqNames}`;
    } else {
      const costStr =
        selected.heartCost > 0
          ? `${formatNum(selected.coinCost)} 🪙 + ${selected.heartCost} 💖`
          : `${formatNum(selected.coinCost)} 🪙`;
      btnLabel = selStatus.canAfford ? `点亮升级 (${costStr})` : `资源不足 (${costStr})`;
    }

    return `
      <div class="branch-pills">${branchPills}</div>
      <section class="tree-canvas-card">
        <div class="tree-header-row">
          <h2>${meta.icon} ${meta.name}脉络</h2>
          <span>${meta.subtitle}</span>
        </div>
        <div class="tree-graph" style="height:${graphH}px;">
          <svg class="tree-svg" preserveAspectRatio="none">${svgEdges}</svg>
          ${nodesHtml}
        </div>
      </section>
      <section class="node-detail-card">
        <div class="detail-top">
          <div class="detail-title-group">
            <div class="detail-icon">${selected.icon}</div>
            <div>
              <h3>${selected.name}</h3>
              <small>${selected.subtitle}</small>
            </div>
          </div>
        </div>
        <span class="effect-tag">${selected.effectTag}</span>
        <p class="detail-desc">${selected.description}</p>
        <button
          id="btn-buy-upgrade"
          type="button"
          class="primary-btn full-width"
          data-action="buy-upgrade"
          data-id="${selected.id}"
          ${selStatus.available ? '' : 'disabled'}
        >
          ${btnLabel}
        </button>
      </section>
    `;
  }

  private buildCodexHtml(): string {
    const unlockedCats = CATS.filter(
      (c) => c.unlockUpgradeId === null || this.engine.hasUpgrade(c.unlockUpgradeId),
    ).length;

    const catsHtml = CATS.map((cat) => {
      const unlocked =
        cat.unlockUpgradeId === null || this.engine.hasUpgrade(cat.unlockUpgradeId);
      const displayName = this.engine.getCatDisplayName(cat.id);
      const level = this.engine.getCatLevel(cat.id);
      const xp = this.engine.state.catXp[cat.id] ?? 0;
      const xpNeed = this.engine.getCatXpNeeded(level);
      const xpPct = level >= 10 ? 100 : Math.min(100, Math.round((xp / xpNeed) * 100));
      const feedCost = 3 + Math.floor(level / 2);
      const canFeed = level < 10 && this.engine.state.hearts >= feedCost;
      const equippedAcc = this.engine.state.catAccessories[cat.id] ?? 'none';

      const accStrip = unlocked
        ? `<div class="wardrobe-row" title="点击佩戴或解锁猫咪头饰">
            ${CAT_ACCESSORIES.map((acc) => {
              const owned = this.engine.state.unlockedAccessories.includes(acc.id);
              const active = equippedAcc === acc.id;
              const title = owned
                ? `佩戴：${acc.name}`
                : `解锁 ${acc.name}（${acc.heartCost} 💖）`;
              return `
                <button
                  type="button"
                  class="acc-chip ${active ? 'is-equipped' : owned ? '' : 'is-locked'}"
                  title="${title}"
                  data-action="equip-acc"
                  data-cat="${cat.id}"
                  data-acc="${acc.id}"
                >
                  <span>${acc.icon}</span>
                  ${owned ? '' : `<small>${acc.heartCost}💖</small>`}
                </button>
              `;
            }).join('')}
          </div>`
        : '';

      return `
        <article class="entry-card ${unlocked ? '' : 'is-locked'}">
          <div class="cat-swatch" style="background:${cat.primaryColor}; color:${cat.secondaryColor};">
            ${unlocked ? '🐾' : '🔒'}
          </div>
          <div class="entry-main">
            <div class="entry-head">
              <strong>${unlocked ? `${displayName} · Lv.${level}` : '神秘小猫伙伴'}</strong>
              ${
                unlocked
                  ? `<button type="button" class="mini-link-btn" data-action="rename-cat" data-id="${cat.id}">✏️ 改名</button>`
                  : `<span class="entry-sub">未相遇</span>`
              }
            </div>
            <p class="entry-desc">${
              unlocked
                ? `${cat.breed} · ${cat.title}。${cat.bio}`
                : '在「升级树 → 猫咪伙伴」中点亮对应节点即可邀请加入猫咖。'
            }</p>
            ${
              unlocked
                ? `<div class="xp-bar-row">
                    <div class="xp-track"><div class="xp-fill" style="width:${xpPct}%"></div></div>
                    <span>${level >= 10 ? 'MAX' : `${xp}/${xpNeed}`}</span>
                  </div>
                  ${accStrip}
                  <div class="entry-foot">
                    <button type="button" class="secondary-btn" data-action="pet-cat" data-id="${cat.id}">摸摸头 💖</button>
                    <button
                      type="button"
                      class="secondary-btn"
                      data-action="feed-cat"
                      data-id="${cat.id}"
                      ${canFeed ? '' : 'disabled'}
                    >
                      ${level >= 10 ? '已满级 🌟' : `喂小鱼干 (${feedCost}💖)`}
                    </button>
                  </div>`
                : ''
            }
          </div>
        </article>
      `;
    }).join('');

    const unlockedRecipes = this.engine.getUnlockedRecipes().length;
    const recipesHtml = RECIPES.map((rec) => {
      const unlocked =
        rec.unlockUpgradeId === null || this.engine.hasUpgrade(rec.unlockUpgradeId);
      const price = this.engine.getRecipePrice(rec.id);
      return `
        <article class="entry-card ${unlocked ? '' : 'is-locked'}">
          <div class="detail-icon">${unlocked ? rec.icon : '❓'}</div>
          <div class="entry-main">
            <div class="entry-head">
              <strong>${unlocked ? rec.name : '待研发菜单'}</strong>
              <span class="pill-mini">${unlocked ? `${formatNum(price)} 🪙` : rec.tag}</span>
            </div>
            <p class="entry-desc">${
              unlocked ? rec.description : '升级「手艺烘焙」分支即可解锁这份人气配方。'
            }</p>
          </div>
        </article>
      `;
    }).join('');

    const collectedCount = this.engine.state.collectedPostcards.length;
    const postcardsHtml = POSTCARDS.map((pc) => {
      const has = this.engine.state.collectedPostcards.includes(pc.id);
      return `
        <article class="postcard-item ${has ? '' : 'is-locked'}">
          <div class="postcard-banner" style="background:linear-gradient(135deg, ${pc.palette[0]}, ${pc.palette[1]});">
            <span>${has ? pc.icon : '✉️'}</span>
            <strong>${has ? pc.title : '未寄达的林间来信'}</strong>
            <small>${has ? `来自 ${pc.sender}` : '接待林间贵宾解锁'}</small>
          </div>
          ${has ? `<p class="postcard-msg">“${pc.message}”</p>` : ''}
        </article>
      `;
    }).join('');

    const catBonusPct = Math.round((this.engine.getCatBonusMultiplier() - 1) * 100);
    const uniqueFish = this.engine.getUniqueFishCount();
    const fishBonusPct = (uniqueFish * 1.5).toFixed(1).replace(/\.0$/, '');
    const freshwaterFish = FISH_DEFS.filter((f) => f.water === 'freshwater');
    const saltwaterFish = FISH_DEFS.filter((f) => f.water === 'saltwater');
    const freshUnlocked = freshwaterFish.filter((f) => (this.engine.state.fishCaught[f.id] ?? 0) > 0).length;
    const saltUnlocked = saltwaterFish.filter((f) => (this.engine.state.fishCaught[f.id] ?? 0) > 0).length;
    const stockCount = this.engine.state.fishStock;
    const stockValue = stockCount * this.engine.getFishMarketStockPrice();

    const renderFishCard = (f: (typeof FISH_DEFS)[number]) => {
      const count = this.engine.state.fishCaught[f.id] ?? 0;
      const caught = count > 0;
      const bestKg = this.engine.state.fishRecords?.[f.id] ?? 0;
      const rarityCls =
        f.rarity === '传说' ? 'is-legend' : f.rarity === '稀有' ? 'is-rare' : 'is-common';
      const sellHint = Math.round(f.coinReward * this.engine.getFishPriceMultiplier(f.water));
      const lockHint =
        f.water === 'saltwater'
          ? '向南前往碧蓝海岸「海钓灯塔栈桥」抛竿即可解锁！'
          : '前往东岸「荷塘垂钓小栈」按 E 抛竿即可解锁！';
      return `
        <article class="entry-card ${caught ? '' : 'is-locked'}">
          <div class="detail-icon" style="background:${caught ? `${f.color}26` : ''};">${
            caught ? f.icon : '❓'
          }</div>
          <div class="entry-main">
            <div class="entry-head">
              <strong>${caught ? f.name : f.water === 'saltwater' ? '未钓获的咸水海鱼' : '未钓获的淡水鱼儿'}</strong>
              <span class="rarity-pill ${rarityCls}">${f.rarity}${caught ? ` ×${count}${bestKg > 0 ? ` · 🏆${bestKg}kg` : ''} · ${sellHint}🪙` : ''}</span>
            </div>
            <p class="entry-desc">${caught ? f.lore : lockHint}</p>
          </div>
        </article>
      `;
    };

    const fishMarketHtml = `
      <div class="fish-market-bar">
        <div>
          <strong>⛵ 渔市收购站 · 鲜鱼库存 ${stockCount} 尾 · ⚡ 渔力 ${this.engine.getFishingPower()}</strong>
          <small>每解锁 1 种鱼全店永久 +1.5%（共 ${uniqueFish}/${FISH_DEFS.length} · +${fishBonusPct}%）· 最高连竿 ${this.engine.state.maxFishingStreak ?? 0}</small>
        </div>
        <button
          type="button"
          class="primary-btn"
          data-action="sell-fish-stock"
          ${stockCount > 0 ? '' : 'disabled'}
        >
          ${stockCount > 0 ? `卖出 +${formatNum(stockValue)} 🪙` : '暂无库存'}
        </button>
      </div>
    `;

    return `
      <h2 class="section-heading">猫咪员工与换装 <small>${unlockedCats}/${CATS.length} · 羁绊加成 +${catBonusPct}%</small></h2>
      <div class="card-stack">${catsHtml}</div>
      <h2 class="section-heading">垂钓图鉴与渔市 <small>${uniqueFish}/${FISH_DEFS.length} · 永久营业 +${fishBonusPct}%</small></h2>
      ${fishMarketHtml}
      <h2 class="section-heading">🏞️ 淡水鱼图鉴 · 荷塘溪流 <small>${freshUnlocked}/${freshwaterFish.length}</small></h2>
      <div class="card-stack">${freshwaterFish.map(renderFishCard).join('')}</div>
      <h2 class="section-heading">🌊 咸水海鱼图鉴 · 碧蓝海岸 <small>${saltUnlocked}/${saltwaterFish.length}</small></h2>
      <div class="card-stack">${saltwaterFish.map(renderFishCard).join('')}</div>
      <h2 class="section-heading">林间明信片墙 <small>${collectedCount} / ${POSTCARDS.length}</small></h2>
      <div class="card-stack">${postcardsHtml}</div>
      <h2 class="section-heading">森间饮品与甜点 <small>${unlockedRecipes} / ${RECIPES.length}</small></h2>
      <div class="card-stack">${recipesHtml}</div>
    `;
  }

  private buildKitchenHtml(): string {
    const s = this.engine.state;
    const activeSp =
      s.specialBuffRemaining > 0 && s.specialBuffId
        ? SPECIAL_BREWS.find((b) => b.id === s.specialBuffId)
        : null;

    const activeBanner = activeSp
      ? `<div class="active-buff-banner">
          <span>${activeSp.icon} 正在供应：${activeSp.name}</span>
          <span>剩余 ${Math.ceil(s.specialBuffRemaining)}s</span>
        </div>`
      : '';

    const pantryChips = [
      ...FORAGE_LIST.map(
        (f) => `
          <div class="pantry-chip" title="${f.name}：${f.description}">
            <span>${f.icon}</span>
            <strong>${s.inventory[f.id] ?? 0}</strong>
            <small>${f.name.slice(-3)}</small>
          </div>
        `,
      ),
      `
        <div class="pantry-chip" title="东岸荷塘栈桥垂钓获得的鲜鱼库存">
          <span>🐟</span>
          <strong>${s.fishStock}</strong>
          <small>荷塘鲜鱼</small>
        </div>
      `,
    ].join('');

    const brewsHtml = SPECIAL_BREWS.map((b) => {
      const canCraft = this.engine.canCraftSpecial(b.id);
      const costParts: string[] = [];
      for (const [k, need] of Object.entries(b.ingredients) as Array<[ForageKind, number]>) {
        const def = FORAGE_DEFS[k];
        const have = s.inventory[k] ?? 0;
        costParts.push(`${def.icon}${have}/${need}`);
      }
      if (b.fishCost > 0) {
        costParts.push(`🐟${s.fishStock}/${b.fishCost}`);
      }

      return `
        <article class="entry-card ${canCraft ? 'is-ready' : ''}">
          <div class="detail-icon">${b.icon}</div>
          <div class="entry-main">
            <div class="entry-head">
              <strong>${b.name}</strong>
              <span class="pill-mini">${costParts.join(' · ')}</span>
            </div>
            <span class="effect-tag">${b.buffLabel}</span>
            <p class="entry-desc">${b.description}</p>
            <div class="entry-foot">
              <button
                type="button"
                class="primary-btn full-width"
                data-action="craft-special"
                data-id="${b.id}"
                ${canCraft ? '' : 'disabled'}
              >
                ${canCraft ? `🍳 立即烹制「${b.name}」` : '食材不足（去山谷探索采集 / 栈桥垂钓）'}
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');

    return `
      ${activeBanner}
      <h2 class="section-heading">山谷野味食材篮 <small>已采集 ${s.totalForaged} 次 · 垂钓 ${s.totalFishCaught} 条</small></h2>
      <div class="pantry-grid">${pantryChips}</div>
      <h2 class="section-heading">今日招牌特调厨房 <small>已烹制 ${s.totalSpecialsBrewed} 份</small></h2>
      <div class="card-stack">${brewsHtml}</div>
    `;
  }

  private buildGoalsHtml(): string {
    const questsHtml = this.engine.state.activeQuests
      .map((q) => {
        const ready = q.progress >= q.target;
        const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
        return `
          <article class="entry-card ${ready ? 'is-ready' : ''}">
            <div class="detail-icon">${q.icon}</div>
            <div class="entry-main">
              <div class="entry-head">
                <strong>${q.title}</strong>
                <span class="entry-sub">${q.progress}/${q.target}</span>
              </div>
              <div class="xp-bar-row">
                <div class="xp-track"><div class="xp-fill" style="width:${pct}%"></div></div>
              </div>
              <div class="entry-foot">
                <span class="pill-mini">奖励：+${q.rewardCoins} 🪙 · +${q.rewardHearts} 💖</span>
                ${
                  ready
                    ? `<button type="button" class="primary-btn" data-action="claim-quest" data-uid="${q.uid}">领取</button>`
                    : ''
                }
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    const doneCount = this.engine.state.claimedAchievements.length;
    const listHtml = ACHIEVEMENTS.map((ach) => {
      const claimed = this.engine.state.claimedAchievements.includes(ach.id);
      const ready = !claimed && ach.check(this.engine.state);
      return `
        <article class="entry-card ${ready ? 'is-ready' : claimed ? '' : 'is-locked'}">
          <div class="detail-icon">${ach.icon}</div>
          <div class="entry-main">
            <div class="entry-head">
              <strong>${ach.name}</strong>
              <span class="entry-sub">${claimed ? '已领取 ✓' : ready ? '可领取！' : '进行中'}</span>
            </div>
            <p class="entry-desc">${ach.description}</p>
            <div class="entry-foot">
              <span class="pill-mini">奖励：+${ach.rewardCoins} 🪙 · +${ach.rewardHearts} 💖</span>
              ${
                ready
                  ? `<button type="button" class="primary-btn" data-action="claim-achievement" data-id="${ach.id}">领取奖励</button>`
                  : ''
              }
            </div>
          </div>
        </article>
      `;
    }).join('');

    return `
      <h2 class="section-heading">今日小委托 <small>已完成 ${this.engine.state.questsCompleted} 份</small></h2>
      <div class="card-stack">${questsHtml}</div>
      <h2 class="section-heading">林间经营里程碑 <small>${doneCount} / ${ACHIEVEMENTS.length}</small></h2>
      <div class="card-stack">${listHtml}</div>
    `;
  }

  private buildSaveHtml(): string {
    const st = this.engine.state.stats;
    return `
      <h2 class="section-heading">经营统计手账</h2>
      <div class="stats-grid">
        <div class="stat-tile">
          <span>累计营业额</span>
          <strong>${formatNum(st.totalCoinsEarned)} 🪙</strong>
        </div>
        <div class="stat-tile">
          <span>累计治愈心意</span>
          <strong>${formatNum(st.totalHeartsEarned)} 💖</strong>
        </div>
        <div class="stat-tile">
          <span>招待访客数</span>
          <strong>${st.totalServed} 位</strong>
        </div>
        <div class="stat-tile">
          <span>林间奇遇贵宾</span>
          <strong>${st.totalSpecialGuests} 次</strong>
        </div>
        <div class="stat-tile">
          <span>山谷探索采集</span>
          <strong>${this.engine.state.totalForaged} 份</strong>
        </div>
        <div class="stat-tile">
          <span>溪海垂钓收获</span>
          <strong>${this.engine.state.totalFishCaught} 条</strong>
        </div>
        <div class="stat-tile">
          <span>靶场狙击命中</span>
          <strong>${this.engine.state.totalTargetsHit} 次</strong>
        </div>
      </div>

      <section class="save-box">
        <h3>🎯 镜头与瞄准灵敏度</h3>
        <p>同时作用于第一人称视角拖拽、4× 狙击倍镜微调与第三人称旋转速度（已开启平滑阻尼防抖）。</p>
        <div class="sens-slider-row">
          <span class="sens-end-label">柔和</span>
          <input
            id="sens-slider"
            type="range"
            class="sens-slider"
            min="0.3"
            max="2.0"
            step="0.05"
            value="${this.engine.state.settings.lookSensitivity.toFixed(2)}"
            aria-label="视角灵敏度"
          />
          <strong id="sens-slider-val" class="sens-readout">${this.engine.state.settings.lookSensitivity.toFixed(2)}×</strong>
        </div>
        <div class="btn-row" style="margin-top:8px;">
          <button type="button" class="secondary-btn ${Math.abs(this.engine.state.settings.lookSensitivity - 0.6) < 0.04 ? 'is-active' : ''}" data-action="set-sensitivity" data-val="0.6">柔和 0.6×</button>
          <button type="button" class="secondary-btn ${Math.abs(this.engine.state.settings.lookSensitivity - 1.0) < 0.04 ? 'is-active' : ''}" data-action="set-sensitivity" data-val="1.0">标准 1.0×</button>
          <button type="button" class="secondary-btn ${Math.abs(this.engine.state.settings.lookSensitivity - 1.5) < 0.04 ? 'is-active' : ''}" data-action="set-sensitivity" data-val="1.5">敏捷 1.5×</button>
          <button type="button" class="secondary-btn ${this.engine.state.settings.invertLookY ? 'is-active' : ''}" data-action="toggle-invert-y">
            ${this.engine.state.settings.invertLookY ? '↕️ 垂直反转：开' : '↕️ 垂直反转：关'}
          </button>
        </div>
      </section>

      <section class="save-box">
        <h3>💾 本地自动存档</h3>
        <p>每 10 秒以及每次解锁升级都会自动保存到当前浏览器，关闭页面后再回来也会自动结算猫咪看店的离线收益。</p>
        <div class="btn-row">
          <button type="button" class="primary-btn" data-action="manual-save">立即保存</button>
          <button type="button" class="secondary-btn" data-action="export-save">导出并复制存档码</button>
        </div>
      </section>

      <section class="save-box">
        <h3>📦 存档码导出 / 导入</h3>
        <p>粘贴此前导出的存档码即可恢复全部进度（完全兼容旧版存档）。</p>
        <textarea id="save-code-box" class="save-textarea" placeholder="点击上方导出存档码，或在此粘贴存档码后点击导入…"></textarea>
        <div class="btn-row">
          <button type="button" class="secondary-btn" data-action="import-save">导入存档</button>
          <button type="button" class="secondary-btn danger-btn" data-action="reset-save">
            ${this.confirmResetArmed ? '再次点击确认清空重来' : '重置存档'}
          </button>
        </div>
      </section>
    `;
  }
}
