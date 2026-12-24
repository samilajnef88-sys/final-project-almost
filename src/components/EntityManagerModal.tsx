import { useRef, useState, useEffect, type ChangeEvent, type DragEvent } from 'react';
import {
  Upload,
  Download,
  X,
  Trash2,
  Edit3,
  Check,
  Plus,
  Volume2,
  Square,
  Music,
} from 'lucide-react';
import type { CustomEnemy, EnemyArchetype, EnemySoundClip } from '../types/game';
import { cropImageToSquareDataUrl, isSupportedImageFile, readFileAsDataUrl } from '../utils/imageCrop';

interface EntityManagerModalProps {
  enemies: CustomEnemy[];
  onSaveEnemy: (enemy: CustomEnemy) => Promise<void>;
  onDeleteEnemy: (id: string) => Promise<void>;
  onToggleEnemy: (enemy: CustomEnemy) => Promise<void>;
  onExportBackup: () => string;
  onImportBackup: (file: File) => Promise<string>;
  onClose: () => void;
}

const ARCHETYPE_OPTIONS: Array<{ id: EnemyArchetype; label: string; desc: string }> = [
  { id: 'chaser', label: 'Chaser', desc: 'Relentless speed-up on approach' },
  { id: 'stalker', label: 'Stalker', desc: 'Creeps when watched, lunges unseen' },
  { id: 'flanker', label: 'Flanker', desc: 'Intercepts your escape direction' },
];

const ACCENT_SWATCHES = ['#d92632', '#5fa4ad', '#d48236', '#c9a646', '#9b6bc7', '#d1d5db'];
const MAX_AUDIO_CLIPS = 10;
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

function isSupportedAudioFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('audio/')) return true;
  return /\.(mp3|wav|ogg|webm|m4a)$/i.test(file.name);
}

export function EntityManagerModal({
  enemies,
  onSaveEnemy,
  onDeleteEnemy,
  onToggleEnemy,
  onExportBackup,
  onImportBackup,
  onClose,
}: EntityManagerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [rawImageUrl, setRawImageUrl] = useState<string | null>(null);
  const [previewSquareUrl, setPreviewSquareUrl] = useState<string | null>(null);
  const [cropFocusX, setCropFocusX] = useState(0.5);
  const [cropFocusY, setCropFocusY] = useState(0.32);
  const [cropZoom, setCropZoom] = useState(1.0);
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0);
  const [archetype, setArchetype] = useState<EnemyArchetype>('chaser');
  const [accentColor, setAccentColor] = useState('#d92632');
  const [soundPitch, setSoundPitch] = useState(1.0);
  const [soundClips, setSoundClips] = useState<EnemySoundClip[]>([]);
  const [soundIntervalSec, setSoundIntervalSec] = useState(4.5);
  const [playingClipId, setPlayingClipId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [importingBackup, setImportingBackup] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Stop any preview audio when closing
  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  // Re-generate live square preview whenever crop parameters change
  useEffect(() => {
    if (!rawImageUrl) {
      setPreviewSquareUrl(null);
      return;
    }
    let cancelled = false;
    cropImageToSquareDataUrl(rawImageUrl, cropFocusX, cropFocusY, cropZoom)
      .then((cropped) => {
        if (!cancelled) setPreviewSquareUrl(cropped);
      })
      .catch(() => {
        if (!cancelled) setError('Failed to process uploaded image.');
      });
    return () => {
      cancelled = true;
    };
  }, [rawImageUrl, cropFocusX, cropFocusY, cropZoom]);

  const stopAudioPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setPlayingClipId(null);
  };

  const toggleAudioPreview = (clip: EnemySoundClip) => {
    if (playingClipId === clip.id) {
      stopAudioPreview();
      return;
    }
    stopAudioPreview();
    const audio = new Audio(clip.dataUrl);
    audio.playbackRate = Math.max(0.6, Math.min(1.6, soundPitch));
    audio.onended = () => setPlayingClipId(null);
    audio.onerror = () => {
      setPlayingClipId(null);
      setError(`Could not preview "${clip.name}".`);
    };
    previewAudioRef.current = audio;
    setPlayingClipId(clip.id);
    void audio.play().catch(() => {
      setPlayingClipId(null);
    });
  };

  const resetForm = () => {
    stopAudioPreview();
    setEditingId(null);
    setName('');
    setRawImageUrl(null);
    setPreviewSquareUrl(null);
    setCropFocusX(0.5);
    setCropFocusY(0.32);
    setCropZoom(1.0);
    setSpeedMultiplier(1.0);
    setArchetype('chaser');
    setAccentColor('#d92632');
    setSoundPitch(1.0);
    setSoundClips([]);
    setSoundIntervalSec(4.5);
    setError(null);
  };

  const handleFileSelected = async (file: File) => {
    setError(null);
    if (!isSupportedImageFile(file)) {
      setError('Upload a JPG, PNG, or WEBP image.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Image is too large (max 12 MB).');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setRawImageUrl(dataUrl);
      if (!name.trim()) {
        const clean = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        setName(clean.slice(0, 24) || 'Custom Friend');
      }
    } catch {
      setError('Could not read the selected file.');
    }
  };

  const handleAudioFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const remaining = MAX_AUDIO_CLIPS - soundClips.length;
    if (remaining <= 0) {
      setError(`Maximum ${MAX_AUDIO_CLIPS} voice clips per monster.`);
      return;
    }
    const added: EnemySoundClip[] = [];
    for (let i = 0; i < Math.min(files.length, remaining); i++) {
      const file = files[i];
      if (!isSupportedAudioFile(file)) {
        setError(`Skipped "${file.name}" — upload MP3, WAV, OGG, WEBM, or M4A audio.`);
        continue;
      }
      if (file.size > MAX_AUDIO_BYTES) {
        setError(`Skipped "${file.name}" — max 4 MB per clip.`);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 44) || `Clip ${soundClips.length + added.length + 1}`;
        added.push({
          id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: cleanName,
          dataUrl,
          mimeType: file.type || 'audio/mpeg',
        });
      } catch {
        setError(`Could not read "${file.name}".`);
      }
    }
    if (added.length > 0) {
      setSoundClips((prev) => [...prev, ...added].slice(0, MAX_AUDIO_CLIPS));
    }
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFileSelected(file);
    e.target.value = '';
  };

  const onAudioInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleAudioFilesSelected(e.target.files);
    e.target.value = '';
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileSelected(file);
  };

  const handleEdit = (enemy: CustomEnemy) => {
    stopAudioPreview();
    setEditingId(enemy.id);
    setName(enemy.name);
    setRawImageUrl(enemy.originalImageDataUrl || enemy.imageDataUrl);
    setPreviewSquareUrl(enemy.imageDataUrl);
    setCropFocusX(enemy.cropFocusX ?? 0.5);
    setCropFocusY(enemy.cropFocusY ?? 0.32);
    setCropZoom(enemy.cropZoom ?? 1.0);
    setSpeedMultiplier(enemy.speedMultiplier);
    setArchetype(enemy.archetype);
    setAccentColor(enemy.accentColor || '#d92632');
    setSoundPitch(enemy.soundPitch ?? 1.0);
    setSoundClips(enemy.soundClips ? [...enemy.soundClips] : []);
    setSoundIntervalSec(enemy.soundIntervalSec ?? 4.5);
    setError(null);
  };

  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a name for this entity.');
      return;
    }
    if (!previewSquareUrl) {
      setError('Upload a photo (JPG, PNG, or WEBP) first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const now = Date.now();
      const existing = editingId ? enemies.find((e) => e.id === editingId) : undefined;
      const entity: CustomEnemy = {
        id: existing ? existing.id : `custom-${now}-${Math.random().toString(36).slice(2, 7)}`,
        name: trimmed.slice(0, 28),
        imageDataUrl: previewSquareUrl,
        originalImageDataUrl: rawImageUrl || previewSquareUrl,
        cropFocusX,
        cropFocusY,
        cropZoom,
        speedMultiplier,
        archetype,
        enabled: existing ? existing.enabled : true,
        isPreset: existing?.isPreset ?? false,
        accentColor,
        soundPitch,
        soundClips,
        soundNames: soundClips.map((c) => c.name.slice(0, 48)).slice(0, MAX_AUDIO_CLIPS),
        soundIntervalSec,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      };
      await onSaveEnemy(entity);
      resetForm();
    } catch {
      setError('Failed to save entity.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Entity Creator and Roster"
    >
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#101318] border border-[#e8e6e1]/18 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#e8e6e1]/12 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-2xl font-semibold tracking-wide text-[#e8e6e1] whitespace-nowrap">
                Entity Roster
              </h2>
              <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-[#26d975]/16 border border-[#26d975]/45 text-[#7dffb3] shrink-0">
                Open to All
              </span>
              <span
                data-testid="unlimited-monsters-badge"
                className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-[#d92632]/16 border border-[#d92632]/45 text-[#ff9aa0] shrink-0"
              >
                Unlimited
              </span>
            </div>
            <p className="text-xs text-[#9096a0] mt-0.5 truncate">
              Add unlimited custom monsters and voice clips. All entries save permanently.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              aria-label="Upload backup JSON file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setImportingBackup(true);
                setBackupNotice(null);
                onImportBackup(file)
                  .then((msg) => setBackupNotice({ kind: 'ok', text: msg }))
                  .catch((err) =>
                    setBackupNotice({
                      kind: 'err',
                      text: err instanceof Error ? err.message : 'Failed to import backup.',
                    }),
                  )
                  .finally(() => setImportingBackup(false));
              }}
            />
            <button
              type="button"
              data-testid="export-backup-btn"
              onClick={() => {
                try {
                  const filename = onExportBackup();
                  setBackupNotice({ kind: 'ok', text: `Downloaded ${filename} with all monsters & sounds.` });
                } catch {
                  setBackupNotice({ kind: 'err', text: 'Could not generate backup file.' });
                }
              }}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#161b23] border border-[#e8e6e1]/20 hover:border-[#e8e6e1]/50 text-xs font-medium text-[#e8e6e1] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#7dffb3]" />
              <span>Download Backup</span>
            </button>
            <button
              type="button"
              data-testid="import-backup-btn"
              disabled={importingBackup}
              onClick={() => backupInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#161b23] border border-[#e8e6e1]/20 hover:border-[#e8e6e1]/50 disabled:opacity-50 text-xs font-medium text-[#e8e6e1] cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-[#86f2ff]" />
              <span>{importingBackup ? 'Restoring...' : 'Upload Backup'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close entity manager"
              className="w-9 h-9 flex items-center justify-center border border-[#e8e6e1]/18 text-[#c8ccd2] hover:text-white hover:border-[#e8e6e1]/45 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {backupNotice && (
          <div
            className={`px-6 py-2 text-xs font-medium border-b shrink-0 flex items-center justify-between ${
              backupNotice.kind === 'ok'
                ? 'bg-[#0e291b]/90 border-[#26d975]/40 text-[#7dffb3]'
                : 'bg-[#2a1215]/90 border-[#d92632]/50 text-[#ff8b91]'
            }`}
          >
            <span>{backupNotice.text}</span>
            <button
              type="button"
              onClick={() => setBackupNotice(null)}
              className="text-[11px] opacity-80 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto horror-scroll">
          {/* Left: Open Creator */}
          <div className="lg:col-span-5 p-6 border-b lg:border-b-0 lg:border-r border-[#e8e6e1]/12 flex flex-col gap-4">
              <>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#e8e6e1]">
                    {editingId ? 'Edit Monster' : 'Create Custom Monster'}
                  </h3>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs text-[#9096a0] hover:text-[#e8e6e1] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> New
                    </button>
                  )}
                </div>

                {/* Drop zone + Square face crop preview */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={onDrop}
                  className={`border border-dashed p-3.5 flex flex-col items-center gap-2.5 transition-colors ${
                    dragActive ? 'border-[#d92632] bg-[#d92632]/10' : 'border-[#e8e6e1]/24 bg-[#0a0c0f]'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    onChange={onInputChange}
                    className="hidden"
                    aria-label="Upload monster photo"
                  />

                  {previewSquareUrl ? (
                    <div
                      className="relative w-28 h-28 bg-[#171b22] border border-[#e8e6e1]/20 overflow-hidden"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, #1d222b 25%, transparent 25%), linear-gradient(-45deg, #1d222b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1d222b 75%), linear-gradient(-45deg, transparent 75%, #1d222b 75%)',
                        backgroundSize: '16px 16px',
                        backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                      }}
                    >
                      <img
                        src={previewSquareUrl}
                        alt={name || 'Entity face preview'}
                        className="w-full h-full object-contain"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  ) : (
                    <div className="w-28 h-28 flex flex-col items-center justify-center bg-[#14171d] border border-[#e8e6e1]/12 text-[#7f8690]">
                      <Upload className="w-6 h-6 mb-1.5" />
                      <span className="text-[10px] text-center px-2">JPG, PNG, or WEBP</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-1.5 bg-[#1b2029] border border-[#e8e6e1]/24 text-xs font-medium text-[#e8e6e1] hover:border-[#e8e6e1]/55 cursor-pointer whitespace-nowrap"
                  >
                    {previewSquareUrl ? 'Replace Photo' : 'Upload Photo'}
                  </button>
                </div>

                {/* Face framing / square crop controls */}
                {rawImageUrl && (
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <label className="flex flex-col gap-1 text-[#a4aab3]">
                      <span className="tabular-nums">Zoom {cropZoom.toFixed(1)}x</span>
                      <input
                        type="range"
                        min={1}
                        max={2.6}
                        step={0.1}
                        value={cropZoom}
                        onChange={(e) => setCropZoom(parseFloat(e.target.value))}
                        className="accent-[#d92632]"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#a4aab3]">
                      <span>Focus X</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={cropFocusX}
                        onChange={(e) => setCropFocusX(parseFloat(e.target.value))}
                        className="accent-[#d92632]"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[#a4aab3]">
                      <span>Focus Y</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={cropFocusY}
                        onChange={(e) => setCropFocusY(parseFloat(e.target.value))}
                        className="accent-[#d92632]"
                      />
                    </label>
                  </div>
                )}

                {/* Name */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[#c5c9d0]">Monster Name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Backrooms Smiler"
                    maxLength={28}
                    className="px-3 py-2 bg-[#0a0c0f] border border-[#e8e6e1]/20 text-sm text-[#e8e6e1] placeholder-[#676d77] focus:outline-none focus:border-[#d92632]"
                  />
                </label>

                {/* Archetype */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[#c5c9d0]">Chase Behavior</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ARCHETYPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setArchetype(opt.id)}
                        title={opt.desc}
                        className={`py-1.5 px-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                          archetype === opt.id
                            ? 'bg-[#d92632] border-[#d92632] text-white'
                            : 'bg-[#141820] border-[#e8e6e1]/16 text-[#c5c9d0] hover:border-[#e8e6e1]/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Speed & Voice Pitch */}
                <div className="grid grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1 text-xs text-[#c5c9d0]">
                    <span className="flex justify-between">
                      <span>Speed</span>
                      <span className="font-mono tabular-nums">{speedMultiplier.toFixed(2)}x</span>
                    </span>
                    <input
                      type="range"
                      min={0.6}
                      max={1.6}
                      step={0.05}
                      value={speedMultiplier}
                      onChange={(e) => setSpeedMultiplier(parseFloat(e.target.value))}
                      className="accent-[#d92632]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-[#c5c9d0]">
                    <span className="flex justify-between">
                      <span>Voice Pitch</span>
                      <span className="font-mono tabular-nums">{soundPitch.toFixed(2)}x</span>
                    </span>
                    <input
                      type="range"
                      min={0.6}
                      max={1.5}
                      step={0.05}
                      value={soundPitch}
                      onChange={(e) => setSoundPitch(parseFloat(e.target.value))}
                      className="accent-[#d92632]"
                    />
                  </label>
                </div>

                {/* Multi-Clip Random Chase Voice Uploader */}
                <div className="flex flex-col gap-2 pt-2 border-t border-[#e8e6e1]/12">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#c5c9d0] flex items-center gap-1.5">
                      <Music className="w-3.5 h-3.5 text-[#d92632]" />
                      Chase Voice Clips ({soundClips.length}/{MAX_AUDIO_CLIPS})
                    </span>
                    <button
                      type="button"
                      onClick={() => audioInputRef.current?.click()}
                      disabled={soundClips.length >= MAX_AUDIO_CLIPS}
                      className="px-2.5 py-1 bg-[#1b2029] border border-[#e8e6e1]/22 hover:border-[#e8e6e1]/50 disabled:opacity-40 text-[11px] font-medium text-[#e8e6e1] cursor-pointer whitespace-nowrap"
                    >
                      + Add Audio Files
                    </button>
                    <input
                      ref={audioInputRef}
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                      multiple
                      onChange={onAudioInputChange}
                      className="hidden"
                      aria-label="Upload multiple chase sound files"
                    />
                  </div>
                  <p className="text-[11px] text-[#7f8690]">
                    Plays a random clip in 3D space while chasing (MP3, WAV, OGG, M4A, WEBM).
                  </p>

                  {soundClips.length > 0 && (
                    <div className="flex flex-col gap-1.5 max-h-32 overflow-y-auto horror-scroll pr-1">
                      {soundClips.map((clip) => (
                        <div
                          key={clip.id}
                          className="flex items-center gap-2 px-2.5 py-1.5 bg-[#0a0c0f] border border-[#e8e6e1]/14 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => toggleAudioPreview(clip)}
                            aria-label={playingClipId === clip.id ? `Stop ${clip.name}` : `Play ${clip.name}`}
                            className="w-6 h-6 shrink-0 flex items-center justify-center bg-[#181d25] border border-[#e8e6e1]/18 text-[#e8e6e1] hover:border-[#d92632] cursor-pointer"
                          >
                            {playingClipId === clip.id ? (
                              <Square className="w-2.5 h-2.5 fill-current" />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                          </button>
                          <span className="flex-1 min-w-0 truncate text-[#d6d4cf]">{clip.name}</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (playingClipId === clip.id) stopAudioPreview();
                              setSoundClips((prev) => prev.filter((c) => c.id !== clip.id));
                            }}
                            aria-label={`Remove ${clip.name}`}
                            className="w-6 h-6 shrink-0 flex items-center justify-center text-[#8a9099] hover:text-[#ff5f68] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {soundClips.length > 0 && (
                    <label className="flex flex-col gap-1 text-xs text-[#c5c9d0] pt-1">
                      <span className="flex justify-between">
                        <span>Avg Delay Between Lines</span>
                        <span className="font-mono tabular-nums">{soundIntervalSec.toFixed(1)}s</span>
                      </span>
                      <input
                        type="range"
                        min={2.0}
                        max={10.0}
                        step={0.5}
                        value={soundIntervalSec}
                        onChange={(e) => setSoundIntervalSec(parseFloat(e.target.value))}
                        className="accent-[#d92632]"
                      />
                    </label>
                  )}
                </div>

                {/* Glow Accent */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-medium text-[#c5c9d0]">Aura & Radar Tint</span>
                  <div className="flex items-center gap-2">
                    {ACCENT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Select tint ${hex}`}
                        onClick={() => setAccentColor(hex)}
                        className={`w-6 h-6 border cursor-pointer ${
                          accentColor === hex ? 'border-white scale-110' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                {error && <p className="text-xs text-[#ff6b72] font-medium">{error}</p>}

                <button
                  type="button"
                  onClick={() => void handleSubmit()}
                  disabled={saving}
                  className="mt-1 py-2.5 px-4 bg-[#d92632] hover:bg-[#ee313e] disabled:opacity-50 text-white text-sm font-semibold tracking-wide transition-colors cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Monster to Roster'}
                </button>
              </>
          </div>

          {/* Right: Saved Roster */}
          <div className="lg:col-span-7 p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#e8e6e1]">
                Saved Monsters ({enemies.length})
              </h3>
              <span className="text-xs text-[#9096a0]">
                Toggle checkmarks for Custom Hunt
              </span>
            </div>

            {enemies.length === 0 ? (
              <div className="py-16 text-center text-sm text-[#8a9099] border border-dashed border-[#e8e6e1]/15">
                No monsters available yet.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {enemies.map((enemy) => {
                  const clipCount = enemy.soundClips?.length ?? enemy.soundNames?.length ?? 0;
                  return (
                    <div
                      key={enemy.id}
                      className={`p-3 border flex items-center gap-3.5 transition-colors ${
                        enemy.enabled
                          ? 'bg-[#151921] border-[#e8e6e1]/20'
                          : 'bg-[#0e1116] border-[#e8e6e1]/10 opacity-70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void onToggleEnemy(enemy)}
                        aria-label={`${enemy.enabled ? 'Disable' : 'Enable'} ${enemy.name} for Custom Hunt`}
                        className={`w-5 h-5 shrink-0 flex items-center justify-center border cursor-pointer ${
                          enemy.enabled
                            ? 'bg-[#d92632] border-[#d92632] text-white'
                            : 'bg-transparent border-[#e8e6e1]/30'
                        }`}
                      >
                        {enemy.enabled && <Check className="w-3.5 h-3.5" />}
                      </button>

                      <div className="w-14 h-14 shrink-0 bg-[#0b0d11] border border-[#e8e6e1]/14 overflow-hidden">
                        <img
                          src={enemy.imageDataUrl}
                          alt={enemy.name}
                          className="w-full h-full object-contain"
                          referrerPolicy="no-referrer"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2 h-2 shrink-0"
                            style={{ backgroundColor: enemy.accentColor || '#d92632' }}
                          />
                          <span className="text-sm font-semibold text-[#e8e6e1] truncate">
                            {enemy.name}
                          </span>
                          {clipCount > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#1f2633] border border-[#e8e6e1]/15 text-[#c8ccd2] shrink-0">
                              {clipCount} audio {clipCount === 1 ? 'clip' : 'clips'}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#9096a0] tabular-nums mt-0.5 whitespace-nowrap">
                          {enemy.archetype[0].toUpperCase() + enemy.archetype.slice(1)} · {enemy.speedMultiplier.toFixed(2)}x · {enemy.soundPitch.toFixed(2)}x pitch · {enemy.isPreset ? 'Starter' : 'Custom'}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEdit(enemy)}
                          aria-label={`Edit ${enemy.name}`}
                          className="w-8 h-8 flex items-center justify-center text-[#b0b5be] hover:text-white hover:bg-[#232934] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteEnemy(enemy.id)}
                          aria-label={`Delete ${enemy.name}`}
                          className="w-8 h-8 flex items-center justify-center text-[#b0b5be] hover:text-[#ff5f68] hover:bg-[#2a1518] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
