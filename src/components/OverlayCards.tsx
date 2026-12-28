import React from 'react';
import type { SafeAreaInsets } from '../platform/doubridge';

export interface IslandBanner {
  id: number;
  kicker: string;
  title: string;
  accent?: 'gold' | 'cobalt' | 'prism';
}

interface DynamicIslandToastProps {
  banner: IslandBanner | null;
  safeArea: SafeAreaInsets;
}

export const DynamicIslandToast: React.FC<DynamicIslandToastProps> = ({ banner, safeArea }) => {
  if (!banner) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
      style={{ top: `${Math.max(118, safeArea.top + 114)}px` }}
    >
      <div
        key={banner.id}
        className="ios-glass-dark animate-island-drop flex items-center gap-3 rounded-full px-4 py-2 text-white"
      >
        <span
          className={`h-2 w-2 rounded-full ${
            banner.accent === 'gold'
              ? 'bg-[#F5D072]'
              : banner.accent === 'prism'
                ? 'bg-[#B9D4FF]'
                : 'bg-[#7BA4FF]'
          }`}
        />
        <div className="flex items-baseline gap-2 text-[13px]">
          <span className="text-white/65">{banner.kicker}</span>
          <span className="font-semibold tracking-tight text-white">{banner.title}</span>
        </div>
      </div>
    </div>
  );
};

interface GreedChoiceCardProps {
  visible: boolean;
  safeBonus: number;
  onChooseSafe: () => void;
  onChooseRisk: () => void;
  safeArea: SafeAreaInsets;
}

export const GreedChoiceCard: React.FC<GreedChoiceCardProps> = ({
  visible,
  safeBonus,
  onChooseSafe,
  onChooseRisk,
  safeArea,
}) => {
  if (!visible) return null;
  return (
    <div
      className="fixed inset-x-0 z-30 flex justify-center px-4"
      style={{ bottom: `${Math.max(92, safeArea.bottom + 84)}px` }}
    >
      <div
        role="dialog"
        aria-label="贪心抉择"
        className="ios-glass-strong animate-spring-pop w-full max-w-[420px] rounded-[26px] p-4"
      >
        <div className="mb-3 flex items-baseline justify-between">
          <div className="text-[15px] font-semibold tracking-tight text-[#1D1D1F]">
            高能手感时刻 · 怎么选？
          </div>
          <div className="text-[12px] text-slate-500">见好就收 or 冲刺翻倍</div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onChooseSafe}
            className="spring-btn flex min-h-[54px] flex-col items-center justify-center rounded-2xl bg-slate-900/[0.06] px-3 py-2.5 text-[#1D1D1F] hover:bg-slate-900/[0.1] focus-visible:outline-2 focus-visible:outline-[#2D5BFF]"
          >
            <span className="text-[14px] font-semibold">见好就收</span>
            <span className="tabular-nums text-[12px] font-medium text-slate-600">
              稳拿 +{safeBonus} 分
            </span>
          </button>

          <button
            type="button"
            onClick={onChooseRisk}
            className="gold-metallic-bg spring-btn flex min-h-[54px] flex-col items-center justify-center rounded-2xl px-3 py-2.5 text-[#1E1404] focus-visible:outline-2 focus-visible:outline-[#B37918]"
          >
            <span className="text-[14px] font-bold">冲双倍 ×2</span>
            <span className="text-[12px] font-medium text-[#3D2807]/85">
              6.5秒翻倍 · 断连清零
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface ReviveModalProps {
  visible: boolean;
  countdownSec: number;
  score: number;
  bestScore: number;
  onAcceptRevive: () => void;
  onSkipToResult: () => void;
}

export const ReviveModal: React.FC<ReviveModalProps> = ({
  visible,
  countdownSec,
  score,
  bestScore,
  onAcceptRevive,
  onSkipToResult,
}) => {
  if (!visible) return null;
  const gap = bestScore > score ? bestScore - score : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/20 px-5">
      <div
        role="dialog"
        aria-label="续命加时机会"
        className="ios-glass-strong animate-spring-pop w-full max-w-[360px] rounded-[30px] p-6 text-center"
      >
        <div className="text-[12px] font-medium text-slate-500">
          时间到 · 额外冲刺机会
        </div>
        <div className="mt-1.5 text-[24px] font-bold tracking-tight text-[#1D1D1F]">
          {gap > 0 ? `只差 ${gap} 分破纪录` : '手感正热，再拉一波？'}
        </div>
        <div className="mt-1 tabular-nums text-[13px] text-slate-500">
          当前 {score.toLocaleString('zh-CN')} 分 · 剩余 {Math.max(0, countdownSec).toFixed(1)}s 选择
        </div>

        {/* Shrinking 3s decision bar */}
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/10">
          <div
            className="h-full rounded-full bg-[#2D5BFF] transition-transform duration-100 ease-linear"
            style={{
              width: '100%',
              transformOrigin: 'left center',
              transform: `scaleX(${Math.max(0, Math.min(1, countdownSec / 3))})`,
            }}
          />
        </div>

        <button
          type="button"
          onClick={onAcceptRevive}
          className="spring-btn mt-5 flex min-h-[54px] w-full items-center justify-center rounded-2xl bg-[#1D1D1F] px-5 text-[16px] font-semibold text-white shadow-lg shadow-slate-900/15"
        >
          续命 +3 秒冲刺
        </button>

        <button
          type="button"
          onClick={onSkipToResult}
          className="spring-btn mt-2.5 flex min-h-[44px] w-full items-center justify-center rounded-xl text-[14px] font-medium text-slate-500 hover:text-slate-800"
        >
          直接看结算海报
        </button>
      </div>
    </div>
  );
};
