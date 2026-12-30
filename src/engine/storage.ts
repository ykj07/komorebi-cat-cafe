import { createQuest } from '../data/extras.ts';
import type { CatAccessoryId, GameSaveState, PlotState, WeatherType } from '../types.ts';

export const SAVE_STORAGE_KEY = 'komorebi_cat_cafe_save_v1';
export const SAVE_VERSION = 2;

const VALID_WEATHERS: WeatherType[] = ['sunny', 'rainy', 'blossom', 'snowy'];

export function createDefaultPlots(): PlotState[] {
  return [
    { index: 0, crop: 'coffee', progress: 0.72, unlocked: true, waterBoost: 0 },
    { index: 1, crop: 'berry', progress: 0.45, unlocked: true, waterBoost: 0 },
    { index: 2, crop: 'matcha', progress: 0, unlocked: false, waterBoost: 0 },
    { index: 3, crop: 'honey', progress: 0, unlocked: false, waterBoost: 0 },
  ];
}

export function createStarterQuests() {
  const q1 = createQuest(101, 0, []);
  const q2 = createQuest(102, 0, [q1.kind]);
  const q3 = createQuest(103, 0, [q1.kind, q2.kind]);
  return [q1, q2, q3];
}

export function createInitialSaveState(): GameSaveState {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    coins: 20,
    hearts: 6,
    dayCount: 1,
    timeOfDay: 0.24,
    weather: 'sunny',
    weatherTimer: 95,
    cozyMeter: 25,
    cozyRushRemaining: 0,
    criticRushRemaining: 0,
    purchasedUpgrades: [],
    claimedAchievements: [],
    unlockedAccessories: ['none', 'leaf'],
    catAccessories: { mochi: 'leaf' },
    catCustomNames: {},
    catLevels: { mochi: 1 },
    catXp: { mochi: 0 },
    catPetCounts: { mochi: 0 },
    collectedPostcards: [],
    activeQuests: createStarterQuests(),
    questsCompleted: 0,
    plots: createDefaultPlots(),
    inventory: {
      truffle: 1,
      blueberry: 1,
      honeycomb: 0,
      pinecone: 0,
    },
    fishStock: 0,
    fishCaught: {},
    fishRecords: {},
    fishingStreak: 0,
    maxFishingStreak: 0,
    totalFishCaught: 0,
    totalForaged: 0,
    totalSpecialsBrewed: 0,
    totalTargetsHit: 0,
    totalTargetsDestroyed: 0,
    unlockedEquipment: ['sniper', 'rifle', 'pistol'],
    equipmentLevels: { sniper: 1, rifle: 1, pistol: 1 },
    ownedKnives: ['tactical'],
    ownedKnifeSkins: ['steel'],
    equippedKnife: 'tactical',
    equippedKnifeSkin: 'steel',
    playerLevel: 1,
    playerXp: 0,
    syncGunSkin: true,
    specialBuffId: null,
    specialBuffRemaining: 0,
    stats: {
      totalCoinsEarned: 20,
      totalHeartsEarned: 6,
      totalServed: 0,
      totalHarvests: 0,
      totalPets: 0,
      totalFirefliesCaught: 0,
      totalBrewClicks: 0,
      totalSpecialGuests: 0,
      totalPhotosTaken: 0,
      playTimeSeconds: 0,
    },
    settings: {
      sfxEnabled: true,
      bgmEnabled: false,
      rainAudioEnabled: true,
      lockedPhase: 'auto',
      lockedWeather: 'auto',
      lookSensitivity: 1.0,
      invertLookY: false,
    },
  };
}

export function sanitizeSaveState(raw: unknown): GameSaveState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<GameSaveState>;
  if (typeof data.coins !== 'number' || Number.isNaN(data.coins)) return null;

  const base = createInitialSaveState();
  const plots =
    Array.isArray(data.plots) && data.plots.length === 4
      ? data.plots.map((p, idx) => ({
          index: idx,
          crop: base.plots[idx].crop,
          progress: typeof p?.progress === 'number' ? Math.max(0, Math.min(1, p.progress)) : 0,
          unlocked: Boolean(p?.unlocked),
          waterBoost: typeof p?.waterBoost === 'number' ? Math.max(0, p.waterBoost) : 0,
        }))
      : base.plots;

  plots[0].unlocked = true;
  plots[1].unlocked = true;

  const unlockedAcc = Array.isArray(data.unlockedAccessories)
    ? Array.from(new Set<CatAccessoryId>(['none', 'leaf', ...data.unlockedAccessories]))
    : base.unlockedAccessories;

  const weather: WeatherType =
    data.weather && VALID_WEATHERS.includes(data.weather) ? data.weather : 'sunny';

  const activeQuests =
    Array.isArray(data.activeQuests) && data.activeQuests.length > 0
      ? data.activeQuests.slice(0, 3)
      : base.activeQuests;

  return {
    version: SAVE_VERSION,
    savedAt: typeof data.savedAt === 'number' ? data.savedAt : Date.now(),
    coins: Math.max(0, data.coins),
    hearts:
      typeof data.hearts === 'number' && !Number.isNaN(data.hearts)
        ? Math.max(0, data.hearts)
        : base.hearts,
    dayCount: typeof data.dayCount === 'number' ? Math.max(1, Math.floor(data.dayCount)) : 1,
    timeOfDay:
      typeof data.timeOfDay === 'number' ? ((data.timeOfDay % 1) + 1) % 1 : base.timeOfDay,
    weather,
    weatherTimer:
      typeof data.weatherTimer === 'number' ? Math.max(15, data.weatherTimer) : base.weatherTimer,
    cozyMeter:
      typeof data.cozyMeter === 'number' ? Math.max(0, Math.min(100, data.cozyMeter)) : 0,
    cozyRushRemaining:
      typeof data.cozyRushRemaining === 'number' ? Math.max(0, data.cozyRushRemaining) : 0,
    criticRushRemaining:
      typeof data.criticRushRemaining === 'number' ? Math.max(0, data.criticRushRemaining) : 0,
    purchasedUpgrades: Array.isArray(data.purchasedUpgrades)
      ? data.purchasedUpgrades.filter((x): x is string => typeof x === 'string')
      : [],
    claimedAchievements: Array.isArray(data.claimedAchievements)
      ? data.claimedAchievements.filter((x): x is string => typeof x === 'string')
      : [],
    unlockedAccessories: unlockedAcc,
    catAccessories:
      data.catAccessories && typeof data.catAccessories === 'object'
        ? { ...base.catAccessories, ...data.catAccessories }
        : base.catAccessories,
    catCustomNames:
      data.catCustomNames && typeof data.catCustomNames === 'object'
        ? { ...data.catCustomNames }
        : {},
    catLevels:
      data.catLevels && typeof data.catLevels === 'object'
        ? { ...base.catLevels, ...data.catLevels }
        : base.catLevels,
    catXp:
      data.catXp && typeof data.catXp === 'object'
        ? { ...base.catXp, ...data.catXp }
        : base.catXp,
    catPetCounts:
      data.catPetCounts && typeof data.catPetCounts === 'object'
        ? { ...base.catPetCounts, ...data.catPetCounts }
        : base.catPetCounts,
    collectedPostcards: Array.isArray(data.collectedPostcards)
      ? data.collectedPostcards.filter((x): x is string => typeof x === 'string')
      : [],
    activeQuests,
    questsCompleted:
      typeof data.questsCompleted === 'number' ? Math.max(0, Math.floor(data.questsCompleted)) : 0,
    plots,
    inventory:
      data.inventory && typeof data.inventory === 'object'
        ? {
            truffle: Math.max(0, Math.floor(Number(data.inventory.truffle ?? 0))),
            blueberry: Math.max(0, Math.floor(Number(data.inventory.blueberry ?? 0))),
            honeycomb: Math.max(0, Math.floor(Number(data.inventory.honeycomb ?? 0))),
            pinecone: Math.max(0, Math.floor(Number(data.inventory.pinecone ?? 0))),
          }
        : base.inventory,
    fishStock:
      typeof data.fishStock === 'number' ? Math.max(0, Math.floor(data.fishStock)) : 0,
    fishCaught:
      data.fishCaught && typeof data.fishCaught === 'object'
        ? { ...data.fishCaught }
        : {},
    fishRecords:
      data.fishRecords && typeof data.fishRecords === 'object'
        ? { ...data.fishRecords }
        : {},
    fishingStreak:
      typeof data.fishingStreak === 'number' ? Math.max(0, Math.floor(data.fishingStreak)) : 0,
    maxFishingStreak:
      typeof data.maxFishingStreak === 'number' ? Math.max(0, Math.floor(data.maxFishingStreak)) : 0,
    totalFishCaught:
      typeof data.totalFishCaught === 'number' ? Math.max(0, Math.floor(data.totalFishCaught)) : 0,
    totalForaged:
      typeof data.totalForaged === 'number' ? Math.max(0, Math.floor(data.totalForaged)) : 0,
    totalSpecialsBrewed:
      typeof data.totalSpecialsBrewed === 'number'
        ? Math.max(0, Math.floor(data.totalSpecialsBrewed))
        : 0,
    totalTargetsHit:
      typeof data.totalTargetsHit === 'number'
        ? Math.max(0, Math.floor(data.totalTargetsHit))
        : 0,
    totalTargetsDestroyed:
      typeof data.totalTargetsDestroyed === 'number'
        ? Math.max(0, Math.floor(data.totalTargetsDestroyed))
        : 0,
    unlockedEquipment: Array.isArray(data.unlockedEquipment)
      ? Array.from(new Set([...base.unlockedEquipment, ...data.unlockedEquipment]))
      : [...base.unlockedEquipment],
    equipmentLevels:
      data.equipmentLevels && typeof data.equipmentLevels === 'object'
        ? { ...base.equipmentLevels, ...data.equipmentLevels }
        : { ...base.equipmentLevels },
    ownedKnives: Array.isArray(data.ownedKnives)
      ? Array.from(new Set([...base.ownedKnives, ...data.ownedKnives]))
      : [...base.ownedKnives],
    ownedKnifeSkins: Array.isArray(data.ownedKnifeSkins)
      ? Array.from(new Set([...base.ownedKnifeSkins, ...data.ownedKnifeSkins]))
      : [...base.ownedKnifeSkins],
    equippedKnife:
      typeof data.equippedKnife === 'string'
        ? (data.equippedKnife as GameSaveState['equippedKnife'])
        : base.equippedKnife,
    equippedKnifeSkin:
      typeof data.equippedKnifeSkin === 'string'
        ? (data.equippedKnifeSkin as GameSaveState['equippedKnifeSkin'])
        : base.equippedKnifeSkin,
    playerLevel:
      typeof data.playerLevel === 'number' && data.playerLevel >= 1
        ? Math.floor(data.playerLevel)
        : 1,
    playerXp:
      typeof data.playerXp === 'number' && data.playerXp >= 0
        ? Math.floor(data.playerXp)
        : 0,
    syncGunSkin: typeof data.syncGunSkin === 'boolean' ? data.syncGunSkin : true,
    specialBuffId:
      typeof data.specialBuffId === 'string'
        ? (data.specialBuffId as GameSaveState['specialBuffId'])
        : null,
    specialBuffRemaining:
      typeof data.specialBuffRemaining === 'number'
        ? Math.max(0, data.specialBuffRemaining)
        : 0,
    stats: {
      ...base.stats,
      ...(data.stats && typeof data.stats === 'object' ? data.stats : {}),
    },
    settings: {
      ...base.settings,
      ...(data.settings && typeof data.settings === 'object' ? data.settings : {}),
      lookSensitivity:
        data.settings && typeof data.settings.lookSensitivity === 'number' && !Number.isNaN(data.settings.lookSensitivity)
          ? Math.max(0.3, Math.min(2.0, Math.round(data.settings.lookSensitivity * 20) / 20))
          : 1.0,
      invertLookY: Boolean(data.settings?.invertLookY),
    },
  };
}

export function loadSaveFromStorage(): GameSaveState | null {
  try {
    const str = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!str) return null;
    const parsed: unknown = JSON.parse(str);
    return sanitizeSaveState(parsed);
  } catch {
    return null;
  }
}

export function persistSaveToStorage(state: GameSaveState): void {
  try {
    const payload: GameSaveState = {
      ...state,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode failures gracefully
  }
}

export function clearSaveStorage(): void {
  try {
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function exportSaveCode(state: GameSaveState): string {
  const payload = JSON.stringify({ ...state, savedAt: Date.now() });
  return btoa(unescape(encodeURIComponent(payload)));
}

export function importSaveCode(code: string): GameSaveState | null {
  try {
    const trimmed = code.trim();
    const json = trimmed.startsWith('{')
      ? trimmed
      : decodeURIComponent(escape(atob(trimmed)));
    const parsed: unknown = JSON.parse(json);
    return sanitizeSaveState(parsed);
  } catch {
    return null;
  }
}
