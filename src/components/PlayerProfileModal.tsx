import { useState } from 'react';
import { X, Copy, Check, User } from 'lucide-react';
import type { LocalPlayerProfile, PlayerAccessoryId, PlayerStyleId } from '../types/game';
import { SUIT_COLOR_PRESETS, VISOR_COLOR_PRESETS } from '../utils/playerProfile';

interface PlayerProfileModalProps {
  profile: LocalPlayerProfile;
  onSaveProfile: (next: LocalPlayerProfile) => void;
  onClose: () => void;
}

const STYLE_OPTIONS: Array<{ id: PlayerStyleId; label: string; desc: string }> = [
  { id: 'survivor', label: 'Survivor', desc: 'Balanced tactical jacket' },
  { id: 'hoodie', label: 'Hoodie', desc: 'Relaxed street silhouette' },
  { id: 'hazmat', label: 'Hazmat', desc: 'Full protective containment suit' },
  { id: 'scout', label: 'Scout', desc: 'Sleek lightweight runner build' },
];

const ACCESSORY_OPTIONS: Array<{ id: PlayerAccessoryId; label: string }> = [
  { id: 'backpack', label: 'Backpack' },
  { id: 'headset', label: 'Headset' },
  { id: 'halo', label: 'Glow Ring' },
  { id: 'none', label: 'None' },
];

export function PlayerAvatarSvg({
  suitColor,
  visorColor,
  style,
  accessory,
  size = 148,
}: {
  suitColor: string;
  visorColor: string;
  style: PlayerStyleId;
  accessory: PlayerAccessoryId;
  size?: number;
}) {
  const bodyW = style === 'hazmat' ? 56 : style === 'scout' ? 42 : 48;
  const bodyX = 60 - bodyW / 2;

  return (
    <svg width={size} height={size} viewBox="0 0 120 132" aria-label="Player appearance preview">
      {/* Ground shadow */}
      <ellipse cx="60" cy="120" rx="28" ry="6" fill="rgba(0,0,0,0.45)" />

      {/* Backpack behind body */}
      {accessory === 'backpack' && (
        <rect
          x={bodyX - 8}
          y="58"
          width={bodyW + 16}
          height="36"
          rx="6"
          fill="#22262e"
          stroke="#464d59"
          strokeWidth="1.5"
        />
      )}

      {/* Glow ring halo above head */}
      {accessory === 'halo' && (
        <ellipse
          cx="60"
          cy="14"
          rx="18"
          ry="4.5"
          fill="none"
          stroke={visorColor}
          strokeWidth="3"
        />
      )}

      {/* Torso */}
      <rect
        x={bodyX}
        y="50"
        width={bodyW}
        height="52"
        rx={style === 'hazmat' ? 14 : 10}
        fill={suitColor}
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.5"
      />
      {/* Chest harness stripe */}
      <line x1={bodyX + 10} y1="54" x2={bodyX + 10} y2="96" stroke="rgba(0,0,0,0.28)" strokeWidth="3" />
      <line x1={bodyX + bodyW - 10} y1="54" x2={bodyX + bodyW - 10} y2="96" stroke="rgba(0,0,0,0.28)" strokeWidth="3" />

      {/* Legs */}
      <rect x="44" y="98" width="12" height="22" rx="4" fill="#1d222a" />
      <rect x="64" y="98" width="12" height="22" rx="4" fill="#1d222a" />

      {/* Hoodie collar */}
      {style === 'hoodie' && (
        <ellipse cx="60" cy="52" rx="22" ry="8" fill={suitColor} stroke="rgba(0,0,0,0.28)" strokeWidth="1.5" />
      )}

      {/* Head */}
      <circle
        cx="60"
        cy="34"
        r={style === 'hazmat' ? 19 : 17}
        fill={style === 'hazmat' ? suitColor : '#e5dcd0'}
        stroke="rgba(0,0,0,0.25)"
        strokeWidth="1.5"
      />

      {/* Headset accessory */}
      {accessory === 'headset' && (
        <>
          <path d="M41 34 A 19 19 0 0 1 79 34" fill="none" stroke="#1f2329" strokeWidth="3.5" />
          <rect x="37" y="29" width="7" height="12" rx="2" fill={visorColor} stroke="#1f2329" strokeWidth="1.5" />
          <rect x="76" y="29" width="7" height="12" rx="2" fill={visorColor} stroke="#1f2329" strokeWidth="1.5" />
        </>
      )}

      {/* Glowing Visor / Headlamp */}
      <rect
        x={style === 'hazmat' ? 46 : 48}
        y="28"
        width={style === 'hazmat' ? 28 : 24}
        height={style === 'hazmat' ? 12 : 8}
        rx="3"
        fill={visorColor}
        stroke="#0b0d11"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export function PlayerProfileModal({ profile, onSaveProfile, onClose }: PlayerProfileModalProps) {
  const [name, setName] = useState(profile.name);
  const [suitColor, setSuitColor] = useState(profile.appearance.suitColor);
  const [visorColor, setVisorColor] = useState(profile.appearance.visorColor);
  const [style, setStyle] = useState<PlayerStyleId>(profile.appearance.style);
  const [accessory, setAccessory] = useState<PlayerAccessoryId>(profile.appearance.accessory);
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(profile.friendCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleSave = () => {
    onSaveProfile({
      ...profile,
      name: name.trim().slice(0, 20) || 'Survivor',
      appearance: { suitColor, visorColor, style, accessory },
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Player Profile and Appearance"
    >
      <div className="w-full max-w-2xl bg-[#101318] border border-[#e8e6e1]/18 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e8e6e1]/12">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide text-[#e8e6e1] flex items-center gap-2">
              <User className="w-5 h-5 text-[#d92632]" />
              <span>Player Name & Appearance</span>
            </h2>
            <p className="text-xs text-[#9096a0] mt-0.5">
              Sign in with just a name — customize how friends see you in multiplayer runs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile editor"
            className="w-9 h-9 flex items-center justify-center border border-[#e8e6e1]/18 text-[#c8ccd2] hover:text-white hover:border-[#e8e6e1]/45 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Left Preview */}
          <div className="md:col-span-5 flex flex-col items-center justify-center gap-3 p-5 bg-[#0a0c10] border border-[#e8e6e1]/14">
            <PlayerAvatarSvg
              suitColor={suitColor}
              visorColor={visorColor}
              style={style}
              accessory={accessory}
              size={148}
            />
            <div className="text-sm font-semibold text-[#e8e6e1] truncate max-w-full">
              {name.trim() || 'Survivor'}
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="flex items-center gap-2 px-3 py-1.5 bg-[#151922] border border-[#e8e6e1]/18 hover:border-[#e8e6e1]/45 text-xs font-mono text-[#c5c9d0] cursor-pointer"
            >
              <span>{profile.friendCode}</span>
              {copied ? <Check className="w-3.5 h-3.5 text-[#5dff9f]" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Right Controls */}
          <div className="md:col-span-7 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#c5c9d0]">Display Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={20}
                placeholder="Enter your name"
                className="px-3 py-2 bg-[#0a0c0f] border border-[#e8e6e1]/22 text-sm text-[#e8e6e1] focus:outline-none focus:border-[#d92632]"
              />
            </label>

            {/* Outfit Style */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#c5c9d0]">Suit Style</span>
              <div className="grid grid-cols-2 gap-2">
                {STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStyle(opt.id)}
                    className={`p-2 text-left border text-xs cursor-pointer transition-colors ${
                      style === opt.id
                        ? 'bg-[#d92632]/20 border-[#d92632] text-white'
                        : 'bg-[#141820] border-[#e8e6e1]/14 text-[#b8bcc4] hover:border-[#e8e6e1]/40'
                    }`}
                  >
                    <div className="font-semibold">{opt.label}</div>
                    <div className="text-[10px] text-[#9096a0] mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Suit Color */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#c5c9d0]">Suit Color</span>
              <div className="flex flex-wrap gap-2">
                {SUIT_COLOR_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={`Suit color ${c.label}`}
                    onClick={() => setSuitColor(c.hex)}
                    className={`w-7 h-7 border cursor-pointer ${
                      suitColor.toLowerCase() === c.hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-white/25'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Visor / Headlamp Color */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#c5c9d0]">Visor / Headlamp Color</span>
              <div className="flex flex-wrap gap-2">
                {VISOR_COLOR_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={`Visor color ${c.label}`}
                    onClick={() => setVisorColor(c.hex)}
                    className={`w-7 h-7 border cursor-pointer ${
                      visorColor.toLowerCase() === c.hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-white/25'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Accessory */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#c5c9d0]">Accessory</span>
              <div className="grid grid-cols-4 gap-1.5">
                {ACCESSORY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAccessory(opt.id)}
                    className={`py-1.5 px-2 text-xs font-medium border cursor-pointer ${
                      accessory === opt.id
                        ? 'bg-[#e8e6e1] border-[#e8e6e1] text-[#0b0d10]'
                        : 'bg-[#141820] border-[#e8e6e1]/16 text-[#c5c9d0] hover:border-[#e8e6e1]/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-[#171b24] border border-[#e8e6e1]/18 text-xs text-[#c5c9d0] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-5 py-2 bg-[#d92632] hover:bg-[#f0323f] text-xs font-semibold text-white cursor-pointer"
              >
                Save Look
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
