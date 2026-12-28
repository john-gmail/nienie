import { Platform } from '../platform/doubridge';
import { BASE_GEL_CATALOG, getTodayKey } from './catalog';
import type { PityState } from './rules';

export interface PersistentProfile {
  bestScore: number;
  totalRuns: number;
  collectedGelIds: string[];
  unlockedAchievements: string[];
  foundHidden: boolean;
  equippedGelId: string;
  muted: boolean;
  pity: PityState;
  lastPlayedDate: string;
}

const STORAGE_KEY = 'profile';

export function createDefaultProfile(): PersistentProfile {
  return {
    bestScore: 0,
    totalRuns: 0,
    collectedGelIds: [BASE_GEL_CATALOG[0].id],
    unlockedAchievements: [],
    foundHidden: false,
    equippedGelId: BASE_GEL_CATALOG[0].id,
    muted: false,
    pity: {
      totalRuns: 0,
      firstRunJackpotTriggered: false,
      pullsInRun: 0,
      pullsSinceRare: 0,
      pullsSinceLegendary: 0,
    },
    lastPlayedDate: getTodayKey(),
  };
}

export function loadProfile(): PersistentProfile {
  const def = createDefaultProfile();
  const saved = Platform.storage.get<Partial<PersistentProfile>>(STORAGE_KEY, {});
  const collected = Array.isArray(saved.collectedGelIds)
    ? Array.from(new Set([BASE_GEL_CATALOG[0].id, ...saved.collectedGelIds]))
    : def.collectedGelIds;

  return {
    bestScore: typeof saved.bestScore === 'number' && saved.bestScore >= 0 ? saved.bestScore : 0,
    totalRuns: typeof saved.totalRuns === 'number' && saved.totalRuns >= 0 ? saved.totalRuns : 0,
    collectedGelIds: collected,
    unlockedAchievements: Array.isArray(saved.unlockedAchievements) ? saved.unlockedAchievements : [],
    foundHidden: Boolean(saved.foundHidden),
    equippedGelId:
      typeof saved.equippedGelId === 'string' && collected.includes(saved.equippedGelId)
        ? saved.equippedGelId
        : BASE_GEL_CATALOG[0].id,
    muted: Boolean(saved.muted),
    pity: {
      totalRuns: typeof saved.totalRuns === 'number' ? saved.totalRuns : 0,
      firstRunJackpotTriggered: Boolean(saved.pity?.firstRunJackpotTriggered),
      pullsInRun: 0,
      pullsSinceRare: typeof saved.pity?.pullsSinceRare === 'number' ? saved.pity.pullsSinceRare : 0,
      pullsSinceLegendary:
        typeof saved.pity?.pullsSinceLegendary === 'number' ? saved.pity.pullsSinceLegendary : 0,
    },
    lastPlayedDate: getTodayKey(),
  };
}

export function saveProfile(profile: PersistentProfile): void {
  Platform.storage.set(STORAGE_KEY, profile);
}
