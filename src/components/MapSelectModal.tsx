import { X, Check, Trophy } from 'lucide-react';
import { DIFFICULTY_CONFIGS, type DifficultyLevel, type MapId } from '../types/game';
import { MAP_ORDER, MAP_THEMES } from '../game/maps';
import { getBestEscapeTime, getBestSurvivalTime } from '../utils/enemyStorage';
import { formatSurvivalTime } from '../game/rules';

interface MapSelectModalProps {
  selectedMap: MapId;
  selectedDifficulty: DifficultyLevel;
  clearedLevels: MapId[];
  escapeBestTimes?: Record<string, number>;
  onSelectMap: (mapId: MapId) => void;
  onSelectDifficulty: (diff: DifficultyLevel) => void;
  onClose: () => void;
}

export function MapSelectModal({
  selectedMap,
  selectedDifficulty,
  clearedLevels,
  escapeBestTimes,
  onSelectMap,
  onSelectDifficulty,
  onClose,
}: MapSelectModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Levels and Difficulty Selection"
    >
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#101318] border border-[#e8e6e1]/18 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e8e6e1]/12 shrink-0">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide text-[#e8e6e1]">
              Levels & Difficulty
            </h2>
            <p className="text-xs text-[#9096a0] mt-0.5">
              Collect the keys and unlock the Escape Door across 5 curated horror rooms: Backrooms Level 0, Hospital Ward, School Corridor, Grand Library, and Cloud Atrium.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map selection"
            className="w-9 h-9 flex items-center justify-center border border-[#e8e6e1]/18 text-[#c8ccd2] hover:text-white hover:border-[#e8e6e1]/45 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto horror-scroll p-6 flex flex-col gap-6">
          {/* Maps Grid (5 Curated Rooms) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {MAP_ORDER.map((id) => {
              const meta = MAP_THEMES[id];
              const isSelected = selectedMap === id;
              const isCleared = clearedLevels.includes(id);
              const bestEsc = escapeBestTimes?.[id] ?? getBestEscapeTime(id);
              const bestSurv = getBestSurvivalTime(id);

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectMap(id)}
                  className={`text-left border transition-colors flex flex-col overflow-hidden cursor-pointer ${
                    isSelected
                      ? 'border-[#d92632] bg-[#181c23]'
                      : 'border-[#e8e6e1]/14 bg-[#12161c] hover:border-[#e8e6e1]/40'
                  }`}
                >
                  {/* Atmospheric geometric blueprint preview */}
                  <div
                    className="h-24 w-full relative flex items-center justify-center border-b border-[#e8e6e1]/10"
                    style={{ background: meta.previewGradient }}
                  >
                    <svg viewBox="0 0 120 64" className="w-4/5 h-4/5 opacity-50" aria-hidden="true">
                      <rect x="8" y="6" width="104" height="52" fill="none" stroke={meta.accentHex} strokeWidth="2" />
                      {id === 'granny1' && (
                        <>
                          <polygon points="30,30 60,12 90,30" fill="none" stroke={meta.accentHex} strokeWidth="2.4" />
                          <rect x="36" y="30" width="48" height="24" fill="none" stroke={meta.accentHex} strokeWidth="2" />
                          <rect x="54" y="40" width="12" height="14" fill={meta.accentHex} opacity="0.8" />
                          <rect x="42" y="35" width="7" height="7" fill={meta.accentHex} opacity="0.55" />
                          <rect x="71" y="35" width="7" height="7" fill={meta.accentHex} opacity="0.55" />
                        </>
                      )}
                      {id === 'granny2' && (
                        <>
                          <polygon points="22,28 52,12 82,28" fill="none" stroke={meta.accentHex} strokeWidth="2.2" />
                          <rect x="28" y="28" width="48" height="22" fill="none" stroke={meta.accentHex} strokeWidth="2" />
                          <rect x="46" y="37" width="10" height="13" fill={meta.accentHex} opacity="0.75" />
                          <path d="M84 44 L106 44 L100 51 L88 51 Z" fill={meta.accentHex} opacity="0.8" />
                          <line x1="95" y1="30" x2="95" y2="44" stroke={meta.accentHex} strokeWidth="1.8" />
                        </>
                      )}
                      {id === 'granny_cellar' && (
                        <>
                          <path d="M36 56 L36 30 A24 18 0 0 1 84 30 L84 56" fill="none" stroke={meta.accentHex} strokeWidth="2.4" />
                          <line x1="16" y1="18" x2="104" y2="18" stroke={meta.accentHex} strokeWidth="2" opacity="0.65" />
                          <circle cx="96" cy="18" r="5" fill="none" stroke={meta.accentHex} strokeWidth="2" />
                          <rect x="52" y="34" width="16" height="22" fill={meta.accentHex} opacity="0.55" />
                        </>
                      )}
                      {id === 'backrooms' && (
                        <>
                          <line x1="36" y1="6" x2="36" y2="44" stroke={meta.accentHex} strokeWidth="2" />
                          <line x1="68" y1="20" x2="68" y2="58" stroke={meta.accentHex} strokeWidth="2" />
                          <line x1="88" y1="6" x2="88" y2="36" stroke={meta.accentHex} strokeWidth="2" />
                          <rect x="46" y="24" width="12" height="10" fill={meta.accentHex} opacity="0.7" />
                        </>
                      )}
                      {id === 'poolrooms' && (
                        <>
                          {[24, 52, 80].map((x) => (
                            <circle key={x} cx={x + 6} cy="24" r="5" fill={meta.accentHex} opacity="0.75" />
                          ))}
                          <path d="M16 42 Q 36 36, 56 42 T 104 42" fill="none" stroke={meta.accentHex} strokeWidth="2.5" />
                        </>
                      )}
                      {id === 'cloudcore' && (
                        <>
                          <rect x="20" y="18" width="12" height="12" fill={meta.accentHex} opacity="0.65" />
                          <rect x="88" y="18" width="12" height="12" fill={meta.accentHex} opacity="0.65" />
                          <circle cx="60" cy="32" r="14" fill="none" stroke={meta.accentHex} strokeWidth="2.5" />
                          <circle cx="60" cy="32" r="5" fill={meta.accentHex} />
                        </>
                      )}
                      {id === 'school' && (
                        <>
                          <line x1="40" y1="6" x2="40" y2="38" stroke={meta.accentHex} strokeWidth="2" />
                          <line x1="80" y1="6" x2="80" y2="38" stroke={meta.accentHex} strokeWidth="2" />
                          <rect x="20" y="20" width="10" height="12" fill={meta.accentHex} />
                          <rect x="55" y="20" width="12" height="12" fill={meta.accentHex} />
                        </>
                      )}
                      {id === 'supermarket' && (
                        <>
                          {[22, 42, 62, 82].map((x) => (
                            <rect key={x} x={x} y="16" width="10" height="32" fill={meta.accentHex} />
                          ))}
                        </>
                      )}
                      {id === 'parking' && (
                        <>
                          {[24, 54, 84].map((x) => (
                            <g key={x}>
                              <rect x={x} y="18" width="8" height="8" fill={meta.accentHex} />
                              <rect x={x} y="38" width="8" height="8" fill={meta.accentHex} />
                            </g>
                          ))}
                        </>
                      )}
                      {id === 'hospital' && (
                        <>
                          <line x1="44" y1="6" x2="44" y2="58" stroke={meta.accentHex} strokeWidth="2" />
                          <line x1="76" y1="6" x2="76" y2="58" stroke={meta.accentHex} strokeWidth="2" />
                          <path d="M56 26 h8 v-4 h4 v4 h4 v4 h-4 v4 h-4 v-4 h-8 z" fill={meta.accentHex} />
                        </>
                      )}
                      {id === 'maze' && (
                        <>
                          <path d="M24 6 v32 h22 v-18 h28 v28 h-16" fill="none" stroke={meta.accentHex} strokeWidth="3" />
                          <path d="M94 58 v-32 h-14" fill="none" stroke={meta.accentHex} strokeWidth="3" />
                        </>
                      )}
                      {id === 'arcade' && (
                        <>
                          {[20, 44, 68, 92].map((x) => (
                            <rect key={x} x={x} y="16" width="10" height="14" rx="1" fill={meta.accentHex} />
                          ))}
                          <circle cx="60" cy="44" r="7" fill="none" stroke={meta.accentHex} strokeWidth="2.5" />
                        </>
                      )}
                      {id === 'subway' && (
                        <>
                          <line x1="8" y1="22" x2="112" y2="22" stroke={meta.accentHex} strokeWidth="2.5" />
                          <line x1="8" y1="42" x2="112" y2="42" stroke={meta.accentHex} strokeWidth="2.5" />
                          {[26, 56, 86].map((x) => (
                            <rect key={x} x={x} y="28" width="8" height="8" fill={meta.accentHex} />
                          ))}
                        </>
                      )}
                      {id === 'library' && (
                        <>
                          {[20, 38, 56, 74, 92].map((x) => (
                            <rect key={x} x={x} y="14" width="6" height="36" fill={meta.accentHex} opacity="0.8" />
                          ))}
                        </>
                      )}
                      {id === 'bunker' && (
                        <>
                          <rect x="24" y="16" width="20" height="32" fill="none" stroke={meta.accentHex} strokeWidth="2" />
                          <rect x="76" y="16" width="20" height="32" fill="none" stroke={meta.accentHex} strokeWidth="2" />
                          <line x1="44" y1="32" x2="76" y2="32" stroke={meta.accentHex} strokeWidth="2.5" />
                        </>
                      )}
                    </svg>

                    <span className="absolute top-2 left-2.5 px-1.5 py-0.5 text-[10px] font-mono bg-black/65 border border-[#e8e6e1]/15 text-[#e8e6e1]">
                      L{meta.levelNumber} · {meta.collectionTag}
                    </span>

                    {isSelected ? (
                      <div className="absolute top-2 right-2 w-6 h-6 bg-[#d92632] flex items-center justify-center text-white">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    ) : isCleared ? (
                      <div className="absolute top-2 right-2 w-6 h-6 bg-[#133d28] border border-[#26d975]/70 flex items-center justify-center text-[#5dff9f]">
                        <Trophy className="w-3.5 h-3.5" />
                      </div>
                    ) : null}

                    <span className="absolute bottom-1.5 left-2.5 font-mono text-[10px] text-[#e8e6e1]/80">
                      {meta.locationCode} · {meta.keyItemName}
                    </span>
                  </div>

                  <div className="p-3 flex flex-col gap-1 flex-1">
                    <div className="text-sm font-semibold text-[#e8e6e1] leading-snug">{meta.shortName}</div>
                    <p className="text-[11px] text-[#9096a0] leading-relaxed line-clamp-2">{meta.subtitle}</p>
                    <div className="text-[11px] font-mono tabular-nums text-[#b5bac3] pt-1.5 mt-auto">
                      {bestEsc > 0
                        ? `Escape ${formatSurvivalTime(bestEsc)}`
                        : bestSurv > 0
                          ? `Best ${formatSurvivalTime(bestSurv)}`
                          : 'Keys + Breakers + Tape'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Difficulty Selector */}
          <div className="flex flex-col gap-2.5 pt-2 border-t border-[#e8e6e1]/12">
            <h3 className="text-sm font-semibold text-[#e8e6e1]">AI Difficulty</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {(['easy', 'normal', 'hard', 'nightmare', 'blackout'] as DifficultyLevel[]).map((diffId) => {
                const cfg = DIFFICULTY_CONFIGS[diffId];
                const active = selectedDifficulty === diffId;
                const isBlackout = diffId === 'blackout';
                const isHard = diffId === 'hard';
                return (
                  <button
                    key={diffId}
                    type="button"
                    data-testid={`difficulty-${diffId}`}
                    onClick={() => onSelectDifficulty(diffId)}
                    className={`p-3.5 text-left border transition-colors cursor-pointer ${
                      active
                        ? isBlackout
                          ? 'bg-[#1c1607]/90 border-[#f5c542] text-[#fff3cf]'
                          : isHard
                            ? 'bg-[#2b1709]/90 border-[#f97316] text-[#ffedd5]'
                            : 'bg-[#d92632]/16 border-[#d92632] text-white'
                        : isBlackout
                          ? 'bg-[#090a0d] border-[#f5c542]/30 text-[#d8cba4] hover:border-[#f5c542]/70'
                          : 'bg-[#12161c] border-[#e8e6e1]/14 text-[#c5c9d0] hover:border-[#e8e6e1]/40'
                    }`}
                  >
                    <div className="text-sm font-semibold">{cfg.label}</div>
                    <div className="text-xs text-[#9ba1ab] mt-1 leading-relaxed">{cfg.subtitle}</div>
                    <div className="text-[11px] font-mono tabular-nums text-[#b5bac3] mt-2">
                      Start {cfg.initialEnemies} · Cap {cfg.maxEnemies} · {cfg.baseEnemySpeed.toFixed(1)} m/s
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
