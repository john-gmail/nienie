import React, { useState } from 'react';
import {
  ACHIEVEMENTS,
  getAllVisibleCatalog,
  getDailyGel,
  HIDDEN_GEL,
  type GelVariant,
} from '../game/catalog';
import type { SafeAreaInsets } from '../platform/doubridge';

export interface RunSummary {
  score: number;
  bestScore: number;
  prevBestScore: number;
  isNewRecord: boolean;
  maxCombo: number;
  releasePercent: number;
  title: string;
  quip: string;
  shareCopy: string;
  newAchievementIds: string[];
  newGelIds: string[];
  collectedGelIds: string[];
  foundHidden: boolean;
  foundHiddenThisRun: boolean;
  dateKey: string;
  challengeTarget: number | null;
  equippedGelId: string;
}

interface SettlementPosterProps {
  summary: RunSummary;
  safeArea: SafeAreaInsets;
  onRestart: () => void;
  onCopyText: () => Promise<{ ok: boolean; method: string; text: string }>;
  onSharePoster: () => Promise<{ ok: boolean; method: string }>;
  onEquipGel: (gelId: string) => void;
}

export const SettlementPoster: React.FC<SettlementPosterProps> = ({
  summary,
  safeArea,
  onRestart,
  onCopyText,
  onSharePoster,
  onEquipGel,
}) => {
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);
  const [screenshotCleanMode, setScreenshotCleanMode] = useState(false);

  const visibleCatalog = getAllVisibleCatalog(summary.dateKey);
  const dailyGel = getDailyGel(summary.dateKey);
  const collectedSet = new Set(summary.collectedGelIds);
  const nextMissing = visibleCatalog.find((g) => !collectedSet.has(g.id)) || null;
  const gapToRecord =
    !summary.isNewRecord && summary.bestScore > summary.score
      ? summary.bestScore - summary.score
      : 0;

  const newAchievements = ACHIEVEMENTS.filter((a) => summary.newAchievementIds.includes(a.id));

  const handleCopy = async () => {
    const res = await onCopyText();
    if (res.ok) {
      setCopyFeedback('已复制战绩文案，去粘贴挑衅好友');
      setTimeout(() => setCopyFeedback(null), 2600);
    } else {
      setManualCopyText(res.text);
    }
  };

  const handleShare = async () => {
    const res = await onSharePoster();
    if (res.method === 'screenshot-tip') {
      setScreenshotCleanMode(true);
      setShareHint('已进入纯净海报视图，直接手机截屏发给好友 · 轻点任意处返回');
    } else {
      setShareHint('已呼起系统分享');
      setTimeout(() => setShareHint(null), 2400);
    }
  };

  const renderGelChip = (gel: GelVariant, unlocked: boolean, isNew: boolean) => {
    const equipped = summary.equippedGelId === gel.id;
    return (
      <button
        key={gel.id}
        type="button"
        disabled={!unlocked}
        onClick={() => unlocked && onEquipGel(gel.id)}
        aria-label={unlocked ? `装备${gel.name}` : `未解锁图鉴：${gel.name}`}
        className={`spring-btn relative flex flex-col items-center rounded-2xl p-2 text-center transition-colors ${
          unlocked
            ? equipped
              ? 'bg-slate-900/[0.08] ring-1 ring-slate-900/20'
              : 'bg-white/55 hover:bg-white/80'
            : 'bg-slate-900/[0.03] opacity-65'
        }`}
      >
        <div
          className="relative h-9 w-9 rounded-full shadow-inner"
          style={
            unlocked
              ? {
                  background: `radial-gradient(circle at 32% 28%, ${gel.palette.subsurface} 0%, ${gel.palette.core} 38%, ${gel.palette.mid} 78%, ${gel.palette.edge} 100%)`,
                  boxShadow: `inset 0 1px 3px rgba(255,255,255,0.85), 0 4px 10px ${gel.palette.caustic}`,
                }
              : {
                  background: 'radial-gradient(circle at 35% 30%, #D8DCE5 0%, #B4BAC7 100%)',
                }
          }
        >
          {!unlocked && (
            <span className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold text-white/90">
              ?
            </span>
          )}
        </div>
        <span className="mt-1.5 w-full truncate text-[11px] font-medium text-[#1D1D1F]">
          {unlocked ? gel.name : '未解锁'}
        </span>
        {gel.rarity === 'daily' && (
          <span className="text-[9px] font-semibold text-[#B37918]">今日限定</span>
        )}
        {isNew && (
          <span className="absolute top-1 right-1 text-[9px] font-bold text-[#2D5BFF]">新</span>
        )}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-y-auto px-4"
      style={{
        background: 'linear-gradient(180deg, rgba(236,239,245,0.88) 0%, rgba(223,228,238,0.94) 100%)',
        paddingTop: `${Math.max(16, safeArea.top)}px`,
        paddingBottom: `${Math.max(18, safeArea.bottom)}px`,
      }}
      onClick={() => {
        if (screenshotCleanMode) {
          setScreenshotCleanMode(false);
          setShareHint(null);
        }
      }}
    >
      {/* Screenshot-Ready Settlement Poster Card */}
      <div
        data-testid="settlement-poster"
        className="ios-glass-strong animate-spring-pop my-auto w-full max-w-[430px] rounded-[32px] p-5"
      >
        {/* Poster Header */}
        <div className="flex items-center justify-between text-[12px] text-slate-500">
          <span className="font-medium text-slate-700">星云捏捏 · 30秒解压报告</span>
          <span>
            {summary.isNewRecord ? (
              <span className="font-bold text-[#B37918]">新纪录诞生</span>
            ) : (
              <span className="tabular-nums">最高 {summary.bestScore.toLocaleString('zh-CN')}</span>
            )}
          </span>
        </div>

        {/* Hero Final Score & Title */}
        <div className="mt-3 text-center">
          <div
            data-testid="final-score"
            className={`tabular-nums text-[54px] leading-none font-bold tracking-tight ${
              summary.isNewRecord ? 'gold-metallic-text' : 'text-[#1D1D1F]'
            }`}
          >
            {summary.score.toLocaleString('zh-CN')}
          </div>
          <div className="mt-2 text-[19px] font-bold tracking-tight text-[#1D1D1F]">
            {summary.title}
          </div>
          <div className="mt-0.5 text-[13px] text-slate-500">{summary.quip}</div>

          {/* Near-Miss & Record Comparison Line */}
          <div className="mt-2.5 text-[12px] font-medium">
            {summary.isNewRecord ? (
              <span className="text-[#9E6B12]">
                超越历史最高 {summary.prevBestScore.toLocaleString('zh-CN')} 分
                {summary.prevBestScore > 0 ? ` (+${summary.score - summary.prevBestScore})` : ''}
              </span>
            ) : gapToRecord > 0 ? (
              <span className="text-[#2653D4]">
                仅差 {gapToRecord.toLocaleString('zh-CN')} 分打破个人纪录
                {summary.releasePercent < 100 ? ` · 差 ${100 - summary.releasePercent}% 满格` : ''}
              </span>
            ) : (
              <span className="text-slate-600">持平个人最高纪录，下一把必破！</span>
            )}
          </div>
        </div>

        {/* Hidden Easter Egg Exclusive Crest (only shown when discovered) */}
        {summary.foundHidden && (
          <div className="mt-3 rounded-2xl border border-[#78A6FF]/40 bg-gradient-to-r from-[#EEF4FF] via-white to-[#FFF7E2] px-3.5 py-2 text-center">
            <div className="text-[11px] font-bold tracking-wide text-[#2A4396]">
              隐藏彩蛋印记 · {HIDDEN_GEL.name}
            </div>
            <div className="text-[11px] text-slate-600">
              {summary.foundHiddenThisRun ? '本局触发 0.5% 极稀奇观' : '已永久收录进你的星云档案'}
            </div>
          </div>
        )}

        {/* 3 Clean Tabular Stat Columns */}
        <div className="mt-4 grid grid-cols-3 divide-x divide-slate-900/8 rounded-2xl bg-slate-900/[0.035] py-2.5 text-center">
          <div>
            <div className="text-[11px] text-slate-500">最高连击</div>
            <div className="tabular-nums mt-0.5 text-[19px] font-bold text-[#1D1D1F]">
              {summary.maxCombo}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">压力释放</div>
            <div className="tabular-nums mt-0.5 text-[19px] font-bold text-[#1D1D1F]">
              {summary.releasePercent}%
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">星云图鉴</div>
            <div className="tabular-nums mt-0.5 text-[19px] font-bold text-[#1D1D1F]">
              {collectedSet.size}/{visibleCatalog.length}
            </div>
          </div>
        </div>

        {/* New Achievements Unlocked This Run */}
        {newAchievements.length > 0 && (
          <div className="mt-3.5 border-t border-slate-900/8 pt-3">
            <div className="mb-1.5 text-[11px] font-semibold text-slate-500">
              本局新成就
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] font-medium text-[#1D1D1F]">
              {newAchievements.map((a) => (
                <span key={a.id}>★ {a.name}</span>
              ))}
            </div>
          </div>
        )}

        {/* Collectible Codex Grid (Tap unlocked gel to equip!) */}
        <div className="mt-3.5 border-t border-slate-900/8 pt-3">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-600">
              图鉴收集（点击已解锁可换肤）
            </span>
            <span className="text-slate-500">
              {nextMissing
                ? `差「${nextMissing.name}」集齐`
                : `已集齐今日全套 · 含${dailyGel.name}`}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {visibleCatalog.map((gel) =>
              renderGelChip(
                gel,
                collectedSet.has(gel.id),
                summary.newGelIds.includes(gel.id)
              )
            )}
          </div>
        </div>

        {/* Provocative Specific-Number Share Copy Preview */}
        <div className="mt-3.5 rounded-2xl bg-slate-900/[0.04] px-3.5 py-2.5 text-[12px] leading-relaxed text-slate-700">
          “{summary.shareCopy}”
        </div>

        {/* Feedback Toast */}
        {(copyFeedback || shareHint) && (
          <div className="mt-2.5 text-center text-[12px] font-medium text-[#2653D4]">
            {copyFeedback || shareHint}
          </div>
        )}

        {/* Action Buttons (Hidden briefly only during Clean Screenshot Mode) */}
        {!screenshotCleanMode && (
          <div className="mt-4 flex flex-col gap-2.5">
            {/* Primary Largest Button: Instant Zero-Cost Restart */}
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="spring-btn flex min-h-[54px] w-full items-center justify-center rounded-2xl bg-[#1D1D1F] px-5 text-[17px] font-semibold tracking-tight text-white shadow-lg shadow-slate-900/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5BFF]"
            >
              再来一局
            </button>

            {/* Secondary Row: Copy Provocative Copy + Screenshot Share */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="spring-btn flex min-h-[48px] items-center justify-center rounded-2xl border border-slate-900/8 bg-white/80 px-3 text-[14px] font-semibold text-[#1D1D1F] shadow-sm hover:bg-white focus-visible:outline-2 focus-visible:outline-[#2D5BFF]"
              >
                一键复制文案
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="spring-btn flex min-h-[48px] items-center justify-center rounded-2xl border border-[#2D5BFF]/18 bg-[#2D5BFF]/[0.08] px-3 text-[14px] font-semibold text-[#2653D4] shadow-sm hover:bg-[#2D5BFF]/[0.13] focus-visible:outline-2 focus-visible:outline-[#2D5BFF]"
              >
                截图分享挑战
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tier-4 Manual Long-Press Copy Sheet if Clipboard is restricted in container */}
      {manualCopyText && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-5"
          onClick={() => setManualCopyText(null)}
        >
          <div
            className="ios-glass-strong animate-spring-pop w-full max-w-[360px] rounded-[26px] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[15px] font-semibold text-[#1D1D1F]">
              长按下方文字手动复制
            </div>
            <div className="selectable-copy mt-3 rounded-xl bg-white/80 p-3 text-[13px] leading-relaxed text-slate-800 ring-1 ring-slate-900/10">
              {manualCopyText}
            </div>
            <button
              type="button"
              onClick={() => setManualCopyText(null)}
              className="spring-btn mt-4 flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#1D1D1F] text-[14px] font-semibold text-white"
            >
              完成
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
