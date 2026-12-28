import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGreedComboBreak,
  calculateStretchScore,
  computeDifficulty,
  computeReleasePercent,
  createInitialGreedState,
  evaluateAchievements,
  evaluateNearMiss,
  FEVER_COMBO_THRESHOLD,
  isDragScoreEligible,
  isFeverActive,
  PITY_CONFIG,
  resolveGreedChoice,
  rollReward,
  type PityState,
} from './rules';
import { buildShareCopy, getDailyGel } from './catalog';

test('pure taps below drag threshold earn zero score eligibility', () => {
  assert.equal(isDragScoreEligible(0), false);
  assert.equal(isDragScoreEligible(12), false);
  assert.equal(isDragScoreEligible(18), true);
  assert.equal(isDragScoreEligible(65), true);
});

test('first-run guaranteed legendary jackpot fires on configured pull', () => {
  let pity: PityState = {
    totalRuns: 0,
    firstRunJackpotTriggered: false,
    pullsInRun: PITY_CONFIG.firstRunGuaranteedPull - 1,
    pullsSinceRare: 0,
    pullsSinceLegendary: 0,
  };

  // Even with an unlucky RNG (always 0.99), first run guarantees legendary on pull 6
  const res = rollReward(pity, '2026-12-22', () => 0.99);
  assert.equal(res.tier, 'legendary');
  assert.equal(res.isFirstRunGuarantee, true);
  assert.equal(res.nextPity.firstRunJackpotTriggered, true);
  assert.equal(res.nextPity.pullsSinceLegendary, 0);
});

test('pity system guarantees rare by hard cap and legendary by hard cap', () => {
  const rareCapState: PityState = {
    totalRuns: 2,
    firstRunJackpotTriggered: true,
    pullsInRun: 9,
    pullsSinceRare: PITY_CONFIG.rareHardCap - 1,
    pullsSinceLegendary: 4,
  };
  const rareRoll = rollReward(rareCapState, '2026-12-22', () => 0.99);
  assert.equal(rareRoll.tier, 'rare');
  assert.equal(rareRoll.isPityTriggered, true);

  const legCapState: PityState = {
    totalRuns: 2,
    firstRunJackpotTriggered: true,
    pullsInRun: 23,
    pullsSinceRare: 1,
    pullsSinceLegendary: PITY_CONFIG.legendaryHardCap - 1,
  };
  const legRoll = rollReward(legCapState, '2026-12-22', () => 0.99);
  assert.equal(legRoll.tier, 'legendary');
  assert.equal(legRoll.isPityTriggered, true);
});

test('hidden easter egg triggers on ultra-low roll (<0.005)', () => {
  const state: PityState = {
    totalRuns: 3,
    firstRunJackpotTriggered: true,
    pullsInRun: 2,
    pullsSinceRare: 0,
    pullsSinceLegendary: 0,
  };
  const res = rollReward(state, '2026-12-22', () => 0.001);
  assert.equal(res.tier, 'hidden');
  assert.equal(res.unlockedGel?.id, 'hidden-absolute-zero');
});

test('fever activates at threshold and multiplies score cleanly', () => {
  assert.equal(isFeverActive(FEVER_COMBO_THRESHOLD - 1), false);
  assert.equal(isFeverActive(FEVER_COMBO_THRESHOLD), true);

  const normal = calculateStretchScore({
    basePoints: 20,
    combo: 10,
    isFever: false,
    isGambleRiskActive: false,
    tier: 'common',
    isCrit: false,
    difficultyBonusFactor: 1.0,
  });
  const fever = calculateStretchScore({
    basePoints: 20,
    combo: 10,
    isFever: true,
    isGambleRiskActive: false,
    tier: 'common',
    isCrit: false,
    difficultyBonusFactor: 1.0,
  });
  assert.equal(fever, normal * 2);
});

test('greed choice safe bank gives steady bonus; risk doubles and wipes pool on combo break', () => {
  const init = createInitialGreedState();
  const safeRes = resolveGreedChoice(init, 'safe', 1000);
  assert.equal(safeRes.immediateScoreDelta, 250);
  assert.equal(safeRes.nextGreed.choice, 'safe');

  const riskRes = resolveGreedChoice(init, 'risk', 1000);
  assert.equal(riskRes.immediateScoreDelta, 0);
  assert.equal(riskRes.nextGreed.choice, 'risk');
  assert.ok(riskRes.nextGreed.riskRemainingSec > 0);

  const afterEarn = { ...riskRes.nextGreed, riskEarnedPool: 420 };
  const broken = applyGreedComboBreak(afterEarn);
  assert.equal(broken.lostPoints, 420);
  assert.equal(broken.nextGreed.riskLost, true);
  assert.equal(broken.nextGreed.riskRemainingSec, 0);
});

test('3-phase difficulty ramps and adapts to misses and streaks', () => {
  const p1 = computeDifficulty(28, 0, 2);
  const p2 = computeDifficulty(15, 0, 2);
  const p3 = computeDifficulty(5, 0, 2);
  assert.equal(p1.phase, 1);
  assert.equal(p2.phase, 2);
  assert.equal(p3.phase, 3);
  assert.ok(p3.stridePx > p1.stridePx);
  assert.ok(p3.comboTimeoutSec < p1.comboTimeoutSec);

  // Adaptive relief after >= 2 misses
  const eased = computeDifficulty(15, 2, 0);
  assert.ok(eased.stridePx < p2.stridePx);
  assert.ok(eased.comboTimeoutSec > p2.comboTimeoutSec);

  // Adaptive challenge on hot streak
  const spiced = computeDifficulty(15, 0, 14);
  assert.ok(spiced.scoreBonusFactor > p2.scoreBonusFactor);
});

test('near-miss detection triggers near record and near 100% release', () => {
  const nearRec = evaluateNearMiss(1900, 2000, 73);
  assert.equal(nearRec.active, true);
  assert.equal(nearRec.urgency, 'record');
  assert.ok(nearRec.message.includes('100'));

  const nearFull = evaluateNearMiss(3850, 1000, computeReleasePercent(3850));
  assert.equal(nearFull.active, true);
  assert.equal(nearFull.urgency, 'release');
});

test('daily limited gel is deterministic by date and share copy includes concrete numbers with zero external URLs', () => {
  const d1 = getDailyGel('2026-12-22');
  const d2 = getDailyGel('2026-12-22');
  assert.equal(d1.id, d2.id);
  assert.equal(d1.name, d2.name);

  const copy = buildShareCopy({
    score: 2480,
    bestScore: 2600,
    isNewRecord: false,
    maxCombo: 18,
    releasePercent: 95,
    title: '丝滑首席解压官',
    collectedCount: 5,
    totalCount: 8,
    foundHidden: false,
    dailyGelName: d1.name,
    unlockedDaily: false,
  });
  assert.ok(copy.includes('2,480'));
  assert.ok(copy.includes('5%'));
  assert.equal(/https?:\/\//i.test(copy), false);
});

test('achievements unlock cleanly without duplicating already unlocked ids', () => {
  const unlocked = evaluateAchievements(
    {
      pulls: 12,
      score: 1650,
      maxCombo: 14,
      chainCount: 1,
      greedWon: true,
      releasePercent: 63,
      totalCollectedCount: 5,
    },
    new Set(['first-stretch'])
  );
  assert.equal(unlocked.includes('first-stretch'), false);
  assert.equal(unlocked.includes('combo-10'), true);
  assert.equal(unlocked.includes('chain-burst'), true);
  assert.equal(unlocked.includes('greed-win'), true);
  assert.equal(unlocked.includes('score-1500'), true);
  assert.equal(unlocked.includes('collector-5'), true);
});

test('evolution stages escalate cleanly at 5, 10, and 20 combo and perfect snap scales with streak', async () => {
  const { getEvolutionStage, calculatePerfectSnapScore } = await import('./rules');
  assert.equal(getEvolutionStage(0), 1);
  assert.equal(getEvolutionStage(4), 1);
  assert.equal(getEvolutionStage(5), 2);
  assert.equal(getEvolutionStage(10), 3);
  assert.equal(getEvolutionStage(20), 4);

  const s1 = calculatePerfectSnapScore(5, false, false, 1, 1.0);
  const s2 = calculatePerfectSnapScore(12, true, false, 4, 1.1);
  assert.ok(s2 > s1 * 2);
});
