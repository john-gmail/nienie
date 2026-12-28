/**
 * Pure, deterministic core game rules for Nebula Gel (星云捏捏).
 * Decoupled from DOM/Canvas so every mechanic is unit-tested via node:test.
 */

import { ACHIEVEMENTS, BASE_GEL_CATALOG, getDailyGel, HIDDEN_GEL, type GelVariant } from './catalog';

export const ROUND_DURATION_SEC = 30.0;
export const REVIVE_BONUS_SEC = 3.0;
export const FEVER_COMBO_THRESHOLD = 10;
export const MIN_DRAG_TRIGGER_PX = 18; // Pure tap (<18px) earns 0 points
export const CHAIN_COOLDOWN_SEC = 6.0;
export const GREED_TRIGGER_ELAPSED_SEC = 13.5; // Around 16.5s left
export const GREED_RISK_DURATION_SEC = 6.5;

/**
 * Fixed, transparent probabilities (reported in delivery notes):
 * - Hidden Easter Egg: 0.5% (0.005)
 * - Legendary: 3.0% base (pity ramps +4%/pull after 15 misses, guaranteed by pull 24)
 * - Rare: 14.0% base (pity ramps +8%/pull after 5 misses, guaranteed by pull 10)
 * - Common: remaining (~82.5% base)
 * - Crit (2x multiplier on any pull): 12.0% (0.12)
 */
export const PROBABILITIES = {
  hidden: 0.005,
  legendaryBase: 0.03,
  rareBase: 0.14,
  crit: 0.12,
  dailyInRareOrAbove: 0.25,
} as const;

export const PITY_CONFIG = {
  rareSoftStart: 5,
  rareStep: 0.08,
  rareHardCap: 10,
  legendarySoftStart: 15,
  legendaryStep: 0.04,
  legendaryHardCap: 24,
  firstRunGuaranteedPull: 6,
} as const;

export type RewardTier = 'common' | 'rare' | 'legendary' | 'hidden';

export interface PityState {
  totalRuns: number;
  firstRunJackpotTriggered: boolean;
  pullsInRun: number;
  pullsSinceRare: number;
  pullsSinceLegendary: number;
}

export interface RewardRollResult {
  tier: RewardTier;
  isCrit: boolean;
  isFirstRunGuarantee: boolean;
  isPityTriggered: boolean;
  unlockedGel: GelVariant | null;
  nextPity: PityState;
}

export function rollReward(
  pity: PityState,
  dateKey: string,
  rng: () => number = Math.random
): RewardRollResult {
  const pullsInRun = pity.pullsInRun + 1;
  const pullsSinceRare = pity.pullsSinceRare + 1;
  const pullsSinceLegendary = pity.pullsSinceLegendary + 1;

  const isCrit = rng() < PROBABILITIES.crit;

  // 1. First-run guaranteed jackpot (首局必爆)
  if (
    pity.totalRuns === 0 &&
    !pity.firstRunJackpotTriggered &&
    pullsInRun >= PITY_CONFIG.firstRunGuaranteedPull
  ) {
    const legendaryPool = BASE_GEL_CATALOG.filter((g) => g.rarity === 'legendary');
    const picked = legendaryPool[Math.floor(rng() * legendaryPool.length) % legendaryPool.length];
    return {
      tier: 'legendary',
      isCrit,
      isFirstRunGuarantee: true,
      isPityTriggered: false,
      unlockedGel: picked,
      nextPity: {
        ...pity,
        firstRunJackpotTriggered: true,
        pullsInRun,
        pullsSinceRare: 0,
        pullsSinceLegendary: 0,
      },
    };
  }

  // 2. Hidden Easter Egg (极低概率隐藏彩蛋 0.5%)
  const rTier = rng();
  if (rTier < PROBABILITIES.hidden) {
    return {
      tier: 'hidden',
      isCrit: true, // Hidden always feels monumental
      isFirstRunGuarantee: false,
      isPityTriggered: false,
      unlockedGel: HIDDEN_GEL,
      nextPity: {
        ...pity,
        pullsInRun,
        pullsSinceRare: 0,
        pullsSinceLegendary: 0,
      },
    };
  }

  // 3. Legendary with progressive pity
  const legBonus =
    pullsSinceLegendary > PITY_CONFIG.legendarySoftStart
      ? (pullsSinceLegendary - PITY_CONFIG.legendarySoftStart) * PITY_CONFIG.legendaryStep
      : 0;
  const legChance =
    pullsSinceLegendary >= PITY_CONFIG.legendaryHardCap
      ? 1.0
      : Math.min(1.0, PROBABILITIES.legendaryBase + legBonus);

  if (rTier < PROBABILITIES.hidden + legChance) {
    const useDaily = rng() < PROBABILITIES.dailyInRareOrAbove;
    const legendaryPool = BASE_GEL_CATALOG.filter((g) => g.rarity === 'legendary');
    const unlockedGel = useDaily
      ? getDailyGel(dateKey)
      : legendaryPool[Math.floor(rng() * legendaryPool.length) % legendaryPool.length];
    return {
      tier: 'legendary',
      isCrit,
      isFirstRunGuarantee: false,
      isPityTriggered: pullsSinceLegendary > PITY_CONFIG.legendarySoftStart,
      unlockedGel,
      nextPity: {
        ...pity,
        pullsInRun,
        pullsSinceRare: 0,
        pullsSinceLegendary: 0,
      },
    };
  }

  // 4. Rare with progressive pity
  const rareBonus =
    pullsSinceRare > PITY_CONFIG.rareSoftStart
      ? (pullsSinceRare - PITY_CONFIG.rareSoftStart) * PITY_CONFIG.rareStep
      : 0;
  const rareChance =
    pullsSinceRare >= PITY_CONFIG.rareHardCap
      ? 1.0
      : Math.min(1.0, PROBABILITIES.rareBase + rareBonus);

  if (rTier < PROBABILITIES.hidden + legChance + rareChance) {
    const useDaily = rng() < PROBABILITIES.dailyInRareOrAbove * 0.7;
    const rarePool = BASE_GEL_CATALOG.filter((g) => g.rarity === 'rare');
    const unlockedGel = useDaily
      ? getDailyGel(dateKey)
      : rarePool[Math.floor(rng() * rarePool.length) % rarePool.length];
    return {
      tier: 'rare',
      isCrit,
      isFirstRunGuarantee: false,
      isPityTriggered: pullsSinceRare > PITY_CONFIG.rareSoftStart,
      unlockedGel,
      nextPity: {
        ...pity,
        pullsInRun,
        pullsSinceRare: 0,
        pullsSinceLegendary,
      },
    };
  }

  // 5. Common (still has occasional chance to discover a common gel)
  const commonPool = BASE_GEL_CATALOG.filter((g) => g.rarity === 'common');
  const unlockedGel =
    rng() < 0.22
      ? commonPool[Math.floor(rng() * commonPool.length) % commonPool.length]
      : null;

  return {
    tier: 'common',
    isCrit,
    isFirstRunGuarantee: false,
    isPityTriggered: false,
    unlockedGel,
    nextPity: {
      ...pity,
      pullsInRun,
      pullsSinceRare,
      pullsSinceLegendary,
    },
  };
}

export interface DifficultyProfile {
  phase: 1 | 2 | 3;
  phaseLabel: string;
  stridePx: number;
  comboTimeoutSec: number;
  swirlSpeed: number;
  scoreBonusFactor: number;
}

/**
 * 3-phase difficulty ramp + adaptive adjustment:
 * - Phase 1 (30s-20s): Warm-up feel
 * - Phase 2 (20s-10s): Acceleration
 * - Phase 3 (10s-0s): Sprint finale
 * Adaptive:
 * - >= 2 consecutive misses gently reduces stridePx (-12%) & widens combo window (+0.18s)
 * - >= 12 combo streak gently tightens stride (+10%) & boosts reward factor (+12%)
 */
export function computeDifficulty(
  remainingSec: number,
  consecutiveMisses: number,
  currentCombo: number
): DifficultyProfile {
  let phase: 1 | 2 | 3 = 1;
  let phaseLabel = '建立手感';
  let stridePx = 62;
  let comboTimeoutSec = 1.25;
  let swirlSpeed = 1.0;
  let scoreBonusFactor = 1.0;

  if (remainingSec <= 10) {
    phase = 3;
    phaseLabel = '最后冲刺';
    stridePx = 78;
    comboTimeoutSec = 0.98;
    swirlSpeed = 1.48;
    scoreBonusFactor = 1.18;
  } else if (remainingSec <= 20) {
    phase = 2;
    phaseLabel = '节奏升温';
    stridePx = 70;
    comboTimeoutSec = 1.1;
    swirlSpeed = 1.24;
    scoreBonusFactor = 1.08;
  }

  // Adaptive relief when struggling
  if (consecutiveMisses >= 2) {
    stridePx = Math.round(stridePx * 0.88);
    comboTimeoutSec = Number((comboTimeoutSec + 0.18).toFixed(2));
  } else if (currentCombo >= 12) {
    // Adaptive spice when flowing
    stridePx = Math.round(stridePx * 1.08);
    swirlSpeed = Number((swirlSpeed * 1.12).toFixed(2));
    scoreBonusFactor = Number((scoreBonusFactor * 1.12).toFixed(2));
  }

  return {
    phase,
    phaseLabel,
    stridePx,
    comboTimeoutSec,
    swirlSpeed,
    scoreBonusFactor,
  };
}

export function getComboMultiplier(combo: number): number {
  if (combo >= 25) return 3.0;
  if (combo >= 15) return 2.4;
  if (combo >= 10) return 2.0;
  if (combo >= 5) return 1.5;
  if (combo >= 2) return 1.2;
  return 1.0;
}

export function isFeverActive(combo: number): boolean {
  return combo >= FEVER_COMBO_THRESHOLD;
}

export function isDragScoreEligible(dragDistancePx: number): boolean {
  return dragDistancePx >= MIN_DRAG_TRIGGER_PX;
}

export interface ScoreCalcInput {
  basePoints: number;
  combo: number;
  isFever: boolean;
  isGambleRiskActive: boolean;
  tier: RewardTier;
  isCrit: boolean;
  difficultyBonusFactor: number;
}

export function calculateStretchScore(input: ScoreCalcInput): number {
  const tierMul =
    input.tier === 'hidden'
      ? 14
      : input.tier === 'legendary'
        ? 8
        : input.tier === 'rare'
          ? 3
          : 1;
  const comboMul = getComboMultiplier(input.combo);
  const feverMul = input.isFever ? 2.0 : 1.0;
  const gambleMul = input.isGambleRiskActive ? 2.0 : 1.0;
  const critMul = input.isCrit ? 2.0 : 1.0;

  return Math.round(
    input.basePoints *
      tierMul *
      comboMul *
      feverMul *
      gambleMul *
      critMul *
      input.difficultyBonusFactor
  );
}

export type EvolutionStage = 1 | 2 | 3 | 4;

/**
 * 4-stage visual & kinetic evolution during a 30s run:
 * - Stage 1 (0-4 combo): Calm translucent gel
 * - Stage 2 (5-9 combo): Charged inner currents & orbital sparks
 * - Stage 3 (10-19 combo): Fever liquid champagne-gold
 * - Stage 4 (20+ combo): Overdrive prismatic diamond-gold corona
 */
export function getEvolutionStage(combo: number): EvolutionStage {
  if (combo >= 20) return 4;
  if (combo >= FEVER_COMBO_THRESHOLD) return 3;
  if (combo >= 5) return 2;
  return 1;
}

export function calculatePerfectSnapScore(
  combo: number,
  isFever: boolean,
  isGambleRiskActive: boolean,
  consecutiveSnaps: number,
  difficultyBonusFactor: number
): number {
  const base = 75 + Math.min(5, consecutiveSnaps) * 18;
  const comboMul = getComboMultiplier(combo);
  const feverMul = isFever ? 2.0 : 1.0;
  const gambleMul = isGambleRiskActive ? 2.0 : 1.0;
  return Math.round(base * comboMul * feverMul * gambleMul * difficultyBonusFactor);
}

/**
 * Stress-release completion meter (0..100%).
 * Designed so a strong 30s run reaches 88%-100%, creating natural near-miss tension.
 */
export function computeReleasePercent(score: number): number {
  const TARGET_FULL_SCORE = 4200;
  if (score <= 0) return 0;
  const raw = Math.min(100, Math.round((score / TARGET_FULL_SCORE) * 100));
  return raw;
}

export interface NearMissHint {
  active: boolean;
  message: string;
  urgency: 'record' | 'release' | 'none';
}

export function evaluateNearMiss(
  score: number,
  bestScore: number,
  releasePercent: number,
  challengeScore?: number | null
): NearMissHint {
  const target = challengeScore && challengeScore > 0 ? challengeScore : bestScore;
  if (target > 0 && score > 0 && score < target) {
    const gap = target - score;
    const ratio = gap / target;
    if (ratio <= 0.18 || gap <= 260) {
      const label = challengeScore && challengeScore > 0 ? '反超好友' : '破纪录';
      return {
        active: true,
        message: `差 ${gap} 分${label}`,
        urgency: 'record',
      };
    }
  }

  if (releasePercent >= 82 && releasePercent < 100) {
    return {
      active: true,
      message: `还差 ${100 - releasePercent}% 满格释放`,
      urgency: 'release',
    };
  }

  return { active: false, message: '', urgency: 'none' };
}

export interface GreedState {
  offered: boolean;
  promptOpen: boolean;
  choice: 'none' | 'safe' | 'risk';
  safeBonusAmount: number;
  riskRemainingSec: number;
  riskEarnedPool: number;
  riskCompleted: boolean;
  riskLost: boolean;
}

export function createInitialGreedState(): GreedState {
  return {
    offered: false,
    promptOpen: false,
    choice: 'none',
    safeBonusAmount: 280,
    riskRemainingSec: 0,
    riskEarnedPool: 0,
    riskCompleted: false,
    riskLost: false,
  };
}

export function resolveGreedChoice(
  greed: GreedState,
  choice: 'safe' | 'risk',
  currentScore: number
): { nextGreed: GreedState; immediateScoreDelta: number } {
  if (choice === 'safe') {
    const safeBonus = Math.max(220, Math.round(currentScore * 0.25));
    return {
      nextGreed: {
        ...greed,
        promptOpen: false,
        choice: 'safe',
        safeBonusAmount: safeBonus,
      },
      immediateScoreDelta: safeBonus,
    };
  }

  return {
    nextGreed: {
      ...greed,
      promptOpen: false,
      choice: 'risk',
      riskRemainingSec: GREED_RISK_DURATION_SEC,
      riskEarnedPool: 0,
      riskCompleted: false,
      riskLost: false,
    },
    immediateScoreDelta: 0,
  };
}

export function applyGreedComboBreak(greed: GreedState): {
  nextGreed: GreedState;
  lostPoints: number;
} {
  if (greed.choice === 'risk' && greed.riskRemainingSec > 0) {
    const lost = greed.riskEarnedPool;
    return {
      nextGreed: {
        ...greed,
        riskRemainingSec: 0,
        riskEarnedPool: 0,
        riskLost: true,
      },
      lostPoints: lost,
    };
  }
  return { nextGreed: greed, lostPoints: 0 };
}

export interface RunTelemetry {
  pulls: number;
  score: number;
  maxCombo: number;
  chainCount: number;
  greedWon: boolean;
  releasePercent: number;
  totalCollectedCount: number;
}

export function evaluateAchievements(
  run: RunTelemetry,
  alreadyUnlockedIds: ReadonlySet<string>
): string[] {
  const newlyUnlocked: string[] = [];
  const check = (id: string, cond: boolean) => {
    if (cond && !alreadyUnlockedIds.has(id)) {
      newlyUnlocked.push(id);
    }
  };

  check('first-stretch', run.pulls >= 1);
  check('combo-10', run.maxCombo >= 10);
  check('combo-20', run.maxCombo >= 20);
  check('chain-burst', run.chainCount >= 1);
  check('greed-win', run.greedWon);
  check('score-1500', run.score >= 1500);
  check('full-release', run.releasePercent >= 100);
  check('collector-5', run.totalCollectedCount >= 5);

  return newlyUnlocked.filter((id) => ACHIEVEMENTS.some((a) => a.id === id));
}

export function getNextHookPreview(
  score: number,
  collectedIds: ReadonlySet<string>,
  dateKey: string
): { gelName: string; remainingScore: number; isDaily: boolean } | null {
  const uncollectedBase = BASE_GEL_CATALOG.filter(
    (g) => !collectedIds.has(g.id) && typeof g.unlockScoreHint === 'number'
  ).sort((a, b) => (a.unlockScoreHint ?? 0) - (b.unlockScoreHint ?? 0));

  for (const item of uncollectedBase) {
    const target = item.unlockScoreHint ?? 0;
    if (target > score) {
      return { gelName: item.name, remainingScore: target - score, isDaily: false };
    }
  }

  const daily = getDailyGel(dateKey);
  if (!collectedIds.has(daily.id)) {
    return { gelName: daily.name, remainingScore: Math.max(0, 1200 - score), isDaily: true };
  }

  return null;
}
