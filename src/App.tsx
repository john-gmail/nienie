import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SoundEngine } from './audio/soundEngine';
import {
  ACHIEVEMENTS,
  BASE_GEL_CATALOG,
  buildShareCopy,
  getAllVisibleCatalog,
  getDailyGel,
  getRankTitle,
  getTodayKey,
  HIDDEN_GEL,
  type GelVariant,
} from './game/catalog';
import { loadProfile, saveProfile, type PersistentProfile } from './game/persistence';
import {
  applyGreedComboBreak,
  calculatePerfectSnapScore,
  calculateStretchScore,
  CHAIN_COOLDOWN_SEC,
  computeDifficulty,
  computeReleasePercent,
  createInitialGreedState,
  evaluateAchievements,
  evaluateNearMiss,
  getComboMultiplier,
  getEvolutionStage,
  getNextHookPreview,
  GREED_TRIGGER_ELAPSED_SEC,
  isDragScoreEligible,
  isFeverActive,
  REVIVE_BONUS_SEC,
  rollReward,
  ROUND_DURATION_SEC,
  resolveGreedChoice,
  type GreedState,
} from './game/rules';
import { Platform, type SafeAreaInsets } from './platform/doubridge';
import { NebulaGelPhysics } from './render/gelPhysics';
import { NebulaGelRenderer } from './render/gelRenderer';
import { GameHud } from './components/GameHud';
import {
  DynamicIslandToast,
  GreedChoiceCard,
  ReviveModal,
  type IslandBanner,
} from './components/OverlayCards';
import { SettlementPoster, type RunSummary } from './components/SettlementPoster';

type GamePhase = 'ready' | 'playing' | 'revive' | 'gameover';

function parseQueryParams(): { challengeScore: number | null; autostart: boolean } {
  if (typeof window === 'undefined') return { challengeScore: null, autostart: false };
  const params = new URLSearchParams(window.location.search);
  const rawChallenge = Number(params.get('challenge'));
  const challengeScore = Number.isFinite(rawChallenge) && rawChallenge > 0 ? Math.round(rawChallenge) : null;
  const autostart = params.get('autostart') === '1';
  return { challengeScore, autostart };
}

function findGelById(id: string, dateKey: string): GelVariant {
  if (id === HIDDEN_GEL.id) return HIDDEN_GEL;
  const all = getAllVisibleCatalog(dateKey);
  return all.find((g) => g.id === id) || BASE_GEL_CATALOG[0];
}

export default function App() {
  const initialQuery = useRef(parseQueryParams());
  const dateKeyRef = useRef(getTodayKey());
  const profileRef = useRef<PersistentProfile>(loadProfile());
  const soundRef = useRef<SoundEngine | null>(null);
  if (!soundRef.current) {
    soundRef.current = new SoundEngine(profileRef.current.muted);
  }

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const physicsRef = useRef<NebulaGelPhysics | null>(null);
  const rendererRef = useRef<NebulaGelRenderer | null>(null);

  const [safeArea, setSafeArea] = useState<SafeAreaInsets>(() => Platform.safeArea.get());
  const [phase, setPhase] = useState<GamePhase>('ready');
  const [muted, setMuted] = useState<boolean>(profileRef.current.muted);
  const [activeGel, setActiveGel] = useState<GelVariant>(() =>
    findGelById(profileRef.current.equippedGelId, dateKeyRef.current)
  );
  const activeGelRef = useRef<GelVariant>(activeGel);
  activeGelRef.current = activeGel;

  // Throttled HUD state (synced on discrete changes, never blindly at 60Hz)
  const [hud, setHud] = useState(() => ({
    score: 0,
    remainingSec: ROUND_DURATION_SEC,
    combo: 0,
    comboMul: 1,
    fever: false,
    gambleRiskSec: 0,
    gamblePool: 0,
    releasePercent: 0,
    hasStartedDrag: initialQuery.current.autostart,
    heartbeatTick: 0,
    scoreBumpKey: 0,
  }));

  const [greedPromptOpen, setGreedPromptOpen] = useState(false);
  const [greedSafeBonus, setGreedSafeBonus] = useState(280);
  const [reviveCountdown, setReviveCountdown] = useState(3.0);
  const [banner, setBanner] = useState<IslandBanner | null>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);

  const bannerTimerRef = useRef<number | null>(null);
  const showBanner = useCallback(
    (kicker: string, title: string, accent: 'gold' | 'cobalt' | 'prism' = 'cobalt') => {
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      setBanner({ id: Date.now() + Math.random(), kicker, title, accent });
      bannerTimerRef.current = window.setTimeout(() => {
        setBanner(null);
      }, 2200);
    },
    []
  );

  // Mutable real-time simulation state inside ref for zero-GC 60fps loop
  const simRef = useRef({
    phase: 'ready' as GamePhase,
    pausedByLifecycle: false,
    hasStartedDrag: initialQuery.current.autostart,
    remainingSec: ROUND_DURATION_SEC,
    elapsedSec: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    comboTimer: 0,
    consecutiveMisses: 0,
    pulls: 0,
    chainCount: 0,
    chainCooldown: 2.8,
    reviveUsed: false,
    reviveOfferSec: 3.0,
    greed: createInitialGreedState() as GreedState,
    greedWon: false,
    lastHeartbeatSec: 6,
    newAchievementIds: [] as string[],
    newGelIds: [] as string[],
    foundHiddenThisRun: false,
    // Pointer gesture tracking
    activePointerId: null as number | null,
    downX: 0,
    downY: 0,
    lastX: 0,
    lastY: 0,
    totalDragFromDown: 0,
    accumulatedStride: 0,
    lastPulseTs: 0,
    lastTensionStep: 0,
    consecutiveSnaps: 0,
    clusterPoppedInWave: 0,
    lastHudSyncTs: 0,
  });

  // Sync document.body.dataset.state for testability & lifecycle hygiene
  useEffect(() => {
    const stateLabel = greedPromptOpen ? 'greed' : phase;
    document.body.dataset.state = stateLabel;
  }, [phase, greedPromptOpen]);

  const syncHudImmediate = useCallback((bumpScore = false) => {
    const s = simRef.current;
    setHud((prev) => ({
      score: s.score,
      remainingSec: Number(s.remainingSec.toFixed(1)),
      combo: s.combo,
      comboMul: getComboMultiplier(s.combo),
      fever: isFeverActive(s.combo),
      gambleRiskSec: Number(s.greed.riskRemainingSec.toFixed(1)),
      gamblePool: s.greed.riskEarnedPool,
      releasePercent: computeReleasePercent(s.score),
      hasStartedDrag: s.hasStartedDrag,
      heartbeatTick: prev.heartbeatTick,
      scoreBumpKey: bumpScore ? prev.scoreBumpKey + 1 : prev.scoreBumpKey,
    }));
  }, []);

  const finalizeRun = useCallback(() => {
    const s = simRef.current;
    if (s.phase === 'gameover') return;
    s.phase = 'gameover';
    setGreedPromptOpen(false);
    setPhase('gameover');

    const profile = profileRef.current;
    const prevBestScore = profile.bestScore;
    const isNewRecord = s.score > prevBestScore && s.score > 0;
    const nextBest = Math.max(prevBestScore, s.score);
    const releasePercent = computeReleasePercent(s.score);

    // Final achievement pass
    const alreadyAch = new Set(profile.unlockedAchievements);
    const finalAch = evaluateAchievements(
      {
        pulls: s.pulls,
        score: s.score,
        maxCombo: s.maxCombo,
        chainCount: s.chainCount,
        greedWon: s.greedWon,
        releasePercent,
        totalCollectedCount: profile.collectedGelIds.length,
      },
      alreadyAch
    );
    for (const id of finalAch) {
      profile.unlockedAchievements.push(id);
      if (!s.newAchievementIds.includes(id)) s.newAchievementIds.push(id);
    }

    profile.bestScore = nextBest;
    profile.totalRuns += 1;
    profile.pity.totalRuns = profile.totalRuns;
    profile.pity.pullsInRun = 0;
    saveProfile(profile);

    const rank = getRankTitle(s.score);
    const dailyGel = getDailyGel(dateKeyRef.current);
    const visibleCatalog = getAllVisibleCatalog(dateKeyRef.current);
    const shareCopy = buildShareCopy({
      score: s.score,
      bestScore: nextBest,
      isNewRecord,
      maxCombo: s.maxCombo,
      releasePercent,
      title: rank.title,
      collectedCount: profile.collectedGelIds.filter((id) =>
        visibleCatalog.some((g) => g.id === id)
      ).length,
      totalCount: visibleCatalog.length,
      foundHidden: s.foundHiddenThisRun || profile.foundHidden,
      dailyGelName: dailyGel.name,
      unlockedDaily: profile.collectedGelIds.includes(dailyGel.id),
      challengeTarget: initialQuery.current.challengeScore,
    });

    if (isNewRecord) {
      soundRef.current?.playTierReward('legendary');
      Platform.vibrate('legendary');
    }

    setSummary({
      score: s.score,
      bestScore: nextBest,
      prevBestScore,
      isNewRecord,
      maxCombo: s.maxCombo,
      releasePercent,
      title: rank.title,
      quip: rank.quips,
      shareCopy,
      newAchievementIds: [...s.newAchievementIds],
      newGelIds: [...s.newGelIds],
      collectedGelIds: [...profile.collectedGelIds],
      foundHidden: profile.foundHidden,
      foundHiddenThisRun: s.foundHiddenThisRun,
      dateKey: dateKeyRef.current,
      challengeTarget: initialQuery.current.challengeScore,
      equippedGelId: profile.equippedGelId,
    });
  }, []);

  const checkMidRunAchievements = useCallback(() => {
    const s = simRef.current;
    const profile = profileRef.current;
    const already = new Set(profile.unlockedAchievements);
    const unlocked = evaluateAchievements(
      {
        pulls: s.pulls,
        score: s.score,
        maxCombo: s.maxCombo,
        chainCount: s.chainCount,
        greedWon: s.greedWon,
        releasePercent: computeReleasePercent(s.score),
        totalCollectedCount: profile.collectedGelIds.length,
      },
      already
    );

    if (unlocked.length > 0) {
      for (const id of unlocked) {
        profile.unlockedAchievements.push(id);
        s.newAchievementIds.push(id);
      }
      saveProfile(profile);
      const firstDef = ACHIEVEMENTS.find((a) => a.id === unlocked[0]);
      if (firstDef) {
        showBanner('成就解锁', firstDef.name, 'gold');
        Platform.vibrate('double');
      }
    }
  }, [showBanner]);

  const handleComboBreak = useCallback(() => {
    const s = simRef.current;
    if (s.combo <= 0) return;

    const wasHigh = s.combo >= 5;
    s.combo = 0;
    s.comboTimer = 0;
    s.consecutiveSnaps = 0;
    s.consecutiveMisses += 1;

    if (wasHigh) {
      soundRef.current?.playComboBreak();
    }

    // If inside Greed Risk window, breaking combo wipes risk bonus pool!
    if (s.greed.choice === 'risk' && s.greed.riskRemainingSec > 0) {
      const { nextGreed, lostPoints } = applyGreedComboBreak(s.greed);
      s.greed = nextGreed;
      if (lostPoints > 0) {
        s.score = Math.max(0, s.score - lostPoints);
        showBanner('赌局断连', `翻倍池 -${lostPoints} 已清零`, 'cobalt');
        Platform.vibrate('medium');
      }
    }

    syncHudImmediate(false);
  }, [showBanner, syncHudImmediate]);

  const handleStarOrbPop = useCallback(
    (orbIndex: number, originX: number, originY: number) => {
      const s = simRef.current;
      const physics = physicsRef.current;
      const renderer = rendererRef.current;
      if (!physics || !renderer) return;

      const orb = physics.starCores[orbIndex];
      if (!orb || !orb.active) return;
      orb.active = false;
      s.clusterPoppedInWave += 1;

      const palette = activeGelRef.current.palette;
      const stepIdx = s.clusterPoppedInWave - 1;
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      s.comboTimer = Math.max(s.comboTimer, 1.35);

      const pts = 95 + stepIdx * 35;
      s.score += pts;
      if (s.greed.choice === 'risk' && s.greed.riskRemainingSec > 0) {
        s.greed.riskEarnedPool += pts;
      }

      soundRef.current?.playChainStep(stepIdx);
      Platform.vibrate('medium');
      physics.addTrauma(0.28);
      renderer.spawnShockRing(originX, originY, physics.baseRadius * 1.15, '#D9A441', 2.8);
      renderer.spawnDroplets(originX, originY, 12, '#F4D582', palette.core, 1.18);
      renderer.spawnFloater(
        originX,
        originY,
        `+${pts}`,
        `星核 ${s.clusterPoppedInWave}/3`,
        '#B37918',
        1.14
      );

      // Sweeping all 3 orbiting Star Cores triggers a full constellation detonation!
      if (!physics.hasActiveStarCores()) {
        s.chainCooldown = CHAIN_COOLDOWN_SEC;
        s.chainCount += 1;
        s.clusterPoppedInWave = 0;

        const clearBonus = 260;
        s.score += clearBonus;
        s.combo += 2;
        s.maxCombo = Math.max(s.maxCombo, s.combo);
        if (s.greed.choice === 'risk' && s.greed.riskRemainingSec > 0) {
          s.greed.riskEarnedPool += clearBonus;
        }

        physics.triggerBurstWave(300);
        physics.hitstop = Math.max(physics.hitstop, 0.038);
        physics.addTrauma(0.62);
        Platform.vibrate('heavy');
        soundRef.current?.playTierReward('legendary');
        renderer.spawnShockRing(physics.cx, physics.cy, physics.baseRadius * 2.35, '#D9A441', 4.0);
        renderer.spawnDroplets(originX, originY, 24, '#FCE49C', '#FFFFFF', 1.35);
        renderer.spawnFloater(physics.cx, physics.cy - 24, `+${clearBonus}`, '三星核清屏爆破', '#9C680E', 1.38);
        showBanner('星核连锁清屏', `爆发 +${clearBonus} 分`, 'gold');
      }

      syncHudImmediate(true);
      checkMidRunAchievements();
    },
    [checkMidRunAchievements, showBanner, syncHudImmediate]
  );

  const handleBeaconSnap = useCallback(
    (bx: number, by: number) => {
      const s = simRef.current;
      const physics = physicsRef.current;
      const renderer = rendererRef.current;
      const profile = profileRef.current;
      if (!physics || !renderer) return;

      const isGolden = physics.beacon.isGolden;
      const diff = computeDifficulty(s.remainingSec, s.consecutiveMisses, s.combo);

      s.pulls += 1;
      s.consecutiveSnaps += 1;
      const prevCombo = s.combo;
      s.combo += isGolden ? 3 : 2;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      s.comboTimer = Math.max(diff.comboTimeoutSec, 1.35);
      s.consecutiveMisses = 0;

      const fever = isFeverActive(s.combo);
      const isGambleActive = s.greed.choice === 'risk' && s.greed.riskRemainingSec > 0;
      const roll = rollReward(profile.pity, dateKeyRef.current);
      profile.pity = roll.nextPity;

      let earned = calculatePerfectSnapScore(
        s.combo,
        fever,
        isGambleActive,
        s.consecutiveSnaps,
        diff.scoreBonusFactor
      );
      if (isGolden) earned = Math.round(earned * 1.6);
      if (roll.tier === 'hidden') earned = Math.round(earned * 3.0);
      else if (roll.tier === 'legendary') earned = Math.round(earned * 2.0);
      else if (roll.tier === 'rare') earned = Math.round(earned * 1.35);

      s.score += earned;
      if (isGambleActive) {
        s.greed.riskEarnedPool += Math.round(earned * 0.5);
      }

      // Check collectible unlock
      let discoveredGel: GelVariant | null = roll.unlockedGel;
      if (!discoveredGel) {
        const scoreUnlock = BASE_GEL_CATALOG.find(
          (g) =>
            typeof g.unlockScoreHint === 'number' &&
            s.score >= g.unlockScoreHint &&
            !profile.collectedGelIds.includes(g.id)
        );
        if (scoreUnlock) discoveredGel = scoreUnlock;
      }
      if (discoveredGel) {
        const isNew = !profile.collectedGelIds.includes(discoveredGel.id);
        if (discoveredGel.rarity === 'hidden') {
          profile.foundHidden = true;
          s.foundHiddenThisRun = true;
        }
        if (isNew) {
          profile.collectedGelIds.push(discoveredGel.id);
          s.newGelIds.push(discoveredGel.id);
          saveProfile(profile);
          showBanner(
            discoveredGel.rarity === 'hidden'
              ? '极稀彩蛋发现'
              : discoveredGel.rarity === 'daily'
                ? '今日限定收录'
                : '新图鉴解锁',
            discoveredGel.name,
            discoveredGel.rarity === 'hidden' ? 'prism' : 'gold'
          );
        }
      }

      const palette = activeGelRef.current.palette;
      physics.triggerSnapRecoil(bx, by, isGolden ? 380 : 320);
      physics.addTrauma(isGolden || roll.tier === 'legendary' ? 0.62 : 0.38);

      if (roll.tier === 'hidden') {
        physics.hiddenPrism = 1.0;
        soundRef.current?.playTierReward('hidden');
        Platform.vibrate('legendary');
      } else if (roll.tier === 'legendary') {
        physics.legendaryBloom = 1.0;
        soundRef.current?.playTierReward('legendary');
        Platform.vibrate('legendary');
      } else {
        soundRef.current?.playPerfectSnap(s.combo, fever || isGolden);
        Platform.vibrate(isGolden ? 'heavy' : 'medium');
      }

      const ringColor = isGolden || fever ? '#D9A441' : palette.mid;
      renderer.spawnShockRing(bx, by, physics.baseRadius * (isGolden ? 1.85 : 1.35), ringColor, 3.4);
      renderer.spawnShockRing(bx, by, physics.baseRadius * 0.85, '#FFFFFF', 2.0);
      renderer.spawnDroplets(
        bx,
        by,
        isGolden ? 26 : 18,
        isGolden || fever ? '#F7DC8E' : palette.core,
        '#FFFFFF',
        isGolden ? 1.35 : 1.15
      );
      renderer.spawnFloater(
        bx,
        by,
        `+${earned}`,
        roll.tier === 'hidden'
          ? '隐藏星髓拉断'
          : roll.tier === 'legendary'
            ? '传说完美拉丝'
            : isGolden
              ? `金环拉断 ×${s.consecutiveSnaps}`
              : s.consecutiveSnaps >= 3
                ? `完美连丝 ×${s.consecutiveSnaps}`
                : '完美拉丝',
        isGolden || fever || roll.tier === 'legendary' ? '#A66E12' : palette.accentText,
        isGolden || roll.tier === 'legendary' ? 1.34 : 1.2
      );

      // Crossing into Fever (10) or Overdrive (20) callout
      if (prevCombo < 10 && s.combo >= 10) {
        showBanner('狂热状态', '全额双倍 · 液态金激活', 'gold');
        Platform.vibrate('double');
      } else if (prevCombo < 20 && s.combo >= 20) {
        showBanner('超新星满载', '棱镜金冠形态觉醒', 'prism');
        Platform.vibrate('legendary');
      }

      // Immediately swing the next Pull Beacon to a fresh sweeping arc!
      physics.advanceBeacon();
      s.accumulatedStride = 0;
      s.lastTensionStep = 0;

      syncHudImmediate(true);
      checkMidRunAchievements();
    },
    [checkMidRunAchievements, showBanner, syncHudImmediate]
  );

  const handleStretchPulse = useCallback(
    (x: number, y: number, bonusSnap = false) => {
      const s = simRef.current;
      const physics = physicsRef.current;
      const renderer = rendererRef.current;
      const profile = profileRef.current;
      if (!physics || !renderer) return;

      const diff = computeDifficulty(s.remainingSec, s.consecutiveMisses, s.combo);

      s.pulls += 1;
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      s.comboTimer = diff.comboTimeoutSec;
      s.consecutiveMisses = 0;

      const fever = isFeverActive(s.combo);
      const roll = rollReward(profile.pity, dateKeyRef.current);
      profile.pity = roll.nextPity;

      const isGambleActive = s.greed.choice === 'risk' && s.greed.riskRemainingSec > 0;
      const basePoints = bonusSnap ? 34 : 24;
      const earned = calculateStretchScore({
        basePoints,
        combo: s.combo,
        isFever: fever,
        isGambleRiskActive: isGambleActive,
        tier: roll.tier,
        isCrit: roll.isCrit,
        difficultyBonusFactor: diff.scoreBonusFactor,
      });

      s.score += earned;
      if (isGambleActive) {
        s.greed.riskEarnedPool += Math.round(earned * 0.5);
      }

      // Check collectible gel unlock from RNG or score threshold
      const palette = activeGelRef.current.palette;
      let discoveredGel: GelVariant | null = roll.unlockedGel;
      if (!discoveredGel) {
        const scoreUnlock = BASE_GEL_CATALOG.find(
          (g) =>
            typeof g.unlockScoreHint === 'number' &&
            s.score >= g.unlockScoreHint &&
            !profile.collectedGelIds.includes(g.id)
        );
        if (scoreUnlock) discoveredGel = scoreUnlock;
      }

      if (discoveredGel) {
        const isNew = !profile.collectedGelIds.includes(discoveredGel.id);
        if (discoveredGel.rarity === 'hidden') {
          profile.foundHidden = true;
          s.foundHiddenThisRun = true;
        }
        if (isNew) {
          profile.collectedGelIds.push(discoveredGel.id);
          s.newGelIds.push(discoveredGel.id);
          saveProfile(profile);
          if (discoveredGel.rarity === 'hidden') {
            showBanner('极稀彩蛋发现', discoveredGel.name, 'prism');
          } else if (discoveredGel.rarity === 'daily') {
            showBanner('今日限定收录', discoveredGel.name, 'gold');
          } else {
            showBanner('新图鉴解锁', discoveredGel.name, discoveredGel.rarity === 'legendary' ? 'gold' : 'cobalt');
          }
        }
      }

      // Multi-channel Apple-grade feedback (Visual + Audio + Graded Haptics)
      if (roll.tier === 'hidden') {
        physics.hiddenPrism = 1.0;
        physics.triggerBurstWave(340);
        physics.addTrauma(0.85);
        renderer.spawnShockRing(x, y, physics.baseRadius * 2.7, '#78A6FF', 4);
        renderer.spawnDroplets(x, y, 28, '#FFFFFF', '#A9C8FF', 1.45);
        renderer.spawnFloater(x, y, `+${earned}`, '隐藏彩蛋·星髓', '#2A4396', 1.42);
        soundRef.current?.playTierReward('hidden');
        Platform.vibrate('legendary');
      } else if (roll.tier === 'legendary') {
        physics.legendaryBloom = 1.0;
        physics.triggerBurstWave(290);
        physics.addTrauma(0.68);
        renderer.spawnShockRing(x, y, physics.baseRadius * 2.45, '#D9A441', 3.6);
        renderer.spawnDroplets(x, y, 24, '#F7DF9B', '#D9A441', 1.3);
        renderer.spawnFloater(
          x,
          y,
          `+${earned}`,
          roll.isFirstRunGuarantee ? '首局传说大奖' : '传说爆发',
          '#A66E12',
          1.34
        );
        soundRef.current?.playTierReward('legendary');
        Platform.vibrate('legendary');
      } else if (roll.tier === 'rare') {
        physics.triggerBurstWave(190);
        physics.addTrauma(0.36);
        renderer.spawnShockRing(x, y, physics.baseRadius * 1.75, palette.core, 2.4);
        renderer.spawnDroplets(x, y, 14, palette.core, '#FFFFFF', 1.08);
        renderer.spawnFloater(
          x,
          y,
          `+${earned}`,
          roll.isCrit ? '稀有暴击 ×2' : '稀有丝滑',
          palette.accentText,
          1.16
        );
        soundRef.current?.playTierReward('rare');
        Platform.vibrate('medium');
      } else {
        physics.hitFlash = Math.min(1, physics.hitFlash + (roll.isCrit ? 0.55 : 0.28));
        physics.addTrauma(roll.isCrit ? 0.24 : 0.1);
        renderer.spawnDroplets(
          x,
          y,
          roll.isCrit ? 12 : fever ? 8 : 5,
          fever ? '#F5D57C' : palette.core,
          '#FFFFFF',
          roll.isCrit ? 1.05 : 0.85
        );
        renderer.spawnFloater(
          x,
          y,
          `+${earned}`,
          roll.isCrit ? '暴击 ×2' : bonusSnap ? '回弹加分' : '',
          roll.isCrit || fever ? '#B37918' : '#1D1D1F',
          roll.isCrit ? 1.15 : 1.0
        );
        soundRef.current?.playStretchPulse(s.combo, fever, roll.isCrit);
        if (roll.isCrit || s.combo % 5 === 0) {
          Platform.vibrate('light');
        }
      }

      // Entering Fever callout
      if (s.combo === 10) {
        showBanner('狂热状态', '全额双倍得分已激活', 'gold');
        Platform.vibrate('double');
      }

      syncHudImmediate(true);
      checkMidRunAchievements();
    },
    [checkMidRunAchievements, showBanner, syncHudImmediate]
  );

  const resetForNewRun = useCallback(() => {
    soundRef.current?.unlock();
    soundRef.current?.playUiTap();

    const s = simRef.current;
    s.phase = 'ready';
    s.hasStartedDrag = false;
    s.remainingSec = ROUND_DURATION_SEC;
    s.elapsedSec = 0;
    s.score = 0;
    s.combo = 0;
    s.maxCombo = 0;
    s.comboTimer = 0;
    s.consecutiveMisses = 0;
    s.pulls = 0;
    s.chainCount = 0;
    s.chainCooldown = 2.6;
    s.reviveUsed = false;
    s.reviveOfferSec = 3.0;
    s.greed = createInitialGreedState();
    s.greedWon = false;
    s.lastHeartbeatSec = 6;
    s.newAchievementIds = [];
    s.newGelIds = [];
    s.foundHiddenThisRun = false;
    s.activePointerId = null;
    s.totalDragFromDown = 0;
    s.accumulatedStride = 0;
    s.lastTensionStep = 0;
    s.consecutiveSnaps = 0;
    s.clusterPoppedInWave = 0;

    if (physicsRef.current) {
      physicsRef.current.pointerDown = false;
      physicsRef.current.clearStarCores();
      physicsRef.current.clearTrail();
      physicsRef.current.resetBeacon();
      physicsRef.current.hitstop = 0;
      physicsRef.current.trauma = 0;
      physicsRef.current.legendaryBloom = 0;
      physicsRef.current.hiddenPrism = 0;
    }
    rendererRef.current?.clearTransient();

    setSummary(null);
    setGreedPromptOpen(false);
    setPhase('ready');
    setBanner(null);
    syncHudImmediate(false);
  }, [syncHudImmediate]);

  // Greed Choice Handlers
  const handleChooseSafe = useCallback(() => {
    const s = simRef.current;
    soundRef.current?.playUiTap();
    const { nextGreed, immediateScoreDelta } = resolveGreedChoice(s.greed, 'safe', s.score);
    s.greed = nextGreed;
    s.score += immediateScoreDelta;
    setGreedPromptOpen(false);
    Platform.vibrate('medium');
    showBanner('见好就收', `稳健入账 +${immediateScoreDelta} 分`, 'cobalt');
    if (physicsRef.current && rendererRef.current) {
      rendererRef.current.spawnFloater(
        physicsRef.current.cx,
        physicsRef.current.cy - 40,
        `+${immediateScoreDelta}`,
        '稳健收益',
        '#2653D4',
        1.25
      );
    }
    syncHudImmediate(true);
    checkMidRunAchievements();
  }, [checkMidRunAchievements, showBanner, syncHudImmediate]);

  const handleChooseRisk = useCallback(() => {
    const s = simRef.current;
    soundRef.current?.playTierReward('rare');
    const { nextGreed } = resolveGreedChoice(s.greed, 'risk', s.score);
    s.greed = nextGreed;
    // Give brief combo grace right after tapping the card so player can resume dragging smoothly
    s.comboTimer = Math.max(s.comboTimer, 1.4);
    setGreedPromptOpen(false);
    Platform.vibrate('double');
    showBanner('双倍赌局开启', '6.5秒内保持不断连即赚翻倍', 'gold');
    syncHudImmediate(false);
  }, [showBanner, syncHudImmediate]);

  // Revive Handlers
  const handleAcceptRevive = useCallback(() => {
    const s = simRef.current;
    soundRef.current?.playTierReward('rare');
    Platform.vibrate('double');
    s.reviveUsed = true;
    s.remainingSec = REVIVE_BONUS_SEC;
    s.lastHeartbeatSec = 4;
    s.phase = 'playing';
    s.comboTimer = Math.max(s.comboTimer, 1.4);
    setPhase('playing');
    showBanner('续命成功', '+3.0秒 最终冲刺', 'gold');
    syncHudImmediate(false);
  }, [showBanner, syncHudImmediate]);

  const handleSkipRevive = useCallback(() => {
    soundRef.current?.playUiTap();
    finalizeRun();
  }, [finalizeRun]);

  // Mount Canvas2D, soft-body simulation loop, safeArea listener, and lifecycle hooks once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const physics = new NebulaGelPhysics(window.innerWidth * 0.5, window.innerHeight * 0.51, 132);
    const renderer = new NebulaGelRenderer();
    physicsRef.current = physics;
    rendererRef.current = renderer;

    const updateSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      physics.resize(w, h);
      setSafeArea(Platform.safeArea.get());
    };

    updateSize();
    window.addEventListener('resize', updateSize);

    // Prevent native scroll, bounce, pinch-zoom, and context menu on the canvas stage
    const preventTouch = (e: TouchEvent) => {
      if (simRef.current.phase !== 'gameover') {
        e.preventDefault();
      }
    };
    const preventContext = (e: Event) => e.preventDefault();
    canvas.addEventListener('touchstart', preventTouch, { passive: false });
    canvas.addEventListener('touchmove', preventTouch, { passive: false });
    canvas.addEventListener('contextmenu', preventContext);

    let rafId = 0;
    let lastTs = performance.now();

    // Douyin XiaoZhan / browser visibility lifecycle: pause countdown & audio in background
    const unsubLifecycle = Platform.lifecycle.subscribe(
      () => {
        simRef.current.pausedByLifecycle = true;
        physics.pointerDown = false;
        simRef.current.activePointerId = null;
        soundRef.current?.suspend();
      },
      () => {
        lastTs = performance.now();
        simRef.current.pausedByLifecycle = false;
        soundRef.current?.resume();
      }
    );

    if (initialQuery.current.autostart) {
      simRef.current.phase = 'playing';
      simRef.current.hasStartedDrag = true;
      setPhase('playing');
    }

    const frame = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const physDt = Math.min(0.05, Math.max(0.001, rawDt));
      // Keep 30s countdown accurate in real time even on low-FPS devices; backgrounding resets lastTs so 0.0s elapses while hidden
      const clockDt = Math.min(1.0, Math.max(0.001, rawDt));

      const s = simRef.current;

      if (!s.pausedByLifecycle) {
        const diff = computeDifficulty(s.remainingSec, s.consecutiveMisses, s.combo);
        const fever = isFeverActive(s.combo);

        if (s.phase === 'playing') {
          // Slightly slow timer only while Greed Choice card is open so player has fair thumb time
          const timeFactor = s.greed.promptOpen ? 0.35 : 1.0;
          s.remainingSec = Math.max(0, s.remainingSec - clockDt * timeFactor);
          s.elapsedSec += clockDt * timeFactor;

          // Last 5 seconds heartbeat pulse
          if (s.remainingSec > 0 && s.remainingSec <= 5.0) {
            const ceilSec = Math.ceil(s.remainingSec);
            if (ceilSec < s.lastHeartbeatSec) {
              s.lastHeartbeatSec = ceilSec;
              soundRef.current?.playHeartbeat();
              Platform.vibrate('light');
              setHud((prev) => ({ ...prev, heartbeatTick: prev.heartbeatTick + 1 }));
            }
          }

          // Combo decay check (pause > timeout clears combo)
          if (s.combo > 0 && !s.greed.promptOpen) {
            s.comboTimer -= clockDt;
            if (s.comboTimer <= 0) {
              handleComboBreak();
            }
          }

          // Greed Choice trigger (~13.5s elapsed, at least once per run)
          if (
            !s.greed.offered &&
            s.elapsedSec >= GREED_TRIGGER_ELAPSED_SEC &&
            s.remainingSec >= 8 &&
            s.score >= 120
          ) {
            s.greed.offered = true;
            s.greed.promptOpen = true;
            const bonus = Math.max(220, Math.round(s.score * 0.25));
            s.greed.safeBonusAmount = bonus;
            setGreedSafeBonus(bonus);
            setGreedPromptOpen(true);
            Platform.vibrate('light');
          }

          // Greed Risk timer countdown & successful survival reward
          if (s.greed.choice === 'risk' && s.greed.riskRemainingSec > 0) {
            s.greed.riskRemainingSec = Math.max(0, s.greed.riskRemainingSec - clockDt);
            if (s.greed.riskRemainingSec === 0 && !s.greed.riskLost) {
              s.greed.riskCompleted = true;
              s.greedWon = true;
              showBanner('赌局完胜', `守住双倍 +${s.greed.riskEarnedPool} 分`, 'gold');
              soundRef.current?.playTierReward('rare');
              Platform.vibrate('double');
              checkMidRunAchievements();
            }
          }

          // 3-orb Star Core Crystal Cluster spawn cooldown
          if (!physics.hasActiveStarCores()) {
            s.chainCooldown -= clockDt;
            if (s.chainCooldown <= 0 && s.remainingSec > 4.0) {
              s.clusterPoppedInWave = 0;
              physics.spawnStarCluster();
            }
          }

          // Round timer finished -> trigger Revive +3s Hook once, else Finalize
          if (s.remainingSec <= 0) {
            setGreedPromptOpen(false);
            s.greed.promptOpen = false;
            physics.pointerDown = false;
            s.activePointerId = null;

            if (!s.reviveUsed) {
              s.phase = 'revive';
              s.reviveOfferSec = 3.0;
              setReviveCountdown(3.0);
              setPhase('revive');
              Platform.vibrate('medium');
            } else {
              finalizeRun();
            }
          }
        } else if (s.phase === 'revive') {
          s.reviveOfferSec = Math.max(0, s.reviveOfferSec - clockDt);
          if (now - s.lastHudSyncTs >= 80) {
            s.lastHudSyncTs = now;
            setReviveCountdown(Number(s.reviveOfferSec.toFixed(1)));
          }
          if (s.reviveOfferSec <= 0) {
            finalizeRun();
          }
        }

        // Step soft-body physics & render studio frame (skip while full-screen Settlement Poster is open to save battery/GPU)
        if (s.phase !== 'gameover') {
          physics.step(physDt, diff.swirlSpeed, fever);
          renderer.stepEffects(physDt);

          const w = window.innerWidth;
          const h = window.innerHeight;
          renderer.render(ctx, w, h, physics, activeGelRef.current.palette, {
            fever,
            evolutionStage: getEvolutionStage(s.combo),
            lastFiveSec: s.phase === 'playing' && s.remainingSec > 0 && s.remainingSec <= 5.0,
            gambleRiskActive: s.greed.choice === 'risk' && s.greed.riskRemainingSec > 0,
            hasStartedDrag: s.hasStartedDrag,
          });
        }

        // Throttled HUD timer sync (~10Hz) so React never reconciles at 60Hz
        if (s.phase === 'playing' && now - s.lastHudSyncTs >= 100) {
          s.lastHudSyncTs = now;
          setHud((prev) => {
            const nextRem = Number(s.remainingSec.toFixed(1));
            const nextRisk = Number(s.greed.riskRemainingSec.toFixed(1));
            if (prev.remainingSec === nextRem && prev.gambleRiskSec === nextRisk) return prev;
            return {
              ...prev,
              remainingSec: nextRem,
              gambleRiskSec: nextRisk,
              gamblePool: s.greed.riskEarnedPool,
            };
          });
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateSize);
      canvas.removeEventListener('touchstart', preventTouch);
      canvas.removeEventListener('touchmove', preventTouch);
      canvas.removeEventListener('contextmenu', preventContext);
      unsubLifecycle();
    };
  }, [checkMidRunAchievements, finalizeRun, handleComboBreak, showBanner]);

  // Continuous Drag Gesture Handlers (Pointer Events unify touch & mouse seamlessly)
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (s.phase !== 'ready' && s.phase !== 'playing') return;
    if (s.activePointerId !== null) return;

    soundRef.current?.unlock();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    e.currentTarget.setPointerCapture(e.pointerId);
    s.activePointerId = e.pointerId;
    s.downX = x;
    s.downY = y;
    s.lastX = x;
    s.lastY = y;
    s.totalDragFromDown = 0;
    s.accumulatedStride = 0;

    // Frame-0 immediate soft-body contact deformation & wet gel sound (zero delay!)
    physicsRef.current?.onPointerDown(x, y);
    soundRef.current?.playGrab();
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const s = simRef.current;
      if (s.activePointerId !== e.pointerId) return;
      if (s.phase !== 'ready' && s.phase !== 'playing') return;

      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const stepDist = Math.hypot(x - s.lastX, y - s.lastY);
      s.lastX = x;
      s.lastY = y;
      s.totalDragFromDown += stepDist;
      s.accumulatedStride += stepDist;

      const physics = physicsRef.current;
      physics?.onPointerMove(x, y);

      // Pure click protection: must drag continuously past MIN_DRAG_TRIGGER_PX to start & score
      if (!isDragScoreEligible(s.totalDragFromDown)) return;

      if (s.phase === 'ready') {
        s.phase = 'playing';
        s.hasStartedDrag = true;
        setPhase('playing');
        syncHudImmediate(false);
      }

      // Rising tactile tension sound as elastic filament stretches taut
      if (physics) {
        const tensionStep =
          physics.tension >= 1.08 ? 3 : physics.tension >= 0.78 ? 2 : physics.tension >= 0.45 ? 1 : 0;
        if (tensionStep > s.lastTensionStep) {
          s.lastTensionStep = tensionStep;
          soundRef.current?.playTensionTick(tensionStep / 3, s.combo);
        } else if (tensionStep === 0) {
          s.lastTensionStep = 0;
        }
      }

      // 1. Check Pull Beacon Perfect Snap! (Big generous thumb hitbox -> thrilling snap-sweep flow!)
      if (physics && physics.beacon.active) {
        const dBeacon = Math.hypot(x - physics.beacon.x, y - physics.beacon.y);
        if (dBeacon <= physics.beacon.hitRadius) {
          handleBeaconSnap(physics.beacon.x, physics.beacon.y);
          return;
        }
      }

      // 2. Check sweeping collision with any of the 3 orbiting Star Core Crystal orbs
      if (physics) {
        for (let i = 0; i < physics.starCores.length; i++) {
          const core = physics.starCores[i];
          if (!core.active) continue;
          const dCore = Math.hypot(x - core.x, y - core.y);
          if (dCore <= core.radius * 2.7) {
            handleStarOrbPop(i, core.x, core.y);
          }
        }
      }

      // 3. Free-form continuous stretch pulse anywhere on screen (always rewarding even off-beacon!)
      const diff = computeDifficulty(s.remainingSec, s.consecutiveMisses, s.combo);
      const nowTs = performance.now();
      if (s.accumulatedStride >= diff.stridePx && nowTs - s.lastPulseTs >= 125) {
        s.accumulatedStride = 0;
        s.lastPulseTs = nowTs;
        handleStretchPulse(x, y, false);
      }
    },
    [handleBeaconSnap, handleStarOrbPop, handleStretchPulse, syncHudImmediate]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const s = simRef.current;
      if (s.activePointerId !== e.pointerId) return;
      s.activePointerId = null;

      const physics = physicsRef.current;
      const releasedTension = physics ? physics.onPointerUp() : 0;

      if (!isDragScoreEligible(s.totalDragFromDown)) {
        // Pure tap gives soft tactile dimple & quiet sound only — strictly 0 points!
        soundRef.current?.playSoftDimple();
        return;
      }

      if (s.phase === 'playing' && releasedTension >= 0.48) {
        soundRef.current?.playElasticSnap(releasedTension);
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        handleStretchPulse(x, y, true);
      } else {
        soundRef.current?.playElasticSnap(Math.max(0.25, releasedTension));
      }
    },
    [handleStretchPulse]
  );

  const handleToggleMute = useCallback(() => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    soundRef.current?.unlock();
    soundRef.current?.setMuted(nextMuted);
    if (!nextMuted) soundRef.current?.playUiTap();
    profileRef.current.muted = nextMuted;
    saveProfile(profileRef.current);
  }, [muted]);

  const handleEquipGel = useCallback((gelId: string) => {
    soundRef.current?.playUiTap();
    const chosen = findGelById(gelId, dateKeyRef.current);
    setActiveGel(chosen);
    profileRef.current.equippedGelId = gelId;
    saveProfile(profileRef.current);
    setSummary((prev) => (prev ? { ...prev, equippedGelId: gelId } : prev));
  }, []);

  const nearMiss = evaluateNearMiss(
    hud.score,
    profileRef.current.bestScore,
    hud.releasePercent,
    initialQuery.current.challengeScore
  );

  const nextHook = getNextHookPreview(
    hud.score,
    new Set(profileRef.current.collectedGelIds),
    dateKeyRef.current
  );

  return (
    <main className="relative h-full w-full overflow-hidden select-none">
      {/* Full-Viewport Procedural Studio Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="gel-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Permanent Unobtrusive HUD (visible while ready/playing/revive) */}
      {phase !== 'gameover' && (
        <GameHud
          score={hud.score}
          bestScore={profileRef.current.bestScore}
          challengeScore={initialQuery.current.challengeScore}
          remainingSec={hud.remainingSec}
          combo={hud.combo}
          comboMul={hud.comboMul}
          fever={hud.fever}
          gambleRiskSec={hud.gambleRiskSec}
          gamblePool={hud.gamblePool}
          releasePercent={hud.releasePercent}
          nearMiss={nearMiss}
          nextHook={nextHook}
          hasStartedDrag={hud.hasStartedDrag}
          muted={muted}
          onToggleMute={handleToggleMute}
          safeArea={safeArea}
          activeGelName={activeGel.name}
          heartbeatTick={hud.heartbeatTick}
          scoreBumpKey={hud.scoreBumpKey}
        />
      )}

      {/* Dynamic Island Notification Toast (Achievements / New Codex Unlocks / Fever) */}
      <DynamicIslandToast banner={banner} safeArea={safeArea} />

      {/* Mid-Round Greed Choice Floating Card */}
      <GreedChoiceCard
        visible={greedPromptOpen && phase === 'playing'}
        safeBonus={greedSafeBonus}
        onChooseSafe={handleChooseSafe}
        onChooseRisk={handleChooseRisk}
        safeArea={safeArea}
      />

      {/* End-of-Timer Revive +3s Opportunity Modal */}
      <ReviveModal
        visible={phase === 'revive'}
        countdownSec={reviveCountdown}
        score={hud.score}
        bestScore={profileRef.current.bestScore}
        onAcceptRevive={handleAcceptRevive}
        onSkipToResult={handleSkipRevive}
      />

      {/* 30-Second Auto Settlement Poster (Screenshot-Ready + Codex + 3 Large Actions) */}
      {phase === 'gameover' && summary && (
        <SettlementPoster
          summary={summary}
          safeArea={safeArea}
          onRestart={resetForNewRun}
          onCopyText={() => Platform.copy(summary.shareCopy)}
          onSharePoster={() =>
            Platform.share({
              title: '星云捏捏 · 30秒解压挑战',
              text: summary.shareCopy,
              score: summary.score,
            })
          }
          onEquipGel={handleEquipGel}
        />
      )}
    </main>
  );
}
