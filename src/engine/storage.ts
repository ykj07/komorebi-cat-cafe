import type { GameSaveState, PlotState } from '../types.ts';

export const SAVE_STORAGE_KEY = 'komorebi_cat_cafe_save_v1';
export const SAVE_VERSION = 1;

export function createDefaultPlots(): PlotState[] {
  return [
    { index: 0, crop: 'coffee', progress: 0.72, unlocked: true, waterBoost: 0 },
    { index: 1, crop: 'berry', progress: 0.45, unlocked: true, waterBoost: 0 },
    { index: 2, crop: 'matcha', progress: 0, unlocked: false, waterBoost: 0 },
    { index: 3, crop: 'honey', progress: 0, unlocked: false, waterBoost: 0 },
  ];
}

export function createInitialSaveState(): GameSaveState {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    coins: 20,
    hearts: 5,
    dayCount: 1,
    timeOfDay: 0.24, // Bright warm late morning on first load
    cozyMeter: 25,
    cozyRushRemaining: 0,
    purchasedUpgrades: [],
    claimedAchievements: [],
    catPetCounts: { mochi: 0 },
    plots: createDefaultPlots(),
    stats: {
      totalCoinsEarned: 20,
      totalHeartsEarned: 5,
      totalServed: 0,
      totalHarvests: 0,
      totalPets: 0,
      totalFirefliesCaught: 0,
      totalBrewClicks: 0,
      playTimeSeconds: 0,
    },
    settings: {
      sfxEnabled: true,
      bgmEnabled: false,
      lockedPhase: 'auto',
    },
  };
}

export function sanitizeSaveState(raw: unknown): GameSaveState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<GameSaveState>;
  if (typeof data.coins !== 'number' || Number.isNaN(data.coins)) return null;

  const base = createInitialSaveState();
  const plots = Array.isArray(data.plots) && data.plots.length === 4
    ? data.plots.map((p, idx) => ({
        index: idx,
        crop: base.plots[idx].crop,
        progress: typeof p?.progress === 'number' ? Math.max(0, Math.min(1, p.progress)) : 0,
        unlocked: Boolean(p?.unlocked),
        waterBoost: typeof p?.waterBoost === 'number' ? Math.max(0, p.waterBoost) : 0,
      }))
    : base.plots;

  // Ensure starter plots stay unlocked
  plots[0].unlocked = true;
  plots[1].unlocked = true;

  return {
    version: SAVE_VERSION,
    savedAt: typeof data.savedAt === 'number' ? data.savedAt : Date.now(),
    coins: Math.max(0, data.coins),
    hearts: typeof data.hearts === 'number' && !Number.isNaN(data.hearts) ? Math.max(0, data.hearts) : base.hearts,
    dayCount: typeof data.dayCount === 'number' ? Math.max(1, Math.floor(data.dayCount)) : 1,
    timeOfDay:
      typeof data.timeOfDay === 'number' ? ((data.timeOfDay % 1) + 1) % 1 : base.timeOfDay,
    cozyMeter:
      typeof data.cozyMeter === 'number' ? Math.max(0, Math.min(100, data.cozyMeter)) : 0,
    cozyRushRemaining:
      typeof data.cozyRushRemaining === 'number' ? Math.max(0, data.cozyRushRemaining) : 0,
    purchasedUpgrades: Array.isArray(data.purchasedUpgrades)
      ? data.purchasedUpgrades.filter((x): x is string => typeof x === 'string')
      : [],
    claimedAchievements: Array.isArray(data.claimedAchievements)
      ? data.claimedAchievements.filter((x): x is string => typeof x === 'string')
      : [],
    catPetCounts:
      data.catPetCounts && typeof data.catPetCounts === 'object'
        ? { ...base.catPetCounts, ...data.catPetCounts }
        : base.catPetCounts,
    plots,
    stats: {
      ...base.stats,
      ...(data.stats && typeof data.stats === 'object' ? data.stats : {}),
    },
    settings: {
      ...base.settings,
      ...(data.settings && typeof data.settings === 'object' ? data.settings : {}),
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
