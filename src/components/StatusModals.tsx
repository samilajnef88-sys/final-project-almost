import { ArrowRight, DoorOpen } from 'lucide-react';
import type { GameOverSnapshot, MapId, VictorySnapshot } from '../types/game';
import { MAP_THEMES } from '../game/maps';
import { formatSurvivalTime } from '../game/rules';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenEntities: () => void;
  onReturnToTitle: () => void;
}

export function PauseModal({ onResume, onRestart, onOpenEntities, onReturnToTitle }: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
    >
      <div className="w-full max-w-sm bg-[#101318] border border-[#e8e6e1]/20 p-7 flex flex-col gap-5">
        <div>
          <h2 className="font-display text-4xl font-bold tracking-wide text-[#e8e6e1]">Paused</h2>
          <p className="text-xs text-[#9096a0] mt-1">Press Escape or P to jump back in.</p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="py-2.5 px-4 bg-[#d92632] hover:bg-[#ee313e] text-white text-sm font-semibold tracking-wide cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="py-2.5 px-4 bg-[#191e26] border border-[#e8e6e1]/18 hover:border-[#e8e6e1]/45 text-[#e8e6e1] text-sm font-medium cursor-pointer"
          >
            Restart Run
          </button>
          <button
            type="button"
            onClick={onOpenEntities}
            className="py-2.5 px-4 bg-[#191e26] border border-[#e8e6e1]/18 hover:border-[#e8e6e1]/45 text-[#e8e6e1] text-sm font-medium cursor-pointer"
          >
            View Entities
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="py-2.5 px-4 bg-transparent border border-[#e8e6e1]/14 hover:border-[#e8e6e1]/40 text-[#b5bac3] hover:text-white text-sm font-medium cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  snapshot: GameOverSnapshot;
  onRetry: () => void;
  onReturnToTitle: () => void;
}

export function GameOverModal({ snapshot, onRetry, onReturnToTitle }: GameOverModalProps) {
  const mapMeta = MAP_THEMES[snapshot.mapId];

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d0304]/92 p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Game Over"
    >
      <div className="fixed inset-0 vhs-scanlines opacity-55 pointer-events-none" />
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(217,38,50,0.22) 0%, rgba(12,2,3,0.92) 70%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md bg-[#110a0b] border border-[#d92632]/45 p-7 flex flex-col items-center gap-5 animate-horror-shake">
        <div className="text-center">
          <h2 className="font-display text-5xl font-bold tracking-wider text-[#f0323f]">
            CAUGHT
          </h2>
          <p className="text-sm text-[#d4b8ba] mt-1">
            Claimed by <span className="text-white font-semibold">{snapshot.killerName}</span> in {mapMeta.name}
          </p>
        </div>

        <div className="relative w-40 h-40 bg-black border-2 border-[#d92632]/75 overflow-hidden">
          <img
            src={snapshot.killerImageDataUrl}
            alt={snapshot.killerName}
            className="w-full h-full object-contain scale-110"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 vhs-scanlines opacity-40 pointer-events-none" />
        </div>

        <div className="w-full grid grid-cols-5 gap-1.5 text-center border-y border-[#e8e6e1]/12 py-3.5">
          <div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#e8e6e1]">
              {formatSurvivalTime(snapshot.survivedSeconds)}
            </div>
            <div className="text-[10px] text-[#9b8d8f] mt-0.5">Survived</div>
          </div>
          <div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#e8e6e1]">
              {snapshot.mode === 'escape' || snapshot.mode === 'multiplayer'
                ? `${snapshot.keysCollected}/${snapshot.keysRequired}`
                : formatSurvivalTime(snapshot.bestSeconds)}
            </div>
            <div className="text-[10px] text-[#9b8d8f] mt-0.5">
              {snapshot.mode === 'escape' || snapshot.mode === 'multiplayer'
                ? 'Keys'
                : snapshot.isNewRecord
                  ? 'New Best'
                  : 'Best'}
            </div>
          </div>
          <div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#86f2ff]">
              {snapshot.breakersFlipped}/{snapshot.breakersRequired}
            </div>
            <div className="text-[10px] text-[#9b8d8f] mt-0.5">Breakers</div>
          </div>
          <div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#fdba74]">
              {snapshot.puzzlesSolved}/{snapshot.puzzlesRequired}
            </div>
            <div className="text-[10px] text-[#9b8d8f] mt-0.5">{snapshot.puzzlesRequired === 1 ? 'Puzzle' : 'Puzzles'}</div>
          </div>
          <div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#f5b6ff]">
              {snapshot.tapeCollected ? '1/1' : '0/1'}
            </div>
            <div className="text-[10px] text-[#9b8d8f] mt-0.5">Tape</div>
          </div>
        </div>

        {(snapshot.kills > 0 || snapshot.headshots > 0) && (
          <div className="w-full flex items-center justify-center gap-4 px-3 py-1.5 bg-[#1c0e10] border border-[#d92632]/35 text-xs font-mono tabular-nums text-[#ffb3b8]">
            <span>Kills: <strong className="text-white">{snapshot.kills}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Headshots: <strong className="text-[#ffd147]">{snapshot.headshots}</strong></span>
          </div>
        )}

        <div className="w-full flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRetry}
            className="py-3 px-4 bg-[#d92632] hover:bg-[#f0323f] text-white text-sm font-semibold tracking-wide cursor-pointer"
          >
            Try Again
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="py-2.5 px-4 bg-[#191214] border border-[#e8e6e1]/18 hover:border-[#e8e6e1]/45 text-[#d6c9ca] hover:text-white text-sm font-medium cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

interface VictoryModalProps {
  snapshot: VictorySnapshot;
  onNextLevel: (nextMapId: MapId) => void;
  onReplay: () => void;
  onReturnToTitle: () => void;
}

export function VictoryModal({ snapshot, onNextLevel, onReplay, onReturnToTitle }: VictoryModalProps) {
  const mapMeta = MAP_THEMES[snapshot.mapId];
  const nextMeta = snapshot.nextMapId ? MAP_THEMES[snapshot.nextMapId] : null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#030d08]/92 p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Level Escaped"
    >
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 40%, rgba(38,217,117,0.18) 0%, rgba(4,12,8,0.95) 72%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md bg-[#0a130f] border border-[#26d975]/50 p-7 flex flex-col items-center gap-5">
        <div className="w-14 h-14 flex items-center justify-center bg-[#123322] border border-[#26d975]/60 text-[#5dff9f]">
          <DoorOpen className="w-7 h-7" />
        </div>

        <div className="text-center">
          <h2 className="font-display text-5xl font-bold tracking-wider text-[#4dff99]">
            ESCAPED
          </h2>
          <p className="text-sm text-[#b9d9c6] mt-1">
            Level {snapshot.levelNumber} cleared · {mapMeta.name}
          </p>
        </div>

        <div className="w-full grid grid-cols-5 gap-1.5 text-center border-y border-[#e8e6e1]/12 py-3.5">
          <div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#e8e6e1]">
              {formatSurvivalTime(snapshot.clearSeconds)}
            </div>
            <div className="text-[10px] text-[#8db09b] mt-0.5">Time</div>
          </div>
          <div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#e8e6e1]">
              {snapshot.keysCollected}/{snapshot.keysRequired}
            </div>
            <div className="text-[10px] text-[#8db09b] mt-0.5">Keys</div>
          </div>
          <div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#86f2ff]">
              {snapshot.breakersFlipped}/{snapshot.breakersRequired}
            </div>
            <div className="text-[10px] text-[#8db09b] mt-0.5">Breakers</div>
          </div>
          <div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#fdba74]">
              {snapshot.puzzlesSolved}/{snapshot.puzzlesRequired}
            </div>
            <div className="text-[10px] text-[#8db09b] mt-0.5">{snapshot.puzzlesRequired === 1 ? 'Puzzle' : 'Puzzles'}</div>
          </div>
          <div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#f5b6ff]">
              {snapshot.tapeCollected ? '1/1' : '0/1'}
            </div>
            <div className="text-[10px] text-[#8db09b] mt-0.5">Tape</div>
          </div>
        </div>

        {(snapshot.kills > 0 || snapshot.headshots > 0) && (
          <div className="w-full flex items-center justify-center gap-4 px-3 py-1.5 bg-[#0e2017] border border-[#26d975]/35 text-xs font-mono tabular-nums text-[#a6f4c7]">
            <span>Kills: <strong className="text-white">{snapshot.kills}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Headshots: <strong className="text-[#ffd147]">{snapshot.headshots}</strong></span>
          </div>
        )}

        <div className="w-full flex flex-col gap-2.5">
          {snapshot.nextMapId && nextMeta && (
            <button
              type="button"
              onClick={() => onNextLevel(snapshot.nextMapId!)}
              className="flex items-center justify-center gap-2 py-3 px-4 bg-[#26d975] hover:bg-[#3bf08a] text-[#05140c] text-sm font-bold tracking-wide cursor-pointer"
            >
              <span>Next Level: {nextMeta.shortName}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onReplay}
            className="py-2.5 px-4 bg-[#14221b] border border-[#e8e6e1]/18 hover:border-[#e8e6e1]/45 text-[#e8e6e1] text-sm font-medium cursor-pointer"
          >
            Replay Level
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="py-2.5 px-4 bg-transparent border border-[#e8e6e1]/14 hover:border-[#e8e6e1]/40 text-[#9cb5a6] hover:text-white text-sm font-medium cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
