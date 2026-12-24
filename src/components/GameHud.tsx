import { Volume2, VolumeX, Pause, RotateCcw, KeyRound, DoorOpen, Zap, Film, Cpu, Crosshair, Skull, Flashlight, Mic, EyeOff } from 'lucide-react';
import type { GameMode, HudSnapshot, MapId, WeaponId } from '../types/game';
import { MAP_THEMES } from '../game/maps';
import { formatSurvivalTime } from '../game/rules';
import { WEAPON_ORDER, WEAPONS } from '../game/weapons';

interface GameHudProps {
  hud: HudSnapshot;
  mapId: MapId;
  mode: GameMode;
  muted: boolean;
  showFps: boolean;
  glitchIntensity: number;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onLockPointer: () => void;
  onOpenPuzzle: () => void;
  onSelectWeapon?: (id: WeaponId) => void;
  onToggleSilencer?: () => void;
}

export function GameHud({
  hud,
  mapId,
  mode,
  muted,
  showFps,
  glitchIntensity,
  onToggleMute,
  onPause,
  onRestart,
  onLockPointer,
  onOpenPuzzle,
  onSelectWeapon,
  onToggleSilencer,
}: GameHudProps) {
  const mapMeta = MAP_THEMES[mapId];
  const danger = Math.max(0, Math.min(1, hud.dangerLevel));
  const vignetteAlpha = Math.min(0.88, 0.22 + danger * 0.65 * glitchIntensity);
  const showEscapeObjective = mode === 'escape' || mode === 'multiplayer';
  const activeWeapon = WEAPONS[hud.activeWeaponId];
  const spreadPx = Math.max(5, Math.min(44, hud.crosshairSpread));
  const hitColor =
    hud.hitMarkerKind === 'kill'
      ? '#ff3b47'
      : hud.hitMarkerKind === 'crit'
        ? '#ffd147'
        : '#f4f4f2';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Dynamic horror proximity vignette & CRT scanlines */}
      <div
        className="fixed inset-0 transition-opacity duration-150"
        style={{
          background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 42%, rgba(${Math.round(danger * 135)}, 8, 12, ${vignetteAlpha}) 100%)`,
        }}
      />
      {/* Subtle tactical ADS tunnel focus vignette (non-sniper) */}
      {hud.shooterEnabled && hud.isAiming && !hud.sniperScopeActive && (
        <div
          className="fixed inset-0 transition-opacity duration-100"
          style={{
            background: 'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 36%, rgba(4,6,10,0.58) 100%)',
          }}
        />
      )}
      {danger > 0.35 && glitchIntensity > 0.05 && (
        <div
          className="fixed inset-0 vhs-scanlines transition-opacity duration-100"
          style={{ opacity: Math.min(0.7, (danger - 0.3) * glitchIntensity) }}
        />
      )}

      {/* Subtle chromatic distortion strips during imminent chase */}
      {danger > 0.58 && glitchIntensity > 0.1 && (
        <>
          <div
            className="fixed left-0 right-0 h-1 bg-[#d92632]/40"
            style={{ top: `${(Math.round(hud.survivedSeconds * 47) % 88) + 6}%` }}
          />
          <div
            className="fixed left-0 right-0 h-0.5 bg-[#63a3c7]/35"
            style={{ top: `${(Math.round(hud.survivedSeconds * 83) % 82) + 8}%` }}
          />
        </>
      )}

      {/* Full-Screen Sniper Mil-Dot Telescopic Scope Overlay */}
      {hud.shooterEnabled && hud.sniperScopeActive ? (
        <div className="fixed inset-0 pointer-events-none" data-testid="sniper-scope-overlay">
          {/* Peripheral scope housing mask */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(16,32,26,0.06) 0%, rgba(10,18,16,0.12) 29%, rgba(3,4,6,0.96) 36%, rgba(2,2,3,1) 100%)',
            }}
          />
          <svg
            viewBox="-500 -500 1000 1000"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full"
          >
            {/* Outer scope bevel ring */}
            <circle cx="0" cy="0" r="315" fill="none" stroke="rgba(16,20,24,0.95)" strokeWidth="26" />
            <circle cx="0" cy="0" r="302" fill="none" stroke="rgba(220,235,230,0.18)" strokeWidth="1.5" />
            <circle cx="0" cy="0" r="298" fill="none" stroke="rgba(0,0,0,0.85)" strokeWidth="3" />

            {/* Thick outer duplex stadia posts */}
            <line x1="-300" y1="0" x2="-155" y2="0" stroke="#080a0c" strokeWidth="6" />
            <line x1="155" y1="0" x2="300" y2="0" stroke="#080a0c" strokeWidth="6" />
            <line x1="0" y1="130" x2="0" y2="300" stroke="#080a0c" strokeWidth="6" />
            <line x1="0" y1="-300" x2="0" y2="-165" stroke="#080a0c" strokeWidth="3" />

            {/* Ultra-fine hair crosshair */}
            <line x1="-296" y1="0" x2="296" y2="0" stroke="rgba(14,18,18,0.92)" strokeWidth="1.2" />
            <line x1="0" y1="-296" x2="0" y2="296" stroke="rgba(14,18,18,0.92)" strokeWidth="1.2" />
            <line x1="-140" y1="0" x2="140" y2="0" stroke="rgba(198,255,216,0.32)" strokeWidth="0.8" />
            <line x1="0" y1="-140" x2="0" y2="140" stroke="rgba(198,255,216,0.32)" strokeWidth="0.8" />

            {/* Mil-dot rangefinder dots & windage ticks */}
            {[-120, -90, -60, -30, 30, 60, 90, 120].map((v) => (
              <g key={`x-${v}`}>
                <circle cx={v} cy="0" r="2.6" fill="#090b0c" />
                <line x1={v} y1="-5" x2={v} y2="5" stroke="rgba(12,16,16,0.85)" strokeWidth="1" />
              </g>
            ))}
            {[-120, -90, -60, -30, 30, 60, 90, 120, 150].map((v) => (
              <g key={`y-${v}`}>
                <circle cx="0" cy={v} r="2.6" fill="#090b0c" />
                <line x1={v === 90 || v === 150 ? -12 : -6} y1={v} x2={v === 90 || v === 150 ? 12 : 6} y2={v} stroke="rgba(12,16,16,0.88)" strokeWidth="1" />
              </g>
            ))}

            {/* Illuminated red center reticle dot */}
            <circle cx="0" cy="0" r="2.6" fill="#ff3b47" />
            <circle cx="0" cy="0" r="5" fill="none" stroke="rgba(255,59,71,0.32)" strokeWidth="1" />

            {/* Minimal scope markings */}
            <text x="200" y="-14" fill="rgba(180,220,200,0.45)" fontFamily="IBM Plex Mono, monospace" fontSize="11">
              8X
            </text>
            <text x="-238" y="-14" fill="rgba(180,220,200,0.45)" fontFamily="IBM Plex Mono, monospace" fontSize="11">
              .338
            </text>
          </svg>

          {/* Hitmarker inside sniper scope */}
          {hud.hitMarkerKind !== 'none' && (
            <svg
              width={hud.hitMarkerKind === 'kill' ? 46 : 36}
              height={hud.hitMarkerKind === 'kill' ? 46 : 36}
              viewBox="-20 -20 40 40"
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            >
              <line x1="-11" y1="-11" x2="-4" y2="-4" stroke={hitColor} strokeWidth={hud.hitMarkerKind === 'kill' ? 2.6 : 2} />
              <line x1="11" y1="-11" x2="4" y2="-4" stroke={hitColor} strokeWidth={hud.hitMarkerKind === 'kill' ? 2.6 : 2} />
              <line x1="-11" y1="11" x2="-4" y2="4" stroke={hitColor} strokeWidth={hud.hitMarkerKind === 'kill' ? 2.6 : 2} />
              <line x1="11" y1="11" x2="4" y2="4" stroke={hitColor} strokeWidth={hud.hitMarkerKind === 'kill' ? 2.6 : 2} />
            </svg>
          )}

          {hud.isReloading && (
            <div className="absolute left-1/2 top-[60%] -translate-x-1/2 px-2 py-0.5 bg-[#0b0d11]/90 border border-[#e8e6e1]/20 text-[10px] font-mono tracking-wider text-[#ffe184] whitespace-nowrap">
              RELOADING {Math.round(hud.reloadProgress * 100)}%
            </div>
          )}
        </div>
      ) : hud.shooterEnabled ? (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          data-testid="shooter-crosshair"
        >
          {/* Center precision dot */}
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              width: hud.isAiming ? '3px' : '3px',
              height: hud.isAiming ? '3px' : '3px',
              backgroundColor: hud.isAiming ? activeWeapon.accentHex : '#f5f4ef',
              boxShadow: '0 0 6px rgba(0,0,0,0.9)',
            }}
          />
          {/* 4 dynamic spread ticks */}
          <div
            className="absolute left-1/2 -translate-x-1/2 bg-[#f5f4ef]"
            style={{
              width: '2px',
              height: hud.isAiming ? '6px' : '8px',
              bottom: `${spreadPx}px`,
              opacity: hud.isAiming ? 0.65 : 0.9,
              boxShadow: '0 0 3px rgba(0,0,0,0.85)',
            }}
          />
          <div
            className="absolute left-1/2 -translate-x-1/2 bg-[#f5f4ef]"
            style={{
              width: '2px',
              height: hud.isAiming ? '6px' : '8px',
              top: `${spreadPx}px`,
              opacity: hud.isAiming ? 0.65 : 0.9,
              boxShadow: '0 0 3px rgba(0,0,0,0.85)',
            }}
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 bg-[#f5f4ef]"
            style={{
              height: '2px',
              width: hud.isAiming ? '6px' : '8px',
              right: `${spreadPx}px`,
              opacity: hud.isAiming ? 0.65 : 0.9,
              boxShadow: '0 0 3px rgba(0,0,0,0.85)',
            }}
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 bg-[#f5f4ef]"
            style={{
              height: '2px',
              width: hud.isAiming ? '6px' : '8px',
              left: `${spreadPx}px`,
              opacity: hud.isAiming ? 0.65 : 0.9,
              boxShadow: '0 0 3px rgba(0,0,0,0.85)',
            }}
          />
          {/* X Hitmarker confirmation */}
          {hud.hitMarkerKind !== 'none' && (
            <svg
              width={hud.hitMarkerKind === 'kill' ? 40 : 32}
              height={hud.hitMarkerKind === 'kill' ? 40 : 32}
              viewBox="-20 -20 40 40"
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            >
              <line x1="-11" y1="-11" x2="-4" y2="-4" stroke={hitColor} strokeWidth={hud.hitMarkerKind === 'kill' ? 2.6 : 2} />
              <line x1="11" y1="-11" x2="4" y2="-4" stroke={hitColor} strokeWidth={hud.hitMarkerKind === 'kill' ? 2.6 : 2} />
              <line x1="-11" y1="11" x2="-4" y2="4" stroke={hitColor} strokeWidth={hud.hitMarkerKind === 'kill' ? 2.6 : 2} />
              <line x1="11" y1="11" x2="4" y2="4" stroke={hitColor} strokeWidth={hud.hitMarkerKind === 'kill' ? 2.6 : 2} />
            </svg>
          )}
          {/* Subtle reload ring when reloading */}
          {hud.isReloading && (
            <div className="absolute left-1/2 top-8 -translate-x-1/2 px-1.5 py-0.5 bg-[#0b0d11]/88 border border-[#e8e6e1]/20 text-[9px] font-mono tracking-wider text-[#ffe184] whitespace-nowrap">
              RELOADING {Math.round(hud.reloadProgress * 100)}%
            </div>
          )}
        </div>
      ) : (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border border-[#e8e6e1]/55"
          style={{
            boxShadow: danger > 0.5 ? '0 0 8px rgba(217,38,50,0.85)' : '0 0 4px rgba(0,0,0,0.8)',
            borderColor: danger > 0.6 ? 'rgba(217,38,50,0.95)' : 'rgba(232,230,225,0.55)',
          }}
        />
      )}

      {/* Top-Left: Minimal translucent timer & compact objective counters */}
      <div className="fixed top-4 left-5 flex flex-col gap-1.5">
        <div className="flex items-center gap-3 px-2.5 py-1.5 bg-[#090b0f]/78 border border-[#e8e6e1]/10">
          <div
            className="font-mono text-3xl font-semibold tracking-tight tabular-nums leading-none text-[#f2f0ec]"
            data-testid="survival-timer"
          >
            {formatSurvivalTime(hud.survivedSeconds)}
          </div>
          <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums text-[#d6d9df]/90">
            <span className="inline-flex items-center gap-1 text-[#ff9aa0]" title="Active enemies">
              <span className="w-1.5 h-1.5 rounded-full bg-[#d92632]" />
              {hud.activeEnemyCount}
            </span>
            {hud.shooterEnabled && (
              <span
                data-testid="shooter-kills-badge"
                className="inline-flex items-center gap-1 text-[#ffbcc0]"
                title={hud.headshots > 0 ? `${hud.kills} kills (${hud.headshots} headshots)` : `${hud.kills} kills`}
              >
                <Skull className="w-3 h-3 text-[#ff525c]" />
                {hud.kills}
              </span>
            )}
            {(hud.isBlackout || hud.isDarkerMode) && (
              <span
                data-testid="blackout-flashlight-badge"
                className={`inline-flex items-center gap-1 font-semibold ${
                  hud.flashlightOn ? 'text-[#ffe082]' : 'text-[#ff7b82]'
                }`}
                title="Toggle flashlight [G]"
              >
                <Flashlight className="w-3 h-3" />
                G
              </span>
            )}
            {hud.micActive && (
              <span
                data-testid="mic-status-badge"
                className={`inline-flex items-center gap-1 font-semibold ${
                  hud.micLoudness >= 0.16 ? 'text-[#ff525c]' : 'text-[#7dffb3]'
                }`}
                title="Microphone listening — monsters hear you talk"
              >
                <Mic className="w-3 h-3" />
                <span
                  className="w-1.5 h-1.5 rounded-full transition-transform duration-75"
                  style={{
                    backgroundColor: hud.micLoudness >= 0.16 ? '#ff525c' : '#7dffb3',
                    transform: `scale(${1 + Math.min(0.8, hud.micLoudness * 1.4)})`,
                  }}
                />
              </span>
            )}
            {hud.blindHearingMode && (
              <span
                data-testid="blind-mode-badge"
                className="inline-flex items-center text-[#86f2ff]"
                title="Blind Hearing Mode — monsters cannot see, only hear"
              >
                <EyeOff className="w-3 h-3" />
              </span>
            )}
          </div>
        </div>

        {showEscapeObjective && (
          <div data-testid="escape-objective" className="flex items-center gap-1.5 px-1">
            {hud.doorUnlocked ? (
              <div className="flex items-center gap-1.5 px-2 py-0.5 bg-[#0e291b]/82 text-[11px] font-semibold tracking-wide text-[#7dffb3]">
                <DoorOpen className="w-3.5 h-3.5" />
                <span>EXIT OPEN</span>
              </div>
            ) : (
              <>
                <span
                  aria-label={`${hud.keysCollected} of ${hud.keysRequired} ${mapMeta.keyItemName}`}
                  title={`${mapMeta.keyItemName}: ${hud.keysCollected}/${hud.keysRequired}`}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#090b0f]/58 text-[11px] font-mono tabular-nums ${
                    hud.keysCollected >= hud.keysRequired ? 'text-[#7dffb3]' : 'text-[#ffe184]'
                  }`}
                >
                  <KeyRound className="w-3 h-3" />
                  {hud.keysCollected}/{hud.keysRequired}
                </span>
                <span
                  aria-label={`${hud.breakersFlipped} of ${hud.breakersRequired} Breakers`}
                  title={`Breakers: ${hud.breakersFlipped}/${hud.breakersRequired}`}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#090b0f]/58 text-[11px] font-mono tabular-nums ${
                    hud.breakersFlipped >= hud.breakersRequired ? 'text-[#7dffb3]' : 'text-[#86f2ff]'
                  }`}
                >
                  <Zap className="w-3 h-3" />
                  {hud.breakersFlipped}/{hud.breakersRequired}
                </span>
                {hud.puzzlesRequired > 0 && (
                  <span
                    data-testid="puzzle-objective"
                    aria-label={`${hud.puzzlesSolved} of ${hud.puzzlesRequired} Puzzles`}
                    title={`Puzzles: ${hud.puzzlesSolved}/${hud.puzzlesRequired}`}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#090b0f]/58 text-[11px] font-mono tabular-nums ${
                      hud.puzzlesSolved >= hud.puzzlesRequired ? 'text-[#7dffb3]' : 'text-[#fdba74]'
                    }`}
                  >
                    <Cpu className="w-3 h-3" />
                    {hud.puzzlesSolved}/{hud.puzzlesRequired}
                  </span>
                )}
              </>
            )}
            <span
              aria-label={`Tape ${hud.tapeCollected ? 'collected' : 'not collected'}`}
              title={`Bonus Tape: ${hud.tapeCollected ? '1/1' : '0/1'}`}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#090b0f]/58 text-[11px] font-mono tabular-nums ${
                hud.tapeCollected ? 'text-[#f5b6ff]' : 'text-[#d99ceb]/80'
              }`}
            >
              <Film className="w-3 h-3" />
              {hud.tapeCollected ? '1' : '0'}/1
            </span>
          </div>
        )}
      </div>

      {/* Pickup / Unlock Toast */}
      {hud.pickupToast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 px-3 py-1 bg-[#090b0f]/80 border border-[#f5c542]/45 text-xs font-medium text-[#ffe899] tracking-wide">
          {hud.pickupToast}
        </div>
      )}

      {/* Top-Right: Borderless FPS readout & slim utility icon buttons */}
      <div className="fixed top-4 right-5 flex items-center gap-1.5 pointer-events-auto">
        {showFps && (
          <div
            data-testid="fps-counter"
            className={`mr-1.5 font-mono text-[11px] font-semibold tabular-nums tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
              hud.fps >= 50
                ? 'text-[#7dffb3]/90'
                : hud.fps >= 30
                  ? 'text-[#ffe184]/90'
                  : 'text-[#ff6b72]/90'
            }`}
          >
            {Math.max(1, Math.round(hud.fps || 0))} FPS
          </div>
        )}
        <button
          type="button"
          tabIndex={-1}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="w-8 h-8 flex items-center justify-center bg-[#090b0f]/55 border border-[#e8e6e1]/12 text-[#e8e6e1]/85 hover:text-white hover:border-[#e8e6e1]/40 transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Restart run"
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          className="w-8 h-8 flex items-center justify-center bg-[#090b0f]/55 border border-[#e8e6e1]/12 text-[#e8e6e1]/85 hover:text-white hover:border-[#e8e6e1]/40 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause game"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="w-8 h-8 flex items-center justify-center bg-[#090b0f]/55 border border-[#e8e6e1]/12 text-[#e8e6e1]/85 hover:border-[#d92632] hover:text-white transition-colors cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Subtle low-profile click-to-look hint at bottom-center */}
      {!hud.pointerLocked && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onLockPointer();
            }}
            className="px-3 py-1 bg-[#090b0f]/62 border border-[#e8e6e1]/18 text-[11px] text-[#e8e6e1]/85 tracking-wide hover:border-[#e8e6e1]/45 cursor-pointer whitespace-nowrap"
          >
            {hud.shooterEnabled ? 'Click to lock aim' : 'Click to look'}
          </button>
        </div>
      )}

      {/* Interactive Puzzle Terminal Prompt */}
      {hud.nearbyPuzzle && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            data-testid="puzzle-prompt"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPuzzle();
            }}
            className="flex items-center gap-2.5 px-4 py-2.5 bg-[#120e08]/94 border border-[#fb923c]/80 hover:bg-[#23190c] text-[#ffe2ba] text-xs font-semibold tracking-wide shadow-[0_0_24px_rgba(251,146,60,0.28)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Cpu className="w-4 h-4 text-[#fb923c]" />
            <span className="px-1.5 py-0.5 bg-[#fb923c]/20 border border-[#fb923c]/60 font-mono text-[11px] text-[#fff1db]">
              E
            </span>
            <span>Open {hud.nearbyPuzzle.label}</span>
          </button>
        </div>
      )}

      {/* Bottom-Left: Live Mic Level Bar & Minimal Single-Row Weapon Module */}
      <div className="fixed bottom-5 left-5 flex flex-col gap-2 w-56">
        {(hud.micEnabled || hud.micActive) && (
          <div
            data-testid="mic-level-bar"
            className="bg-[#090b0f]/82 border border-[#e8e6e1]/12 px-2.5 py-2 flex flex-col gap-1.5"
            aria-label="Microphone sound level meter"
          >
            <div className="flex items-center justify-between text-[10px] font-mono tracking-wider">
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  !hud.micActive
                    ? 'text-[#aeb4be]'
                    : hud.micLoudness >= 0.16
                      ? 'text-[#ff525c]'
                      : hud.micLoudness >= 0.1
                        ? 'text-[#ffd147]'
                        : 'text-[#7dffb3]'
                }`}
              >
                <Mic className="w-3 h-3" />
                {!hud.micActive ? 'MIC OFF' : hud.micLoudness >= 0.16 ? 'HEARD!' : 'MIC LIVE'}
              </span>
              <span className="tabular-nums text-[#d6d9df]">
                {hud.micActive ? `${Math.round(hud.micLoudness * 100)}%` : '--'}
              </span>
            </div>
            <div className="relative w-full h-2 bg-[#050608]/90 border border-[#e8e6e1]/10 overflow-hidden">
              <div
                data-testid="mic-level-fill"
                className="h-full transition-[width,background-color] duration-75"
                style={{
                  width: `${hud.micActive ? Math.max(2, Math.round(hud.micLoudness * 100)) : 0}%`,
                  backgroundColor:
                    hud.micLoudness >= 0.16
                      ? '#ff525c'
                      : hud.micLoudness >= 0.1
                        ? '#ffd147'
                        : '#26d975',
                }}
              />
              {/* Hearing threshold marker (16% — monsters hear you past this line) */}
              <div
                className="absolute top-0 bottom-0 w-px bg-[#fff5dc]/80"
                style={{ left: '16%' }}
                title="Monster hearing threshold"
              />
            </div>
          </div>
        )}
        {hud.shooterEnabled && (
          <div
            data-testid="weapon-hud"
            className="bg-[#090b0f]/58 px-2.5 py-1.5 flex flex-col gap-1.5 pointer-events-auto"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span
                className="font-display text-sm font-semibold tracking-wide truncate inline-flex items-center gap-1"
                style={{ color: activeWeapon.accentHex }}
              >
                <Crosshair className="w-3 h-3 shrink-0" />
                {hud.activeWeaponName}
              </span>
              <div className="font-mono tabular-nums leading-none text-right shrink-0" data-testid="ammo-counter">
                <span
                  className={`text-lg font-bold ${
                    hud.magAmmo === 0
                      ? 'text-[#ff525c]'
                      : hud.magAmmo <= Math.ceil(hud.magSize * 0.25)
                        ? 'text-[#ffd147]'
                        : 'text-[#f2f0ec]'
                  }`}
                >
                  {hud.magAmmo}
                </span>
                <span className="text-[11px] text-[#8d94a1] ml-0.5">/{hud.reserveAmmo}</span>
              </div>
            </div>

            {hud.isReloading && (
              <div className="w-full h-1 bg-[#050608]/80 overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${Math.round(hud.reloadProgress * 100)}%`,
                    backgroundColor: activeWeapon.accentHex,
                  }}
                />
              </div>
            )}

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-silencer-toggle"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleSilencer?.();
              }}
              title="Toggle silencer attachment [V]"
              className="flex flex-col gap-0.5 w-full px-1.5 py-1 border border-[#e8e6e1]/12 bg-[#090b0f]/55 hover:border-[#22d3ee]/50 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono leading-none">
                <span className="text-[#aeb4be] tracking-wide">
                  <span className="text-[#e8e6e1]/70">[V]</span> SILENCER
                </span>
                <span
                  className={
                    hud.silencerDurability <= 0
                      ? 'text-[#7c8391]'
                      : !hud.silencerCompatible
                        ? 'text-[#7c8391]'
                        : hud.silencerAttached
                          ? hud.silencerDurability < 25
                            ? 'text-[#ff525c] font-semibold'
                            : hud.silencerDurability < 45
                              ? 'text-[#f5c542] font-semibold'
                              : 'text-[#22d3ee] font-semibold'
                          : 'text-[#b5bcc7]'
                  }
                >
                  {hud.silencerDurability <= 0
                    ? 'NONE'
                    : !hud.silencerCompatible
                      ? 'N/A'
                      : `${hud.silencerAttached ? 'ON' : 'OFF'} · ${hud.silencerDurability}%`}
                </span>
              </div>
              <div className="w-full h-1 bg-[#050608]/85 overflow-hidden">
                <div
                  className="h-full transition-[width] duration-100"
                  style={{
                    width: `${Math.max(0, Math.min(100, hud.silencerDurability))}%`,
                    backgroundColor:
                      hud.silencerDurability < 20
                        ? '#ff525c'
                        : hud.silencerDurability < 40
                          ? '#f5c542'
                          : hud.silencerAttached && hud.silencerCompatible
                            ? '#22d3ee'
                            : '#5b6b7d',
                  }}
                />
              </div>
            </button>

            <div className="flex items-center gap-1">
              {WEAPON_ORDER.map((wid) => {
                const w = WEAPONS[wid];
                const active = hud.activeWeaponId === wid;
                return (
                  <button
                    key={wid}
                    type="button"
                    tabIndex={-1}
                    title={w.name}
                    aria-label={`${w.slot} ${w.name}`}
                    data-testid={`weapon-slot-${wid}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectWeapon?.(wid);
                    }}
                    className={`flex-1 h-5 border text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#171c24]/95 text-white'
                        : 'bg-[#090b0f]/55 border-[#e8e6e1]/12 text-[#8e95a3] hover:text-[#e8e6e1]'
                    }`}
                    style={active ? { borderColor: w.accentHex, color: w.accentHex } : undefined}
                  >
                    {w.slot}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {danger > 0.4 && hud.nearestEnemyName && (
          <div className="text-[11px] font-mono text-[#ff6b72] tabular-nums tracking-wide truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            {hud.nearestEnemyName} · {Math.round(hud.nearestEnemyDistance)}m
          </div>
        )}
      </div>

      {/* Bottom-Right: Clean minimal threat radar (no text legend clutter) */}
      <div className="fixed bottom-5 right-5 flex flex-col items-end">
          <svg
            width="88"
            height="88"
            viewBox="-52 -52 104 104"
            aria-label="Threat and objective proximity radar"
            className="bg-[#090b0f]/60 border border-[#e8e6e1]/16"
          >
            {/* Range rings */}
            <circle cx="0" cy="0" r="18" fill="none" stroke="rgba(232,230,225,0.12)" strokeWidth="1" />
            <circle cx="0" cy="0" r="34" fill="none" stroke="rgba(232,230,225,0.14)" strokeWidth="1" />
            <circle cx="0" cy="0" r="47" fill="none" stroke="rgba(232,230,225,0.16)" strokeWidth="1" />
            {/* Forward sight wedge */}
            <path d="M 0 0 L -24 -42 L 24 -42 Z" fill="rgba(232,230,225,0.06)" />
            {/* Player chevron */}
            <polygon points="0,-6 4,4 0,2 -4,4" fill="#e8e6e1" />

            {/* Ammo crate emerald + blips (Shooter Mode) */}
            {hud.shooterEnabled &&
              hud.ammoBlips.map((blip, idx) => {
                const r = blip.distNorm * 42;
                const bx = Math.sin(blip.angleRad) * r;
                const by = -Math.cos(blip.angleRad) * r;
                return (
                  <g key={`a-${idx}`}>
                    <line x1={bx - 3} y1={by} x2={bx + 3} y2={by} stroke="#69ff9c" strokeWidth="1.8" />
                    <line x1={bx} y1={by - 3} x2={bx} y2={by + 3} stroke="#69ff9c" strokeWidth="1.8" />
                  </g>
                );
              })}

            {/* Tactical silencer cyan diamond blips (Shooter Mode) */}
            {hud.shooterEnabled &&
              hud.silencerBlips.map((blip, idx) => {
                const r = blip.distNorm * 42;
                const bx = Math.sin(blip.angleRad) * r;
                const by = -Math.cos(blip.angleRad) * r;
                return (
                  <polygon
                    key={`sil-${idx}`}
                    points={`${bx},${by - 4} ${bx + 3.2},${by} ${bx},${by + 4} ${bx - 3.2},${by}`}
                    fill="#22d3ee"
                    stroke="#062028"
                    strokeWidth="0.7"
                  />
                );
              })}

            {/* Gold key diamond blips */}
            {hud.keyBlips.map((blip, idx) => {
              const r = blip.distNorm * 42;
              const bx = Math.sin(blip.angleRad) * r;
              const by = -Math.cos(blip.angleRad) * r;
              return (
                <polygon
                  key={`k-${idx}`}
                  points={`${bx},${by - 4.5} ${bx + 4},${by} ${bx},${by + 4.5} ${bx - 4},${by}`}
                  fill="#f5c542"
                  stroke="#0b0d11"
                  strokeWidth="0.7"
                />
              );
            })}

            {/* Cyan breaker switch triangle blips */}
            {hud.breakerBlips.map((blip, idx) => {
              const r = blip.distNorm * 42;
              const bx = Math.sin(blip.angleRad) * r;
              const by = -Math.cos(blip.angleRad) * r;
              return (
                <polygon
                  key={`b-${idx}`}
                  points={`${bx},${by - 5} ${bx + 4.5},${by + 3.5} ${bx - 4.5},${by + 3.5}`}
                  fill="#00e5ff"
                  stroke="#0b0d11"
                  strokeWidth="0.7"
                />
              );
            })}

            {/* Orange puzzle terminal rounded square blips */}
            {hud.puzzleBlips.map((blip, idx) => {
              const r = blip.distNorm * 42;
              const bx = Math.sin(blip.angleRad) * r;
              const by = -Math.cos(blip.angleRad) * r;
              return (
                <rect
                  key={`p-${idx}`}
                  x={bx - 3.6}
                  y={by - 3.6}
                  width="7.2"
                  height="7.2"
                  rx="1.5"
                  fill="#fb923c"
                  stroke="#0b0d11"
                  strokeWidth="0.8"
                />
              );
            })}

            {/* Bonus Signal Tape violet dot */}
            {hud.tapeBlip && (() => {
              const r = hud.tapeBlip.distNorm * 42;
              const bx = Math.sin(hud.tapeBlip.angleRad) * r;
              const by = -Math.cos(hud.tapeBlip.angleRad) * r;
              return (
                <circle
                  cx={bx}
                  cy={by}
                  r="3.8"
                  fill="#e879f9"
                  stroke="#0b0d11"
                  strokeWidth="0.8"
                />
              );
            })()}

            {/* Escape Door square marker */}
            {hud.doorBlip && (() => {
              const r = hud.doorBlip.distNorm * 43;
              const bx = Math.sin(hud.doorBlip.angleRad) * r;
              const by = -Math.cos(hud.doorBlip.angleRad) * r;
              return (
                <g>
                  <rect
                    x={bx - 4.5}
                    y={by - 4.5}
                    width="9"
                    height="9"
                    fill={hud.doorBlip.color}
                    stroke="#0b0d11"
                    strokeWidth="1"
                  />
                  {hud.doorUnlocked && (
                    <rect
                      x={bx - 7.5}
                      y={by - 7.5}
                      width="15"
                      height="15"
                      fill="none"
                      stroke="#26d975"
                      strokeOpacity="0.65"
                      strokeWidth="1"
                    />
                  )}
                </g>
              );
            })()}

            {/* Enemy threat blips */}
            {hud.threatBlipAngles.map((blip, idx) => {
              const r = blip.distNorm * 42;
              const bx = Math.sin(blip.angleRad) * r;
              const by = -Math.cos(blip.angleRad) * r;
              return (
                <g key={idx}>
                  <circle cx={bx} cy={by} r={blip.distNorm < 0.3 ? 4.5 : 3.5} fill={blip.color} />
                  <circle
                    cx={bx}
                    cy={by}
                    r={blip.distNorm < 0.3 ? 7 : 5.5}
                    fill="none"
                    stroke={blip.color}
                    strokeOpacity="0.45"
                    strokeWidth="1"
                  />
                </g>
              );
            })}
          </svg>
      </div>
    </div>
  );
}
