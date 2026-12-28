import React from 'react';
import type { SafeAreaInsets } from '../platform/doubridge';
import type { NearMissHint } from '../game/rules';

export interface HudProps {
  score: number;
  bestScore: number;
  challengeScore: number | null;
  remainingSec: number;
  combo: number;
  comboMul: number;
  fever: boolean;
  gambleRiskSec: number;
  gamblePool: number;
  releasePercent: number;
  nearMiss: NearMissHint;
  nextHook: { gelName: string; remainingScore: number; isDaily: boolean } | null;
  hasStartedDrag: boolean;
  muted: boolean;
  onToggleMute: () => void;
  safeArea: SafeAreaInsets;
  activeGelName: string;
  heartbeatTick: number;
  scoreBumpKey: number;
}

export const GameHud: React.FC<HudProps> = ({
  score,
  bestScore,
  challengeScore,
  remainingSec,
  combo,
  comboMul,
  fever,
  gambleRiskSec,
  gamblePool,
  releasePercent,
  nearMiss,
  nextHook,
  hasStartedDrag,
  muted,
  onToggleMute,
  safeArea,
  activeGelName,
  heartbeatTick,
  scoreBumpKey,
}) => {
  const isLastFive = remainingSec > 0 && remainingSec <= 5.0 && hasStartedDrag;
  const targetRecord = challengeScore && challengeScore > 0 ? challengeScore : bestScore;
  const recordDelta = targetRecord > 0 ? score - targetRecord : null;
  const ghostMarkerPct =
    targetRecord > 0 ? Math.min(98, Math.max(8, Math.round((targetRecord / 4200) * 100))) : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Safe-Area HUD Bar (Unobtrusive, <= 12% viewport height) */}
      <div
        className="mx-auto flex w-full max-w-[540px] items-start justify-between px-4"
        style={{ paddingTop: `${Math.max(12, safeArea.top)}px` }}
      >
        {/* Left: Primary Score & Ghost Record Delta */}
        <div className="ios-glass rounded-2xl px-3.5 py-2 min-w-[116px]">
          <div className="text-[11px] font-medium tracking-tight text-slate-500">
            {activeGelName}
          </div>
          <div
            key={scoreBumpKey}
            data-testid="hud-score"
            className="tabular-nums text-[26px] leading-tight font-semibold tracking-tight text-[#1D1D1F] transition-transform duration-150"
          >
            {score.toLocaleString('zh-CN')}
          </div>
          {recordDelta !== null && (
            <div
              className={`tabular-nums text-[11px] font-medium ${
                recordDelta >= 0 ? 'text-[#A87114]' : 'text-slate-500'
              }`}
            >
              {recordDelta >= 0
                ? `${challengeScore ? '已反超' : '破纪录'} +${recordDelta}`
                : `${challengeScore ? '距好友' : '距纪录'} ${recordDelta}`}
            </div>
          )}
        </div>

        {/* Center: 30s Countdown (Scales & pulses in final 5 seconds) */}
        <div
          key={isLastFive ? heartbeatTick : 'steady'}
          data-testid="hud-timer"
          className={`ios-glass flex flex-col items-center justify-center rounded-2xl px-4 py-2 transition-transform duration-200 ${
            isLastFive ? 'scale-110 border-[#D65C44]/45' : ''
          }`}
        >
          <span className="text-[10px] font-medium text-slate-500">
            {isLastFive ? '最后冲刺' : '剩余时间'}
          </span>
          <span
            className={`tabular-nums text-[26px] leading-tight font-semibold tracking-tight ${
              isLastFive ? 'text-[#C9412A]' : 'text-[#1D1D1F]'
            }`}
          >
            {Math.max(0, remainingSec).toFixed(1)}s
          </span>
        </div>

        {/* Right: Sound Toggle (>= 44x44px hit target) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? '开启声音' : '静音'}
          title={muted ? '开启声音' : '静音'}
          className="ios-glass spring-btn pointer-events-auto flex h-11 w-11 items-center justify-center rounded-2xl text-[#1D1D1F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5BFF]"
        >
          {muted ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="22" y1="9" x2="16" y2="15" />
              <line x1="16" y1="9" x2="22" y2="15" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
        </button>
      </div>

      {/* Upper-Mid Live Combo & Fever Readout (Clear of central gel body) */}
      <div className="mx-auto mt-2 flex w-full max-w-[540px] flex-col items-center px-4">
        {combo >= 2 && (
          <div
            data-testid="hud-combo"
            className="animate-spring-pop flex items-baseline gap-2"
          >
            <span
              className={`tabular-nums text-[34px] leading-none font-bold tracking-tight ${
                fever ? 'gold-metallic-text' : 'text-[#1D1D1F]'
              }`}
            >
              {combo}
            </span>
            <span className="text-[13px] font-semibold text-slate-600">
              连击 · ×{comboMul.toFixed(1)}
            </span>
            {combo >= 20 ? (
              <span className="text-[13px] font-bold text-[#6E48C7]">
                超新星满载
              </span>
            ) : fever ? (
              <span className="text-[13px] font-bold text-[#B37918]">
                狂热双倍
              </span>
            ) : null}
          </div>
        )}

        {gambleRiskSec > 0 && (
          <div className="ios-glass-dark animate-spring-pop mt-1.5 flex items-center gap-2 rounded-full px-3.5 py-1 text-[12px] font-medium text-[#FCE6AA]">
            <span>双倍赌局中</span>
            <span className="tabular-nums font-semibold">
              {gambleRiskSec.toFixed(1)}s
            </span>
            <span className="text-white/60">·</span>
            <span className="tabular-nums text-white/90">
              风险池 +{gamblePool}
            </span>
          </div>
        )}
      </div>

      {/* Spacer keeping central >55% completely clear for the Nebula Gel */}
      <div className="flex-1" />

      {/* Bottom Safe-Area Release Meter, Ghost Record Line & Next Hook */}
      <div
        className="mx-auto w-full max-w-[540px] px-5"
        style={{ paddingBottom: `${Math.max(16, safeArea.bottom)}px` }}
      >
        {!hasStartedDrag && (
          <div className="animate-whisper mb-4 text-center">
            <div className="text-[14px] font-semibold tracking-tight text-slate-800">
              按住拖向光环 · 拉断星云丝
            </div>
            <div className="mt-0.5 text-[12px] text-slate-600">
              连续一笔画扫过光环与星核 · 30秒解压冲分
            </div>
          </div>
        )}

        <div className="ios-glass rounded-2xl px-4 py-2.5">
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-600">
              {nearMiss.active ? (
                <span
                  className={
                    nearMiss.urgency === 'record'
                      ? 'font-semibold text-[#B37918]'
                      : 'font-semibold text-[#2653D4]'
                  }
                >
                  {nearMiss.message}
                </span>
              ) : nextHook ? (
                <span>
                  下一解锁：{nextHook.gelName}
                  {nextHook.isDaily ? '（今日限定）' : ''}
                  {nextHook.remainingScore > 0 ? ` · 差 ${nextHook.remainingScore} 分` : ' · 即将触发'}
                </span>
              ) : (
                <span>解压释放度</span>
              )}
            </span>
            <span className="tabular-nums font-semibold text-[#1D1D1F]">
              {releasePercent}%
            </span>
          </div>

          {/* Slim Precision Progress Track with Ghost Record Line */}
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-900/10">
            <div
              className="relative h-full rounded-full transition-transform duration-200 ease-out"
              style={{
                width: '100%',
                transformOrigin: 'left center',
                transform: `scaleX(${Math.max(0.02, releasePercent / 100)})`,
                background: fever
                  ? 'linear-gradient(90deg, #D9A441 0%, #F7DF9B 55%, #C98B22 100%)'
                  : 'linear-gradient(90deg, #2D5BFF 0%, #6A95FF 100%)',
              }}
            >
              {(nearMiss.active || fever) && (
                <div className="animate-shimmer absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/75 to-transparent" />
              )}
            </div>

            {/* Ghost Record Line indicator on the progress rail */}
            {ghostMarkerPct !== null && (
              <div
                aria-label="历史最高分参照线"
                className="absolute top-0 bottom-0 w-[2px] bg-[#1D1D1F]/55"
                style={{ left: `${ghostMarkerPct}%` }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
