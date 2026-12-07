import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bomb,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronsDown,
  ChevronsUp,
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
import { QuizHudLayout } from '../utils/settings';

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
  quizHudLayout: QuizHudLayout;
  onToggleDock: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onReturnMenu: () => void;
  onUseSubItem: () => void;
  onSelectQuizLane: (laneIndex: number) => void;
  onToggleFullscreen: () => void;
  onToggleQuizHudLayout: () => void;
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
  quizHudLayout,
  onToggleDock,
  onToggleMute,
  onTogglePause,
  onRestart,
  onReturnMenu,
  onUseSubItem,
  onSelectQuizLane,
  onToggleFullscreen,
  onToggleQuizHudLayout,
}: RaceHudProps) {
  const pathD = useMemo(() => {
    if (minimapPoints.length === 0) return '';
    return (
      minimapPoints
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${(p.x * 100).toFixed(1)} ${(p.y * 100).toFixed(1)}`)
        .join(' ') + ' Z'
    );
  }, [minimapPoints]);

  const [viewport, setViewport] = useState(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 720 }
  );

  useEffect(() => {
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isLearningLayout = quizHudLayout === 'learning';
  const isWideDock = !isLearningLayout && viewport.width >= 900;
  const isShortViewport = viewport.height < 560;
  const isCompactWidth = viewport.width < 640;
  const isLargeViewport = viewport.width >= 1120 && viewport.height >= 700;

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

  const quizEta = activeQuiz ? Math.max(1, Math.ceil(activeQuiz.etaSeconds)) : 0;
  const etaRingSizeClass = isShortViewport || isCompactWidth
    ? 'h-6 w-6 text-xs border'
    : isLargeViewport
      ? 'h-10 w-10 text-lg border-2'
      : 'h-8 w-8 text-sm border-[1.5px]';
  const etaUrgencyClass =
    quizEta <= 2
      ? 'border-rose-400/90 bg-rose-950/80 text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.45)]'
      : quizEta <= 3
        ? 'border-amber-400/90 bg-amber-950/75 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.38)]'
        : 'border-cyan-400/80 bg-[#050914]/90 text-white shadow-[0_0_12px_rgba(6,182,212,0.35)]';

  const alertsOverlayContent = (
    <>
      {hitAlert && (
        <div
          className="flex items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs sm:text-sm font-bold text-white shadow-xl"
          style={{
            borderColor: hitAlert.accentHex,
            backgroundColor: isLearningLayout ? 'rgba(20, 8, 12, 0.94)' : 'rgba(20, 8, 12, 0.88)',
            boxShadow: `0 0 24px ${hitAlert.accentHex}44`,
          }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: hitAlert.accentHex }} />
          <span>{hitAlert.source}</span>
        </div>
      )}

      {telemetry.incomingThreat && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-1 text-[11px] sm:text-xs font-bold tracking-wider shadow-lg ${
            telemetry.incomingThreat === 'satellite'
              ? 'border-orange-400/75 bg-[#241004]/90 text-orange-200'
              : 'border-red-500/65 bg-[#1e060b]/88 text-red-200'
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
        <div className="rounded-lg border border-cyan-400/35 bg-[#070b14]/86 px-3 py-1 text-[11px] sm:text-xs font-semibold text-cyan-200">
          {telemetry.eventNotice}
        </div>
      )}
    </>
  );

  // Classic Learning-focused Quiz Overlay (Previous centered design, question area tappable to switch)
  const learningQuizOverlayContent = (
    <>
      {activeQuiz && (
        <>
          <div className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border-2 border-cyan-400/80 bg-[#050914]/94 shadow-[0_0_24px_rgba(6,182,212,0.42)]">
            <span className="font-mono-num text-2xl sm:text-3xl font-bold leading-none text-white">
              {quizEta}
            </span>
          </div>

          <div className="w-full rounded-2xl border border-cyan-400/45 bg-[#070b14]/92 px-4 py-3 shadow-2xl">
            <button
              type="button"
              onPointerDown={stopProp}
              onPointerUp={stopProp}
              onClick={onToggleQuizHudLayout}
              title="問題文タップで表示位置を切り替え（上部コース重視へ）"
              aria-label="問題文をタップしてコース重視レイアウトへ切り替え"
              className="pointer-events-auto block w-full cursor-pointer rounded-lg text-left transition-colors hover:bg-white/[0.04] active:bg-cyan-500/10"
            >
              <div className="flex items-center justify-between gap-3 text-[11px] font-mono-num">
                <span className="flex items-center gap-1 font-semibold tracking-wider text-cyan-400">
                  <span>QUIZ GATE</span>
                  <ChevronsUp className="h-3.5 w-3.5 text-cyan-300/70" />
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
            </button>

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
                      onPointerUp={stopProp}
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

      {alertsOverlayContent}
    </>
  );

  // Race-View Compact Top Quiz Overlay (question area tappable to switch back to learning mode)
  const raceViewQuizOverlayContent = (
    <>
      {activeQuiz && (
        <div
          className={`w-full rounded-xl sm:rounded-2xl border border-cyan-400/40 bg-[#060a14]/76 backdrop-blur-[3px] shadow-xl ${
            isShortViewport ? 'px-2.5 py-1.5' : 'px-3 py-2 sm:px-3.5 sm:py-2.5'
          }`}
        >
          <button
            type="button"
            onPointerDown={stopProp}
            onPointerUp={stopProp}
            onClick={onToggleQuizHudLayout}
            title="問題文タップで表示位置を切り替え（中央の学習重視へ）"
            aria-label="問題文をタップして学習重視レイアウトへ切り替え"
            className="pointer-events-auto block w-full cursor-pointer rounded-lg text-left transition-colors hover:bg-white/[0.04] active:bg-cyan-500/10"
          >
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono-num">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  aria-label={`残り ${quizEta} 秒`}
                  className={`flex shrink-0 items-center justify-center rounded-full font-mono-num font-bold leading-none transition-colors ${etaRingSizeClass} ${etaUrgencyClass}`}
                >
                  {quizEta}
                </div>
                <span className="flex items-center gap-1 font-semibold tracking-wider text-cyan-300 truncate">
                  <span>QUIZ GATE</span>
                  <ChevronsDown className="h-3.5 w-3.5 shrink-0 text-cyan-300/70" />
                </span>
              </div>
              <span className="text-slate-300/90 shrink-0">
                正答 {telemetry.quizCorrectCount}
                {telemetry.quizStreak >= 2 && (
                  <span className="text-amber-300 font-bold"> · {telemetry.quizStreak}連続</span>
                )}
                <span className="hidden xs:inline sm:inline">
                  {' · '}獲得パーツ {telemetry.earnedCards.length}個
                </span>
              </span>
            </div>

            <p
              className={`mt-1 text-center font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] ${
                isShortViewport
                  ? 'text-xs leading-tight'
                  : 'text-xs sm:text-sm md:text-[15px] leading-snug'
              }`}
            >
              {activeQuiz.questionText}
            </p>
          </button>

          {activeQuiz.showLanes ? (
            <div className={`grid grid-cols-4 gap-1 sm:gap-1.5 ${isShortViewport ? 'mt-1.5' : 'mt-2'}`}>
              {activeQuiz.lanes.map((lane) => {
                const isPlayerLane = activeQuiz.playerLaneIndex === lane.laneIndex;
                const itemMeta = SUB_ITEMS[lane.itemKind];
                return (
                  <button
                    key={lane.laneIndex}
                    type="button"
                    onPointerDown={stopProp}
                    onPointerUp={stopProp}
                    onClick={() => onSelectQuizLane(lane.laneIndex)}
                    className={`pointer-events-auto min-w-0 flex flex-col justify-start rounded-lg border px-1 sm:px-1.5 text-left transition-colors cursor-pointer ${
                      isShortViewport ? 'py-1' : 'py-1.5'
                    } ${
                      isPlayerLane
                        ? 'border-cyan-300 bg-cyan-500/28 ring-1 ring-cyan-300/60'
                        : 'border-white/15 bg-slate-900/72 hover:border-white/35'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-0.5 text-[9.5px] sm:text-[10px] font-mono-num">
                      <span className={isPlayerLane ? 'font-bold text-cyan-200' : 'text-slate-400'}>
                        L{lane.laneIndex + 1}
                      </span>
                      {!isTimeAttack && (
                        <span
                          className="flex items-center gap-0.5 font-bold"
                          style={{ color: itemMeta.accentHex }}
                        >
                          <SubItemIcon type={lane.itemKind} className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                          <span className="hidden lg:inline">{itemMeta.shortLabel}</span>
                        </span>
                      )}
                    </div>
                    <div
                      className={`mt-0.5 flex flex-1 w-full items-center justify-center text-center font-bold text-white [overflow-wrap:anywhere] whitespace-normal ${
                        isShortViewport
                          ? 'text-[10px] leading-tight'
                          : 'text-[10.5px] sm:text-[11.5px] leading-tight'
                      }`}
                    >
                      {lane.termName}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-1 text-center text-[10.5px] sm:text-[11px] text-slate-300/85">
              まもなく4レーンに選択肢が表示されます…
            </div>
          )}
        </div>
      )}

      {alertsOverlayContent}
    </>
  );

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

      {/* Top Row: Left Telemetry + Item Slot | Center Quiz Dock (on wide screens) | Right Minimap + Fullscreen */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left Telemetry & Held Item Slot */}
        <div className="flex flex-wrap sm:flex-col items-start gap-1.5 sm:gap-2 shrink-0">
          <div
            onPointerDown={stopProp}
            className="pointer-events-auto flex items-center gap-2 sm:gap-3 rounded-xl border border-white/10 bg-[#070b14]/84 px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-slate-100 shadow-lg"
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
              className={`pointer-events-auto relative overflow-hidden flex items-center gap-2 rounded-xl border px-2.5 py-1 sm:px-3 sm:py-1.5 text-left shadow-lg transition-transform ${
                heldMeta
                  ? 'bg-[#081020]/90 hover:scale-[1.03] active:scale-95 cursor-pointer'
                  : 'border-white/10 bg-[#070b14]/78 opacity-80 cursor-default'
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

        {/* Wide-screen Top-Center Sky Dock (Course-View mode): keeps middle track & gimmicks unobstructed */}
        {!isLearningLayout && isWideDock && isActiveRace && (
          <div className="pointer-events-none flex-1 min-w-0 flex justify-center px-1">
            <div className="flex w-full max-w-[43rem] flex-col items-center gap-1.5">
              {raceViewQuizOverlayContent}
            </div>
          </div>
        )}

        {/* Top-Right Minimap & Fullscreen Toggle */}
        <div className="flex items-start gap-2 shrink-0">
          <div
            onPointerDown={stopProp}
            className="hidden sm:flex flex-col items-center rounded-xl border border-white/10 bg-[#070b14]/86 p-2 shadow-lg shrink-0"
          >
            <svg
              viewBox="0 0 100 100"
              className={
                isLearningLayout
                  ? 'h-24 w-24'
                  : isShortViewport
                    ? 'h-14 w-14'
                    : 'h-20 w-20 lg:h-24 lg:w-24'
              }
            >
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

      {/* Learning Mode: Horizontally Dead-Center & Upper-Center Quiz / Feedback Overlay */}
      {isLearningLayout && isActiveRace && (
        <div className="pointer-events-none fixed left-1/2 top-16 sm:top-[13%] z-20 flex w-[min(94vw,42rem)] -translate-x-1/2 flex-col items-center gap-2">
          {learningQuizOverlayContent}
        </div>
      )}

      {/* Course-View Mode (Compact / Medium Viewport): Top-Anchored Quiz Overlay directly under top HUD */}
      {!isLearningLayout && !isWideDock && isActiveRace && (
        <div className="pointer-events-none z-20 mt-1.5 flex w-[min(95vw,40rem)] flex-col items-center gap-1.5 self-center">
          {raceViewQuizOverlayContent}
        </div>
      )}

      {/* Center / Upper-Center Status Prompts (Countdown, Finishing Celebration, or Pause Modal) */}
      <div
        className={`flex flex-1 justify-center ${
          telemetry.phase === 'countdown' && !isLearningLayout
            ? `items-start ${isShortViewport ? 'pt-[6vh]' : 'pt-[9vh] sm:pt-[11vh]'}`
            : 'items-center'
        }`}
      >
        {telemetry.phase === 'countdown' && (
          <div className="text-center">
            <div
              className={`font-display font-bold tracking-tight text-cyan-400 drop-shadow-[0_4px_24px_rgba(6,182,212,0.55)] font-mono-num ${
                isLearningLayout
                  ? 'text-7xl sm:text-8xl'
                  : isShortViewport
                    ? 'text-4xl'
                    : isCompactWidth
                      ? 'text-5xl'
                      : isLargeViewport
                        ? 'text-7xl'
                        : 'text-6xl'
              }`}
            >
              {telemetry.countdownValue > 0 ? telemetry.countdownValue : 'GO'}
            </div>
            <p
              className={
                isLearningLayout
                  ? 'mt-2 text-xs tracking-widest text-slate-300'
                  : 'mt-1.5 inline-block rounded-full bg-[#070b14]/60 px-3 py-0.5 text-[10.5px] sm:text-xs tracking-wider text-slate-200 backdrop-blur-[2px]'
              }
            >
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
