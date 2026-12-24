import { useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import type { BassBoostLevel, GameSettings, GraphicsQuality } from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onExportBackup?: () => string;
  onImportBackup?: (file: File) => Promise<string>;
  onClose: () => void;
}

const GRAPHICS_OPTIONS: Array<{ id: GraphicsQuality; label: string; desc: string }> = [
  { id: 'low', label: 'Low', desc: 'Fastest FPS, no shadows' },
  { id: 'medium', label: 'Medium', desc: 'Balanced lights, smooth detail' },
  { id: 'high', label: 'High', desc: 'Full shadows, dense dust' },
];

const BASS_OPTIONS: Array<{ id: BassBoostLevel; label: string; desc: string }> = [
  { id: 'off', label: 'Off', desc: 'Balanced mix' },
  { id: 'boost', label: 'Boost', desc: '+10 dB punch' },
  { id: 'heavy', label: 'Heavy', desc: '+16 dB sub' },
];

export function SettingsModal({ settings, onChange, onExportBackup, onImportBackup, onClose }: SettingsModalProps) {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [backupStatus, setBackupStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [restoring, setRestoring] = useState(false);

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game Settings"
    >
      <div className="w-full max-w-md max-h-[92vh] bg-[#101318] border border-[#e8e6e1]/18 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e8e6e1]/12 shrink-0">
          <h2 className="font-display text-2xl font-semibold tracking-wide text-[#e8e6e1]">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 flex items-center justify-center border border-[#e8e6e1]/18 text-[#c8ccd2] hover:text-white hover:border-[#e8e6e1]/45 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-5 text-sm overflow-y-auto">
          {/* Graphics Quality Toggle */}
          <div className="flex flex-col gap-2">
            <span className="flex justify-between text-xs text-[#c5c9d0]">
              <span>Graphics Quality</span>
              <span className="font-mono uppercase text-[#e8e6e1]">{settings.graphicsQuality}</span>
            </span>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Graphics Quality">
              {GRAPHICS_OPTIONS.map((opt) => {
                const active = settings.graphicsQuality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`graphics-${opt.id}`}
                    onClick={() => update('graphicsQuality', opt.id)}
                    title={opt.desc}
                    className={`py-2 px-2 border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#d92632] border-[#d92632] text-white'
                        : 'bg-[#141820] border-[#e8e6e1]/16 text-[#c5c9d0] hover:border-[#e8e6e1]/45'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] opacity-80 mt-0.5 leading-tight">{opt.desc.split(',')[0]}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Entity Motion Mode: Fixed Glide (default) vs Bobbing */}
          <div className="flex flex-col gap-2">
            <span className="flex justify-between text-xs text-[#c5c9d0]">
              <span>Entity Motion</span>
              <span className="font-mono uppercase text-[#e8e6e1]">
                {settings.enemyBobbing ? 'Bobbing' : 'Fixed Glide'}
              </span>
            </span>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Entity Motion">
              <button
                type="button"
                data-testid="entity-motion-fixed"
                onClick={() => update('enemyBobbing', false)}
                className={`py-2 px-2 border text-center transition-colors cursor-pointer ${
                  !settings.enemyBobbing
                    ? 'bg-[#d92632] border-[#d92632] text-white'
                    : 'bg-[#141820] border-[#e8e6e1]/16 text-[#c5c9d0] hover:border-[#e8e6e1]/45'
                }`}
              >
                <div className="text-xs font-semibold">Fixed Glide</div>
                <div className="text-[10px] opacity-80 mt-0.5 leading-tight">Still image chase</div>
              </button>
              <button
                type="button"
                data-testid="entity-motion-bobbing"
                onClick={() => update('enemyBobbing', true)}
                className={`py-2 px-2 border text-center transition-colors cursor-pointer ${
                  settings.enemyBobbing
                    ? 'bg-[#d92632] border-[#d92632] text-white'
                    : 'bg-[#141820] border-[#e8e6e1]/16 text-[#c5c9d0] hover:border-[#e8e6e1]/45'
                }`}
              >
                <div className="text-xs font-semibold">Bobbing</div>
                <div className="text-[10px] opacity-80 mt-0.5 leading-tight">Sway &amp; bounce</div>
              </button>
            </div>
          </div>

          {/* Bass Boost Audio EQ */}
          <div className="flex flex-col gap-2">
            <span className="flex justify-between text-xs text-[#c5c9d0]">
              <span>Bass Boost</span>
              <span className="font-mono uppercase text-[#e8e6e1]">{settings.bassBoost ?? 'off'}</span>
            </span>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Bass Boost">
              {BASS_OPTIONS.map((opt) => {
                const active = (settings.bassBoost ?? 'off') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`bass-${opt.id}`}
                    onClick={() => update('bassBoost', opt.id)}
                    title={opt.desc}
                    className={`py-2 px-2 border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#d92632] border-[#d92632] text-white'
                        : 'bg-[#141820] border-[#e8e6e1]/16 text-[#c5c9d0] hover:border-[#e8e6e1]/45'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] opacity-80 mt-0.5 leading-tight">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="flex justify-between text-xs text-[#c5c9d0]">
              <span>Mouse Sensitivity</span>
              <span className="font-mono tabular-nums">{settings.mouseSensitivity.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.3}
              max={2.4}
              step={0.1}
              value={settings.mouseSensitivity}
              onChange={(e) => update('mouseSensitivity', parseFloat(e.target.value))}
              className="accent-[#d92632]"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="flex justify-between text-xs text-[#c5c9d0]">
              <span>Field of View</span>
              <span className="font-mono tabular-nums">{settings.fov}°</span>
            </span>
            <input
              type="range"
              min={65}
              max={100}
              step={1}
              value={settings.fov}
              onChange={(e) => update('fov', parseInt(e.target.value, 10))}
              className="accent-[#d92632]"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="flex justify-between text-xs text-[#c5c9d0]">
              <span>Master Volume</span>
              <span className="font-mono tabular-nums">{Math.round(settings.masterVolume * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => update('masterVolume', parseFloat(e.target.value))}
              className="accent-[#d92632]"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="flex justify-between text-xs text-[#c5c9d0]">
              <span>Chase Distortion Intensity</span>
              <span className="font-mono tabular-nums">{Math.round(settings.glitchIntensity * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.glitchIntensity}
              onChange={(e) => update('glitchIntensity', parseFloat(e.target.value))}
              className="accent-[#d92632]"
            />
          </label>

          <div className="flex flex-col gap-3 pt-2 border-t border-[#e8e6e1]/12 text-xs text-[#d6d4cf]">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Shooter Mode (Weapons & Aim)</span>
              <input
                type="checkbox"
                data-testid="toggle-shooter"
                checked={settings.shooterEnabled}
                onChange={(e) => update('shooterEnabled', e.target.checked)}
                className="w-4 h-4 accent-[#d92632]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Microphone (Monsters Hear Voice)</span>
              <input
                type="checkbox"
                data-testid="toggle-mic"
                checked={settings.micDetectionEnabled}
                onChange={(e) => update('micDetectionEnabled', e.target.checked)}
                className="w-4 h-4 accent-[#d92632]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Blind Monsters (Hearing Only)</span>
              <input
                type="checkbox"
                data-testid="toggle-blind-hearing"
                checked={settings.blindHearingMode}
                onChange={(e) => update('blindHearingMode', e.target.checked)}
                className="w-4 h-4 accent-[#d92632]"
              />
            </label>
            <label
              className={`flex items-center justify-between ${
                settings.difficulty === 'easy' || settings.difficulty === 'normal' || settings.difficulty === 'hard'
                  ? 'cursor-pointer'
                  : 'opacity-55 cursor-not-allowed'
              }`}
              title="Available on Easy, Normal, and Hard difficulties"
            >
              <span>
                Darker Lighting{' '}
                <span className="text-[10px] text-[#9096a0]">
                  {settings.difficulty === 'blackout'
                    ? '(Blackout Always)'
                    : settings.difficulty === 'nightmare'
                      ? '(Easy–Hard)'
                      : '(Optional)'}
                </span>
              </span>
              <input
                type="checkbox"
                data-testid="toggle-darker"
                disabled={
                  !(settings.difficulty === 'easy' || settings.difficulty === 'normal' || settings.difficulty === 'hard')
                }
                checked={settings.difficulty === 'blackout' ? true : settings.darkerAtmosphere}
                onChange={(e) => update('darkerAtmosphere', e.target.checked)}
                className="w-4 h-4 accent-[#d92632]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Mute Audio</span>
              <input
                type="checkbox"
                checked={settings.muted}
                onChange={(e) => update('muted', e.target.checked)}
                className="w-4 h-4 accent-[#d92632]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Camera Head Bob</span>
              <input
                type="checkbox"
                checked={settings.headBob}
                onChange={(e) => update('headBob', e.target.checked)}
                className="w-4 h-4 accent-[#d92632]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Show FPS Counter</span>
              <input
                type="checkbox"
                data-testid="toggle-show-fps"
                checked={settings.showFps}
                onChange={(e) => update('showFps', e.target.checked)}
                className="w-4 h-4 accent-[#d92632]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Invert Mouse Y</span>
              <input
                type="checkbox"
                checked={settings.invertY}
                onChange={(e) => update('invertY', e.target.checked)}
                className="w-4 h-4 accent-[#d92632]"
              />
            </label>
          </div>

          {onExportBackup && onImportBackup && (
            <div className="flex flex-col gap-2 pt-3 border-t border-[#e8e6e1]/12">
              <div className="text-xs font-medium text-[#c5c9d0]">Full Backup (Monsters, Sounds & Progress)</div>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                aria-label="Restore game backup JSON"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setRestoring(true);
                  setBackupStatus(null);
                  onImportBackup(file)
                    .then((msg) => setBackupStatus({ kind: 'ok', text: msg }))
                    .catch((err) =>
                      setBackupStatus({
                        kind: 'err',
                        text: err instanceof Error ? err.message : 'Failed to restore backup.',
                      }),
                    )
                    .finally(() => setRestoring(false));
                }}
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const fn = onExportBackup();
                      setBackupStatus({ kind: 'ok', text: `Saved ${fn}` });
                    } catch {
                      setBackupStatus({ kind: 'err', text: 'Backup export failed.' });
                    }
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 bg-[#161b23] border border-[#e8e6e1]/18 hover:border-[#e8e6e1]/48 text-xs font-medium text-[#e8e6e1] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#7dffb3]" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => backupInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 bg-[#161b23] border border-[#e8e6e1]/18 hover:border-[#e8e6e1]/48 disabled:opacity-50 text-xs font-medium text-[#e8e6e1] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#86f2ff]" />
                  <span>{restoring ? 'Loading...' : 'Upload'}</span>
                </button>
              </div>
              {backupStatus && (
                <p
                  className={`text-[11px] font-medium ${
                    backupStatus.kind === 'ok' ? 'text-[#7dffb3]' : 'text-[#ff7a82]'
                  }`}
                >
                  {backupStatus.text}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
