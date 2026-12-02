import { useMemo } from 'react';
import {
  AlertTriangle,
  Bomb,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Flame,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Shield,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wind,
  XCircle,
  Zap,
} from 'lucide-react';
import { RaceTelemetry, SUB_ITEMS, SubItemType } from '../game/types';
import { formatRaceTime } from '../utils/formatTime';

export interface TouchDragIndicator {
  active: boolean;
  startX: number;
  startY: number;
  currentX: number;
  steerAnalog: number;
}

interface RaceHudProps {
  telemetry: RaceTelemetry;
  minimapPoints: { x: number; y: number }[];
  muted: boolean;
  dockCollapsed: boolean;
  touchDrag: TouchDragIndicator;
  showBestGhost: boolean;
  showLastGhost: boolean;
  isFullscreen: boolean;
  onToggleDock: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onReturnMenu: () => void;
  onUseSubItem: () => void;
  onSelectQuizLane: (laneIndex: number) => void;
  onToggleFullscreen: () => void;
}

function SubItemIcon({ type, className = 'h-6 w-6' }: { type: SubItemType; className?: string }) {
  switch (type) {
    case 'boost':
      return <Flame className={`${className} text-amber-400`} />;
    case 'laser':
      return <Zap className={`${className} text-red-400`} />;
    case 'spread_missile':
      return <Sparkles className={`${className} text-rose-400`} />;
    case 'leader_bomb':
      return <Crosshair className={`${className} text-orange-400`} />;
    case 'mine':
      return <Bomb className={`${className} text-purple-400`} />;
    case 'glow_boost':
      return <Sun className={`${className} text-yellow-300`} />;
    case 'hover_glide':
      return <Wind className={`${className} text-teal-300`} />;
    case 'shield':
      return <Shield className={`${className} text-cyan-400`} />;
    case 'emp':
      return <Radio className={`${className} text-sky-400`} />;
  }
}

export function RaceHud({
  telemetry,
  minimapPoints,
  muted,
  dockCollapsed,
  touchDrag,
  showBestGhost,
  showLastGhost,
  isFullscreen,
  onToggleDock,
  onToggleMute,
  onTogglePause,
  onRestart,
  onReturnMenu,
  onUseSubItem,
  onSelectQuizLane,
  onToggleFullscreen,
}: RaceHudProps) {
  const pathD = useMemo(() => {
    if (minimapPoints.length === 0) return '';
    return (
      minimapPoints
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${(p.x * 100).toFixed(1)} ${(p.y * 100).toFixed(1)}`)
        .join(' ') + ' Z'
    );
  }, [minimapPoints]);

  const isActiveRace = telemetry.phase === 'racing' || telemetry.phase === 'countdown';
  const isFinishing = telemetry.phase === 'finishing';
  const isTimeAttack = telemetry.gameMode === 'time_attack';
  const stopProp = (e: React.PointerEvent) => e.stopPropagation();
  const heldMeta = !isTimeAttack && telemetry.heldItem ? SUB_ITEMS[telemetry.heldItem] : null;
  const activeQuiz = telemetry.activeQuiz;
  const quizFeedback = telemetry.quizFeedback;
  const hitAlert = telemetry.hitAlert;
  const manualGaugeRatio = Math.max(0, Math.min(1, telemetry.manualGauge));
  const manualGaugeFull = manualGaugeRatio >= 0.999;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* Screen-edge impact border pulse when machine is hit or spinning */}
      {hitAlert && isActiveRace && (
        <div
          className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-150"
          style={{
            boxShadow: `inset 0 0 64px 10px ${hitAlert.accentHex}66`,
          }}
        />
      )}
      {/* Peripheral supersonic dash glow when boosting */}
      {!hitAlert && telemetry.isAccelerating && isActiveRace && (
        <div
          className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-150"
          style={{
            boxShadow: 'inset 0 0 54px 8px rgba(56, 189, 248, 0.28)',
          }}
        />
      )}
      {/* Subtle Horizontal Drag Steering Indicator (only while dragging) */}
      {touchDrag.active && isActiveRace && Math.abs(touchDrag.steerAnalog) > 0.04 && (
        <div
          className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-1/2"
          style={{ left: touchDrag.startX, top: touchDrag.startY }}
        >
          <div className="relative flex h-9 w-32 items-center justify-center rounded-full border border-cyan-400/35 bg-[#070b14]/60">
            <div className="h-0.5 w-22 bg-white/15" />
            <div
              className="absolute h-4 w-4 rounded-full border border-cyan-300 bg-cyan-400/40"
              style={{
                transform: `translateX(${Math.max(-48, Math.min(48, touchDrag.currentX - touchDrag.startX))}px)`,
              }}
            />
          </div>
        </div>
      )}

      {/* Top Row: Left Telemetry + Item Slot (or Ghost Legend in TA) | Top-Right Minimap */}
      <div className="flex items-start justify-between gap-2.5 sm:gap-4">
        {/* Top-Left Telemetry & Held Item Slot */}
        <div className="flex flex-wrap sm:flex-col items-start gap-2 shrink-0">
          <div
            onPointerDown={stopProp}
            className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/10 bg-[#070b14]/88 px-3.5 py-2 text-slate-100 shadow-lg"
          >
            {isTimeAttack ? (
              <div className="flex items-baseline gap-1.5 pr-2.5 border-r border-white/10">
                <span className="font-display text-xs sm:text-sm font-bold tracking-wider text-amber-400">
                  TA
                </span>
              </div>
            ) : (
              <div className="flex items-baseline gap-1 pr-2.5 border-r border-white/10">
                <span className="text-[10px] font-medium tracking-wider text-slate-400">POS</span>
                <span className="font-display text-xl sm:text-2xl font-bold text-cyan-400 font-mono-num">
                  {telemetry.rank}
                </span>
                <span className="text-[11px] text-slate-400 font-mono-num">/{telemetry.totalRacers}</span>
              </div>
            )}

            <div className="flex items-baseline gap-1 sm:pr-2.5 sm:border-r sm:border-white/10">
              <span className="text-[10px] font-medium tracking-wider text-slate-400">LAP</span>
              <span className="font-display text-xl sm:text-2xl font-bold text-white font-mono-num">
                {telemetry.lap}
              </span>
              <span className="text-[11px] text-slate-400 font-mono-num">/{telemetry.totalLaps}</span>
            </div>

            <div className="hidden md:flex flex-col text-[11px]">
              <div className="flex items-center justify-between gap-2.5">
                <span className="text-slate-400">TIME</span>
                <span className="font-mono-num font-semibold text-white">
                  {formatRaceTime(isTimeAttack ? telemetry.totalRaceMs : telemetry.currentLapMs)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2.5">
                <span className="text-slate-400">BEST</span>
                <span className="font-mono-num font-medium text-amber-400">
                  {formatRaceTime(telemetry.bestLapMs ?? telemetry.allTimeBestLapMs)}
                </span>
              </div>
            </div>
          </div>

          {/* Time Attack Ghost Legend & Live Delta Time */}
          {isTimeAttack &&
            (telemetry.bestGhostDeltaMs !== null ||
              (telemetry.hasBestGhost && showBestGhost) ||
              (telemetry.hasLastGhost && showLastGhost)) && (
              <div className="flex flex-wrap items-center gap-2">
                {telemetry.bestGhostDeltaMs !== null && (
                  <div
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono-num text-xs font-bold shadow-md ${
                      telemetry.bestGhostDeltaMs <= 0
                        ? 'border-emerald-400/50 bg-[#051a14]/90 text-emerald-300'
                        : 'border-rose-400/50 bg-[#1a070c]/90 text-rose-300'
                    }`}
                  >
                    <span className="font-display text-[10px] tracking-wider opacity-85">VS BEST</span>
                    <span>
                      {telemetry.bestGhostDeltaMs > 0 ? '+' : ''}
                      {(telemetry.bestGhostDeltaMs / 1000).toFixed(2)}s
                    </span>
                  </div>
                )}
                {((telemetry.hasBestGhost && showBestGhost) ||
                  (telemetry.hasLastGhost && showLastGhost)) && (
                  <div className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-[#070b14]/84 px-2.5 py-1 text-[10px] font-mono-num text-slate-300">
                    {telemetry.hasBestGhost && showBestGhost && (
                      <span className="flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-amber-400" />
                        <span>BEST</span>
                      </span>
                    )}
                    {telemetry.hasLastGhost && showLastGhost && (
                      <span className="flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-sky-400" />
                        <span>LAST</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

          {/* Held Item Button (Hidden in Time Attack) */}
          {!isTimeAttack && (
            <button
              type="button"
              onPointerDown={stopProp}
              onClick={onUseSubItem}
              disabled={!heldMeta}
              className={`pointer-events-auto relative overflow-hidden flex items-center gap-2.5 rounded-xl border px-3 py-1.5 sm:py-2 text-left shadow-lg transition-transform ${
                heldMeta
                  ? 'bg-[#081020]/95 hover:scale-[1.03] active:scale-95 cursor-pointer'
                  : 'border-white/10 bg-[#070b14]/82 opacity-80 cursor-default'
              }`}
              style={
                heldMeta
                  ? {
                      borderColor: heldMeta.accentHex,
                      boxShadow: `0 0 18px ${heldMeta.accentHex}33`,
                    }
                  : undefined
              }
              title="アイテムを使用 (タップ / クリック / ↑ / ↓ / E / Space / 上下フリック)"
            >
              <div
                className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border bg-slate-950/90"
                style={{ borderColor: heldMeta ? `${heldMeta.accentHex}66` : 'rgba(255,255,255,0.1)' }}
              >
                {heldMeta ? (
                  <SubItemIcon type={heldMeta.type} className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                ) : (
                  <span className="text-xs font-medium text-slate-500">—</span>
                )}
              </div>
              <div className="flex flex-col leading-tight">
                <span className="font-mono-num text-[10px] font-semibold tracking-wider text-slate-400 whitespace-nowrap">
                  {heldMeta
                    ? `ITEM · ${Math.max(1, Math.ceil(telemetry.heldItemRemainingSec))}s`
                    : telemetry.shieldActive
                      ? 'SHIELD ACTIVE'
                      : 'ITEM SLOT'}
                </span>
                <span className="font-display text-xs sm:text-sm font-bold text-white whitespace-nowrap">
                  {heldMeta ? heldMeta.name : telemetry.shieldActive ? 'Aegis Shield' : 'No Item'}
                </span>
              </div>
              {heldMeta && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 left-0 h-0.5 transition-all duration-100"
                  style={{
                    width: `${Math.max(0, Math.min(100, (telemetry.heldItemRemainingSec / 8) * 100))}%`,
                    backgroundColor: heldMeta.accentHex,
                  }}
                />
              )}
            </button>
          )}
        </div>

        {/* Top-Right Minimap & Fullscreen Toggle */}
        <div className="flex items-start gap-2 shrink-0">
          <div
            onPointerDown={stopProp}
            className="hidden sm:flex flex-col items-center rounded-xl border border-white/10 bg-[#070b14]/88 p-2.5 shadow-lg shrink-0"
          >
            <svg viewBox="0 0 100 100" className="h-24 w-24">
              {pathD && (
                <>
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="5.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#0ea5e9"
                    strokeOpacity="0.65"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </>
              )}
              {telemetry.markers.map((m) => (
                <circle
                  key={m.id}
                  cx={m.x * 100}
                  cy={m.y * 100}
                  r={m.isPlayer ? 4.2 : 3.0}
                  fill={m.isPlayer ? '#22d3ee' : m.color}
                  stroke="#05070e"
                  strokeWidth="1.2"
                />
              ))}
            </svg>
          </div>

          <button
            type="button"
            onPointerDown={stopProp}
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? '全画面表示を終了' : '全画面表示にする'}
            title={isFullscreen ? '全画面解除' : '全画面表示（アドレスバー非表示）'}
            className={`pointer-events-auto flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border shadow-lg transition-colors cursor-pointer shrink-0 ${
              isFullscreen
                ? 'border-cyan-400/60 bg-cyan-500/18 text-cyan-300 hover:border-cyan-300'
                : 'border-white/15 bg-[#070b14]/88 text-slate-200 hover:border-cyan-400/60 hover:text-white'
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4 text-cyan-400" />
            )}
          </button>
        </div>
      </div>

      {/* Horizontally Dead-Center & Upper-Center Quiz / Feedback Overlay */}
      <div className="pointer-events-none fixed left-1/2 top-16 sm:top-[13%] z-20 flex w-[min(94vw,42rem)] -translate-x-1/2 flex-col items-center gap-2">
        {activeQuiz && (
          <>
            {/* Centered Circular Frame with Large Countdown Number Only */}
            <div className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border-2 border-cyan-400/80 bg-[#050914]/94 shadow-[0_0_24px_rgba(6,182,212,0.42)]">
              <span className="font-mono-num text-2xl sm:text-3xl font-bold leading-none text-white">
                {Math.max(1, Math.ceil(activeQuiz.etaSeconds))}
              </span>
            </div>

            <div className="w-full rounded-2xl border border-cyan-400/45 bg-[#070b14]/92 px-4 py-3 shadow-2xl">
              <div className="flex items-center justify-between gap-3 text-[11px] font-mono-num">
                <span className="font-semibold tracking-wider text-cyan-400">
                  QUIZ GATE
                </span>
                <span className="text-slate-400">
                  正答 {telemetry.quizCorrectCount}
                  {telemetry.quizStreak >= 2 && (
                    <span className="text-amber-300 font-bold"> · {telemetry.quizStreak}連続</span>
                  )}
                  {' · '}獲得パーツ {telemetry.earnedCards.length}個
                </span>
              </div>

              <p className="mt-1.5 text-center text-sm sm:text-base font-bold leading-snug text-white">
                {activeQuiz.questionText}
              </p>

              {activeQuiz.showLanes ? (
                <div className="mt-2.5 grid grid-cols-4 gap-1.5 sm:gap-2">
                  {activeQuiz.lanes.map((lane) => {
                    const isPlayerLane = activeQuiz.playerLaneIndex === lane.laneIndex;
                    const itemMeta = SUB_ITEMS[lane.itemKind];
                    return (
                      <button
                        key={lane.laneIndex}
                        type="button"
                        onPointerDown={stopProp}
                        onClick={() => onSelectQuizLane(lane.laneIndex)}
                        className={`pointer-events-auto min-w-0 flex flex-col justify-start rounded-lg border px-1.5 sm:px-2 py-2 text-left transition-colors cursor-pointer ${
                          isPlayerLane
                            ? 'border-cyan-300 bg-cyan-500/24 ring-1 ring-cyan-300/60'
                            : 'border-white/15 bg-slate-900/85 hover:border-white/35'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1 text-[10px] font-mono-num">
                          <span className={isPlayerLane ? 'font-bold text-cyan-200' : 'text-slate-400'}>
                            L{lane.laneIndex + 1}
                          </span>
                          {!isTimeAttack && (
                            <span
                              className="flex items-center gap-0.5 font-bold"
                              style={{ color: itemMeta.accentHex }}
                            >
                              <SubItemIcon type={lane.itemKind} className="h-3 w-3" />
                              <span className="hidden sm:inline">{itemMeta.shortLabel}</span>
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-1 w-full items-center justify-center text-center text-[10.5px] sm:text-xs font-bold leading-snug text-white [overflow-wrap:anywhere] whitespace-normal">
                          {lane.termName}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-1.5 text-center text-[11px] text-slate-400">
                  まもなく4レーンに選択肢が表示されます…
                </div>
              )}
            </div>
          </>
        )}

        {hitAlert && (
          <div
            className="flex items-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xl"
            style={{
              borderColor: hitAlert.accentHex,
              backgroundColor: 'rgba(20, 8, 12, 0.94)',
              boxShadow: `0 0 24px ${hitAlert.accentHex}44`,
            }}
          >
            <AlertTriangle className="h-4.5 w-4.5 shrink-0" style={{ color: hitAlert.accentHex }} />
            <span>{hitAlert.source}</span>
          </div>
        )}

        {telemetry.incomingThreat && (
          <div
            className={`flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-bold tracking-wider shadow-lg ${
              telemetry.incomingThreat === 'satellite'
                ? 'border-orange-400/75 bg-[#241004]/94 text-orange-200'
                : 'border-red-500/65 bg-[#1e060b]/92 text-red-200'
            }`}
          >
            <AlertTriangle
              className={`h-3.5 w-3.5 shrink-0 ${
                telemetry.incomingThreat === 'satellite' ? 'text-orange-400' : 'text-red-400'
              }`}
            />
            <span>
              {telemetry.incomingThreat === 'satellite'
                ? 'SATELLITE LASER 照準中 · DODGE!'
                : telemetry.incomingThreat === 'laser'
                  ? 'PLASMA LASER 後方接近 · WARNING'
                  : 'SPREAD MISSILE 接近中 · INCOMING'}
            </span>
          </div>
        )}

        {!activeQuiz && telemetry.eventNotice && !hitAlert && (
          <div className="rounded-lg border border-cyan-400/35 bg-[#070b14]/90 px-3.5 py-1 text-xs font-semibold text-cyan-200">
            {telemetry.eventNotice}
          </div>
        )}
      </div>

      {/* Center Status Prompts (Countdown, Finishing Celebration, or Pause Modal) */}
      <div className="flex flex-1 items-center justify-center">
        {telemetry.phase === 'countdown' && (
          <div className="text-center">
            <div className="font-display text-7xl sm:text-8xl font-bold tracking-tight text-cyan-400 drop-shadow-[0_4px_24px_rgba(6,182,212,0.55)] font-mono-num">
              {telemetry.countdownValue > 0 ? telemetry.countdownValue : 'GO'}
            </div>
            <p className="mt-2 text-xs tracking-widest text-slate-300">
              自動アクセル · ← → / ドラッグでハンドル · 正答レーンでターボ＆パーツ獲得
            </p>
          </div>
        )}

        {isFinishing && (
          <div className="text-center">
            <div className="font-display text-6xl sm:text-7xl font-bold tracking-wider text-amber-300 drop-shadow-[0_6px_28px_rgba(251,191,36,0.6)]">
              FINISH!
            </div>
            <div className="mt-1.5 font-display text-xl sm:text-2xl font-bold tracking-wide text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
              {isTimeAttack
                ? 'TIME ATTACK COMPLETE'
                : telemetry.rank === 1
                  ? '1ST PLACE · VICTORY'
                  : telemetry.rank === 2
                    ? '2ND PLACE'
                    : telemetry.rank === 3
                      ? '3RD PLACE'
                      : `${telemetry.rank}TH PLACE`}
            </div>
          </div>
        )}

        {telemetry.phase === 'paused' && (
          <div
            onPointerDown={stopProp}
            className="pointer-events-auto w-full max-w-sm rounded-2xl border border-white/15 bg-[#070b14]/95 p-6 text-center shadow-2xl"
          >
            <h2 className="font-display text-2xl font-bold tracking-wide text-white">
              RACE PAUSED
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              レースを一時停止しています
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-cyan-400 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                レースを再開
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                最初からやり直す
              </button>
              <button
                type="button"
                onClick={onReturnMenu}
                className="rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-slate-400 transition-colors hover:text-white cursor-pointer"
              >
                マシン選択に戻る
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Minimal Bottom Speed & Utility Dock */}
      <div className="flex flex-col items-center gap-1.5">
        {/* Persistent Answer Review Banner (visible at bottom even while next question is shown) */}
        {!isFinishing && quizFeedback && (
          quizFeedback.correct ? (
            <div className="flex max-w-[min(94vw,38rem)] items-center gap-2.5 rounded-xl border border-emerald-400/55 bg-[#051a14]/94 px-4 py-2 text-xs sm:text-sm font-bold text-emerald-200 shadow-xl">
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-400" />
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-emerald-300">正解！</span>
                <span aria-hidden="true" className="text-emerald-500">·</span>
                <span className="text-white">
                  正答は「<span className="text-amber-300">{quizFeedback.termName}</span>」
                </span>
                {quizFeedback.message && (
                  <>
                    <span aria-hidden="true" className="text-emerald-500">·</span>
                    <span className="text-xs font-semibold text-emerald-200/90">{quizFeedback.message}</span>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="flex max-w-[min(94vw,36rem)] items-center gap-2.5 rounded-xl border border-red-400/55 bg-[#1a060a]/94 px-4 py-2 text-xs sm:text-sm font-bold text-red-200 shadow-xl">
              <XCircle className="h-4.5 w-4.5 shrink-0 text-red-400" />
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-red-300">誤答スピン</span>
                <span aria-hidden="true" className="text-red-500">·</span>
                <span className="text-white">
                  正解は「<span className="text-amber-300">{quizFeedback.termName}</span>」
                </span>
              </div>
            </div>
          )
        )}

        {/* Mobile Portrait Compact Race Progress / Standings Bar (< sm) */}
        {isActiveRace && telemetry.standings.length > 0 && (
          <div className="sm:hidden flex w-[min(92vw,22rem)] items-center gap-2 rounded-lg border border-white/10 bg-[#070b14]/86 px-2.5 py-1.5 shadow-md">
            <span className="font-mono-num text-[10px] font-bold text-slate-400 shrink-0">
              L{telemetry.lap}/{telemetry.totalLaps}
            </span>
            <div className="relative h-2 flex-1 rounded-full bg-slate-800/95">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-cyan-500/25"
                style={{
                  width: `${Math.round((telemetry.standings.find((s) => s.isPlayer)?.progressNorm ?? 0) * 100)}%`,
                }}
              />
              {/* Lap division ticks */}
              {telemetry.totalLaps === 2 ? (
                <span className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-px bg-white/15" />
              ) : (
                <>
                  <span className="pointer-events-none absolute top-0 bottom-0 left-1/3 w-px bg-white/15" />
                  <span className="pointer-events-none absolute top-0 bottom-0 left-2/3 w-px bg-white/15" />
                </>
              )}
              {isTimeAttack && showBestGhost && telemetry.bestGhostProgressNorm !== null && (
                <span
                  aria-label="Best Ghost Position"
                  className="absolute top-1/2 z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#05070e] bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.85)] transition-all duration-100"
                  style={{
                    left: `${Math.max(2, Math.min(98, telemetry.bestGhostProgressNorm * 100))}%`,
                  }}
                />
              )}
              {telemetry.standings.map((s) => (
                <span
                  key={s.id}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-100 ${
                    s.isPlayer
                      ? 'z-20 h-3 w-3 border-2 border-white shadow-[0_0_8px_rgba(34,211,238,0.85)]'
                      : 'h-2 w-2 border border-[#05070e]'
                  }`}
                  style={{
                    left: `${Math.max(2, Math.min(98, s.progressNorm * 100))}%`,
                    backgroundColor: s.isPlayer ? '#22d3ee' : s.accentHex,
                  }}
                />
              ))}
            </div>
            {!isTimeAttack && (
              <span className="font-mono-num text-[10px] font-bold text-cyan-300 shrink-0">
                {telemetry.rank}位
              </span>
            )}
          </div>
        )}

        <div onPointerDown={stopProp} className="pointer-events-auto flex flex-col items-center">
          <button
            type="button"
            onClick={onToggleDock}
            className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/10 bg-[#070b14]/90 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
            title="HUDの表示/非表示 (H)"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>HUDを表示</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>HUDを格納</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="flex flex-col rounded-xl border border-white/10 bg-[#070b14]/90 px-5 py-2.5 shadow-xl">
              <div className="flex items-center justify-center gap-4">
                {/* Speedometer */}
                <div className="flex items-baseline gap-1.5 pr-4 border-r border-white/10 min-w-[116px]">
                  <span
                    className={`font-display text-3xl font-bold tracking-tight font-mono-num ${
                      telemetry.isAccelerating ? 'text-amber-400' : 'text-white'
                    }`}
                  >
                    {telemetry.speedKmh}
                  </span>
                  <span className="text-[11px] font-semibold text-cyan-400">KM/H</span>
                </div>

                {/* Active Status Readout */}
                <div className="flex items-center gap-2 pr-4 border-r border-white/10 text-xs">
                  {telemetry.hoverActive ? (
                    <span className="font-semibold text-teal-300">AERO FLOAT</span>
                  ) : telemetry.glowActive ? (
                    <span className="font-semibold text-yellow-300">HYPER GLOW</span>
                  ) : telemetry.isAccelerating ? (
                    <span className="font-semibold text-amber-400">TURBO BOOST</span>
                  ) : telemetry.shieldActive ? (
                    <span className="font-semibold text-cyan-400">AEGIS SHIELD</span>
                  ) : (
                    <span className="text-slate-400">AUTO DRIVE</span>
                  )}
                </div>

                {/* Utility Buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
                    aria-label={muted ? 'ミュート解除' : 'ミュート'}
                    title={muted ? 'サウンドON' : 'ミュート'}
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={onTogglePause}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
                    aria-label="一時停止"
                    title="一時停止 (Esc)"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Unnamed Manual Steering Gauge Bar (no text label) */}
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/95">
                <div
                  className={`h-full transition-all duration-100 ${
                    manualGaugeFull
                      ? 'bg-gradient-to-r from-cyan-300 via-amber-300 to-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]'
                      : 'bg-gradient-to-r from-cyan-500 to-sky-300'
                  }`}
                  style={{ width: `${Math.round(manualGaugeRatio * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
