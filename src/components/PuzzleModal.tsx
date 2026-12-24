import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Cpu, KeyRound, RotateCw, CheckCircle2, Waves, Cable, CreditCard, Hash } from 'lucide-react';
import type { PuzzleKind } from '../types/game';
import {
  evaluateCardSwipe,
  evaluateCircuitGrid,
  evaluateFrequencyMatch,
  evaluateKeypadGuess,
  evaluateManifoldTap,
  generateCircuitPuzzle,
  generateFrequencyPuzzle,
  generateKeypadPuzzle,
  generateManifoldSequence,
  generateWiresPuzzle,
  getCellOpenings,
  getPuzzleLabel,
  isWiresSolved,
  type CardSwipeVerdict,
  type CircuitCell,
  type DigitFeedback,
  type FrequencyTarget,
} from '../game/puzzles';

interface PuzzleModalProps {
  puzzleId: string;
  kind: PuzzleKind;
  levelNumber: number;
  pausesGame?: boolean;
  onSolve: (puzzleId: string) => void;
  onTick?: (pitch?: number) => void;
  onClose: () => void;
}

function buildWavePath(p: FrequencyTarget, width = 340, height = 104): string {
  const midY = height / 2;
  const maxAmp = height * 0.4;
  const pts: string[] = [];
  const steps = 80;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = t * width;
    const angle = t * Math.PI * 2 * p.freq + (p.phase / 100) * Math.PI * 2;
    const y = midY - Math.sin(angle) * (p.amp / 100) * maxAmp;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

export function PuzzleModal({
  puzzleId,
  kind,
  levelNumber,
  pausesGame = true,
  onSolve,
  onTick,
  onClose,
}: PuzzleModalProps) {
  const seed = useMemo(
    () => levelNumber * 131 + puzzleId.charCodeAt(puzzleId.length - 1) * 17,
    [levelNumber, puzzleId],
  );
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const onCloseRef = useRef(onClose);
  const onSolveRef = useRef(onSolve);
  onCloseRef.current = onClose;
  onSolveRef.current = onSolve;

  // 1. Keypad state
  const keypadData = useMemo(() => generateKeypadPuzzle(seed), [seed]);
  const [guessDigits, setGuessDigits] = useState<string>('');
  const [attempts, setAttempts] = useState<Array<{ guess: string; feedback: DigitFeedback[] }>>([]);

  // 2. Circuit state
  const [circuitGrid, setCircuitGrid] = useState<CircuitCell[][]>(() => generateCircuitPuzzle(seed));
  const circuitEval = useMemo(() => evaluateCircuitGrid(circuitGrid), [circuitGrid]);

  // 3. Frequency Tuner state
  const freqTarget = useMemo(() => generateFrequencyPuzzle(seed), [seed]);
  const [freqCurrent, setFreqCurrent] = useState<FrequencyTarget>({ amp: 50, freq: 2.0, phase: 0 });
  const freqEval = useMemo(() => evaluateFrequencyMatch(freqTarget, freqCurrent), [freqTarget, freqCurrent]);

  // 4. Among Us Fix Wiring state
  const wiresData = useMemo(() => generateWiresPuzzle(seed), [seed]);
  const [selectedLeftWire, setSelectedLeftWire] = useState<string | null>(null);
  const [wireLinks, setWireLinks] = useState<Record<string, string>>({});
  const [wireMismatch, setWireMismatch] = useState(false);

  // 6. Among Us Admin Card Swipe state
  const [swipeProgress, setSwipeProgress] = useState(0);
  const [swipeVerdict, setSwipeVerdict] = useState<CardSwipeVerdict | null>(null);
  const swipeStartTimeRef = useRef<number | null>(null);
  const swipeDraggingRef = useRef(false);
  const swipeTrackRef = useRef<HTMLDivElement | null>(null);

  // 7. Among Us Unlock Manifolds (1–10) state
  const manifoldNums = useMemo(() => generateManifoldSequence(seed), [seed]);
  const [manifoldNext, setManifoldNext] = useState(1);
  const [manifoldError, setManifoldError] = useState(false);

  // Unmount-only timer cleanup + ref-backed Escape handler so live HUD updates NEVER cancel solve!
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      for (const t of timersRef.current) window.clearTimeout(t);
      timersRef.current = [];
    };
  }, []);

  const finishSolve = () => {
    if (solvedRef.current) return;
    solvedRef.current = true;
    setSolved(true);
    const t = window.setTimeout(() => onSolveRef.current(puzzleId), 380);
    timersRef.current.push(t);
  };


  // Keypad handlers
  const pressDigit = (d: string) => {
    if (solved || guessDigits.length >= 4) return;
    onTick?.(0.9 + Number(d) * 0.05);
    setGuessDigits((g) => g + d);
  };

  const submitKeypad = () => {
    if (solved || guessDigits.length !== 4) return;
    const res = evaluateKeypadGuess(keypadData.targetCode, guessDigits);
    setAttempts((prev) => [{ guess: guessDigits, feedback: res.feedback }, ...prev].slice(0, 5));
    setGuessDigits('');
    if (res.solved) {
      finishSolve();
    } else {
      onTick?.(0.62);
    }
  };

  // Circuit handlers
  const rotateCell = (r: number, c: number) => {
    if (solved) return;
    onTick?.(1.1);
    setCircuitGrid((prev) => {
      const next = prev.map((row, ri) =>
        row.map((cell, ci) =>
          ri === r && ci === c ? { ...cell, rotation: (cell.rotation + 1) % 4 } : cell,
        ),
      );
      if (evaluateCircuitGrid(next).solved) finishSolve();
      return next;
    });
  };

  // Frequency Tuner check
  const updateFreqParam = (key: keyof FrequencyTarget, val: number) => {
    if (solved) return;
    const next = { ...freqCurrent, [key]: val };
    setFreqCurrent(next);
    const check = evaluateFrequencyMatch(freqTarget, next);
    if (check.solved) {
      onTick?.(1.55);
      finishSolve();
    }
  };

  // Fix Wiring handlers
  const handleSelectLeftWire = (id: string) => {
    if (solvedRef.current || wireLinks[id]) return;
    onTick?.(0.95);
    setWireMismatch(false);
    setSelectedLeftWire(id);
  };

  const handleSelectRightWire = (rightId: string) => {
    if (solvedRef.current || !selectedLeftWire) return;
    if (selectedLeftWire === rightId) {
      onTick?.(1.35);
      const next = { ...wireLinks, [selectedLeftWire]: rightId };
      setWireLinks(next);
      setSelectedLeftWire(null);
      setWireMismatch(false);
      if (isWiresSolved(next, wiresData.leftNodes.length)) {
        finishSolve();
      }
    } else {
      onTick?.(0.55);
      setWireMismatch(true);
      setSelectedLeftWire(null);
    }
  };

  // Card Swipe handlers (works with mouse drag, touch drag, and accessible range slide!)
  const beginCardSwipe = (clientX: number) => {
    if (solvedRef.current) return;
    swipeDraggingRef.current = true;
    swipeStartTimeRef.current = performance.now();
    setSwipeVerdict(null);
    updateCardSwipePos(clientX);
  };

  const updateCardSwipePos = (clientX: number) => {
    if (!swipeDraggingRef.current || !swipeTrackRef.current) return;
    const rect = swipeTrackRef.current.getBoundingClientRect();
    const norm = Math.max(0, Math.min(1, (clientX - rect.left - 34) / Math.max(1, rect.width - 68)));
    setSwipeProgress(norm);
  };

  const endCardSwipe = () => {
    if (!swipeDraggingRef.current) return;
    swipeDraggingRef.current = false;
    const dur = swipeStartTimeRef.current ? performance.now() - swipeStartTimeRef.current : 0;
    const verdict = evaluateCardSwipe(dur, swipeProgress);
    setSwipeVerdict(verdict);
    if (verdict === 'accepted') {
      setSwipeProgress(1);
      onTick?.(1.6);
      finishSolve();
    } else {
      onTick?.(0.55);
      setSwipeProgress(0);
    }
  };

  // Unlock Manifolds (1–10) handler
  const clickManifoldNumber = (num: number) => {
    if (solvedRef.current) return;
    const res = evaluateManifoldTap(manifoldNext, num);
    if (res.valid) {
      onTick?.(0.85 + num * 0.08);
      setManifoldError(false);
      setManifoldNext(res.nextExpected);
      if (res.solved) finishSolve();
    } else {
      onTick?.(0.5);
      setManifoldError(true);
      setManifoldNext(1);
    }
  };

  const Icon =
    kind === 'keypad'
      ? KeyRound
      : kind === 'circuit'
        ? Cpu
        : kind === 'frequency'
          ? Waves
          : kind === 'wires'
            ? Cable
              : kind === 'cardswipe'
                ? CreditCard
                : Hash;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={getPuzzleLabel(kind)}
    >
      <div
        className={`w-full max-w-md bg-[#0f1318] border p-6 flex flex-col gap-4 shadow-2xl ${
          pausesGame ? 'border-[#fb923c]/55' : 'border-[#d92632]/75'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e8e6e1]/12 pb-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 flex items-center justify-center border ${
                solved
                  ? 'bg-[#123322] border-[#26d975] text-[#5dff9f]'
                  : !pausesGame
                    ? 'bg-[#2c1012] border-[#d92632]/70 text-[#ff878e]'
                    : 'bg-[#2b1a10] border-[#fb923c]/60 text-[#fdba74]'
              }`}
            >
              {solved ? <CheckCircle2 className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-wide text-[#e8e6e1] leading-none">
                {getPuzzleLabel(kind)}
              </h2>
              <p className={`text-[11px] mt-1 ${!solved && !pausesGame ? 'text-[#ff7880] font-semibold' : 'text-[#9096a0]'}`}>
                {solved
                  ? 'Override accepted! Resuming...'
                  : pausesGame
                    ? 'Game paused while solving · Esc to exit'
                    : 'LIVE DANGER — enemies keep hunting while solving · Esc to exit'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close puzzle terminal"
            className="w-8 h-8 flex items-center justify-center border border-[#e8e6e1]/18 text-[#c8ccd2] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. KEYPAD PUZZLE */}
        {kind === 'keypad' && (
          <div className="flex flex-col gap-3">
            <div className="text-xs text-[#fdba74] bg-[#1e150e] border border-[#fb923c]/30 px-3 py-2">
              Hint: {keypadData.hintClue}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-12 flex items-center justify-center bg-[#090b0f] border border-[#e8e6e1]/24 font-mono text-2xl font-bold text-[#e8e6e1]"
                >
                  {guessDigits[idx] ??
                    (keypadData.hintDigits[idx] ? (
                      <span className="text-[#fb923c]/45">{keypadData.hintDigits[idx]}</span>
                    ) : (
                      '·'
                    ))}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => pressDigit(d)}
                  className="py-2.5 bg-[#171c24] border border-[#e8e6e1]/16 hover:border-[#fb923c] text-base font-mono font-semibold text-[#e8e6e1] cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setGuessDigits('')}
                className="py-2.5 bg-[#1f1618] border border-[#e8e6e1]/16 hover:border-[#d92632] text-xs font-semibold text-[#ff9aa0] cursor-pointer"
              >
                CLR
              </button>
              <button
                type="button"
                onClick={() => setGuessDigits((g) => g.slice(0, -1))}
                className="py-2.5 bg-[#171c24] border border-[#e8e6e1]/16 hover:border-[#e8e6e1]/45 text-xs font-semibold text-[#c5c9d0] cursor-pointer"
              >
                DEL
              </button>
              <button
                type="button"
                onClick={submitKeypad}
                disabled={guessDigits.length !== 4 || solved}
                className="py-2.5 bg-[#fb923c] hover:bg-[#ffa959] disabled:opacity-40 text-[#0c0a07] text-xs font-bold uppercase tracking-wide cursor-pointer"
              >
                Enter
              </button>
            </div>
            {attempts.length > 0 && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-[#e8e6e1]/10">
                <div className="text-[10px] text-[#9096a0] uppercase tracking-wider">
                  Green = Right spot · Amber = Wrong spot
                </div>
                {attempts.map((a, ai) => (
                  <div key={ai} className="grid grid-cols-4 gap-1.5">
                    {a.guess.split('').map((ch, ci) => {
                      const fb = a.feedback[ci];
                      const cls =
                        fb === 'exact'
                          ? 'bg-[#123c27] border-[#26d975] text-[#7dffb3]'
                          : fb === 'present'
                            ? 'bg-[#3d290f] border-[#f5c542] text-[#ffe184]'
                            : 'bg-[#15181e] border-[#e8e6e1]/12 text-[#737982]';
                      return (
                        <div key={ci} className={`py-1 text-center font-mono text-sm font-bold border ${cls}`}>
                          {ch}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 2. CIRCUIT RELAY PUZZLE */}
        {kind === 'circuit' && (
          <div className="flex flex-col gap-3 items-center">
            <p className="text-xs text-[#c5c9d0] text-center">
              Click conduits to rotate and connect <span className="text-[#fb923c] font-semibold">IN</span> (left) to{' '}
              <span className="text-[#26d975] font-semibold">OUT</span> (right).
            </p>
            <div className="flex items-center gap-2">
              <div className="text-[10px] font-mono font-bold text-[#fb923c] pr-1">IN ▶</div>
              <div className="grid grid-cols-3 gap-1.5 bg-[#090b0f] p-2 border border-[#e8e6e1]/20">
                {circuitGrid.map((row, ri) =>
                  row.map((cell, ci) => {
                    const [n, e, s, w] = getCellOpenings(cell);
                    const lit = circuitEval.poweredKeys.has(`${ri},${ci}`);
                    const stroke = solved ? '#26d975' : lit ? '#38e8ff' : '#6c7380';
                    return (
                      <button
                        key={`${ri}-${ci}`}
                        type="button"
                        onClick={() => rotateCell(ri, ci)}
                        aria-label={`Rotate conduit row ${ri + 1} column ${ci + 1}`}
                        className={`w-20 h-20 flex items-center justify-center border transition-colors cursor-pointer ${
                          solved
                            ? 'bg-[#0c2618] border-[#26d975]/70'
                            : lit
                              ? 'bg-[#0b2029] border-[#38e8ff]/70'
                              : 'bg-[#141820] border-[#e8e6e1]/18 hover:border-[#fb923c]'
                        }`}
                      >
                        <svg viewBox="0 0 64 64" className="w-16 h-16">
                          <circle cx="32" cy="32" r="6" fill={stroke} />
                          {n && <rect x="27" y="0" width="10" height="32" fill={stroke} />}
                          {s && <rect x="27" y="32" width="10" height="32" fill={stroke} />}
                          {w && <rect x="0" y="27" width="32" height="10" fill={stroke} />}
                          {e && <rect x="32" y="27" width="32" height="10" fill={stroke} />}
                        </svg>
                      </button>
                    );
                  }),
                )}
              </div>
              <div className={`text-[10px] font-mono font-bold pl-1 ${solved ? 'text-[#26d975]' : 'text-[#8c929c]'}`}>
                ▶ OUT
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCircuitGrid(generateCircuitPuzzle(seed + Math.floor(Math.random() * 50)))}
              className="flex items-center gap-1.5 text-xs text-[#9096a0] hover:text-[#e8e6e1] cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" /> Reset Board
            </button>
          </div>
        )}

        {/* 3. ANALOG RADIO FREQUENCY TUNER */}
        {kind === 'frequency' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-[#c5c9d0]">
              <span>Match the amber target wave with your cyan signal.</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  freqEval.solved ? 'text-[#5dff9f]' : 'text-[#38e8ff]'
                }`}
              >
                {Math.round(freqEval.accuracy * 100)}%
              </span>
            </div>

            <div className="bg-[#070a0d] border border-[#e8e6e1]/20 p-2">
              <svg viewBox="0 0 340 104" className="w-full h-28 block">
                <line x1="0" y1="52" x2="340" y2="52" stroke="rgba(232,230,225,0.12)" strokeDasharray="4 4" />
                <line x1="170" y1="0" x2="170" y2="104" stroke="rgba(232,230,225,0.08)" />
                <path
                  d={buildWavePath(freqTarget)}
                  fill="none"
                  stroke="#fb923c"
                  strokeOpacity="0.65"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                />
                <path
                  d={buildWavePath(freqCurrent)}
                  fill="none"
                  stroke={freqEval.solved ? '#26d975' : '#38e8ff'}
                  strokeWidth="3"
                />
              </svg>
            </div>

            <div className="flex flex-col gap-2.5 text-xs text-[#c5c9d0]">
              <label className="flex flex-col gap-1">
                <span className="flex justify-between">
                  <span>Amplitude</span>
                  <span className="font-mono tabular-nums">{freqCurrent.amp}</span>
                </span>
                <input
                  type="range"
                  min={20}
                  max={90}
                  step={5}
                  value={freqCurrent.amp}
                  onChange={(e) => updateFreqParam('amp', Number(e.target.value))}
                  className="accent-[#38e8ff]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="flex justify-between">
                  <span>Frequency</span>
                  <span className="font-mono tabular-nums">{freqCurrent.freq.toFixed(1)} Hz</span>
                </span>
                <input
                  type="range"
                  min={1.0}
                  max={6.0}
                  step={0.5}
                  value={freqCurrent.freq}
                  onChange={(e) => updateFreqParam('freq', Number(e.target.value))}
                  className="accent-[#38e8ff]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="flex justify-between">
                  <span>Phase Shift</span>
                  <span className="font-mono tabular-nums">{freqCurrent.phase}°</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  value={freqCurrent.phase}
                  onChange={(e) => updateFreqParam('phase', Number(e.target.value))}
                  className="accent-[#38e8ff]"
                />
              </label>
            </div>
          </div>
        )}

        {/* 4. AMONG US STYLE: FIX WIRING (Symbol + Letter + Color) */}
        {kind === 'wires' && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-[#c5c9d0] text-center">
              Tap a terminal on the left, then tap its matching symbol & letter on the right.
            </p>
            <div className="relative bg-[#090b0f] border border-[#e8e6e1]/20 p-4 min-h-[232px]">
              <svg
                viewBox="0 0 360 200"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                {Object.entries(wireLinks).map(([leftId, rightId]) => {
                  const li = wiresData.leftNodes.findIndex((n) => n.id === leftId);
                  const ri = wiresData.rightNodes.findIndex((n) => n.id === rightId);
                  if (li < 0 || ri < 0) return null;
                  const node = wiresData.leftNodes[li];
                  const y1 = 26 + li * 49;
                  const y2 = 26 + ri * 49;
                  return (
                    <g key={leftId}>
                      <line x1="76" y1={y1} x2="284" y2={y2} stroke={node.color} strokeWidth="7" strokeLinecap="round" />
                      <line x1="76" y1={y1} x2="284" y2={y2} stroke="rgba(255,255,255,0.35)" strokeWidth="2" strokeLinecap="round" />
                    </g>
                  );
                })}
              </svg>
              <div className="relative z-10 grid grid-cols-2 gap-y-2.5 justify-between">
                {wiresData.leftNodes.map((ln, idx) => {
                  const rn = wiresData.rightNodes[idx];
                  const leftDone = Boolean(wireLinks[ln.id]);
                  const leftActive = selectedLeftWire === ln.id;
                  const rightDone = Object.values(wireLinks).includes(rn.id);
                  return (
                    <div key={ln.id} className="contents">
                      <button
                        type="button"
                        disabled={leftDone || solved}
                        onClick={() => handleSelectLeftWire(ln.id)}
                        className={`w-20 h-10 flex items-center justify-center gap-1.5 font-mono text-sm font-bold border-2 transition-all cursor-pointer ${
                          leftDone
                            ? 'bg-[#11151b] opacity-90'
                            : leftActive
                              ? 'bg-[#1d2533] scale-105 shadow-lg'
                              : 'bg-[#141820] hover:brightness-125'
                        }`}
                        style={{ borderColor: ln.color, color: ln.color }}
                      >
                        <span>{ln.symbol}</span>
                        <span>{ln.id}</span>
                      </button>
                      <button
                        type="button"
                        disabled={rightDone || solved}
                        onClick={() => handleSelectRightWire(rn.id)}
                        className={`justify-self-end w-20 h-10 flex items-center justify-center gap-1.5 font-mono text-sm font-bold border-2 transition-all cursor-pointer ${
                          rightDone
                            ? 'bg-[#11151b] opacity-90'
                            : 'bg-[#141820] hover:brightness-125'
                        }`}
                        style={{ borderColor: rn.color, color: rn.color }}
                      >
                        <span>{rn.symbol}</span>
                        <span>{rn.id}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className={wireMismatch ? 'text-[#ff7880] font-semibold' : 'text-[#9096a0]'}>
                {wireMismatch ? 'Wrong terminal — match the same symbol & letter!' : `Connected: ${Object.keys(wireLinks).length}/4`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setWireLinks({});
                  setSelectedLeftWire(null);
                  setWireMismatch(false);
                }}
                className="flex items-center gap-1 text-[#9096a0] hover:text-[#e8e6e1] cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
          </div>
        )}

        {/* 6. AMONG US STYLE: ADMIN CARD SWIPE */}
        {kind === 'cardswipe' && (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-[#c5c9d0] text-center">
              Hold and drag the ID keycard smoothly from left to right at a steady pace.
            </p>
            <div className="bg-[#090b0f] border border-[#e8e6e1]/22 p-3 flex flex-col gap-3">
              <div
                className={`text-center font-mono text-xs font-bold tracking-widest py-1.5 border ${
                  swipeVerdict === 'accepted' || solved
                    ? 'bg-[#0e2d1b] border-[#26d975] text-[#7dffb3]'
                    : swipeVerdict === 'too_fast' || swipeVerdict === 'too_slow' || swipeVerdict === 'incomplete'
                      ? 'bg-[#2e1216] border-[#d92632] text-[#ff878e]'
                      : 'bg-[#121720] border-[#e8e6e1]/15 text-[#fdba74]'
                }`}
              >
                {swipeVerdict === 'accepted' || solved
                  ? 'ACCEPTED. THANK YOU.'
                  : swipeVerdict === 'too_fast'
                    ? 'TOO FAST. TRY AGAIN.'
                    : swipeVerdict === 'too_slow'
                      ? 'TOO SLOW. TRY AGAIN.'
                      : swipeVerdict === 'incomplete'
                        ? 'BAD READ. SWIPE ALL THE WAY.'
                        : 'PLEASE SWIPE CARD ▶'}
              </div>

              <div
                ref={swipeTrackRef}
                onPointerDown={(e) => {
                  (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                  beginCardSwipe(e.clientX);
                }}
                onPointerMove={(e) => updateCardSwipePos(e.clientX)}
                onPointerUp={endCardSwipe}
                onPointerCancel={endCardSwipe}
                className="relative h-16 bg-[#181d26] border border-[#e8e6e1]/20 cursor-grab active:cursor-grabbing touch-none overflow-hidden"
              >
                <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 h-2 bg-[#07090d] border border-[#e8e6e1]/14" />
                <div
                  className="absolute top-1.5 bottom-1.5 w-20 bg-[#d8e6f2] border-2 border-[#38b6ff] text-[#09121a] font-mono text-[10px] font-bold flex flex-col items-center justify-center shadow-lg select-none"
                  style={{ left: `calc(${swipeProgress * 100}% - ${swipeProgress * 80}px)` }}
                >
                  <div className="w-full h-2 bg-[#16202a] mb-1" />
                  <span>KEYCARD</span>
                </div>
              </div>
            </div>
            <div className="flex justify-center">
              <button
                type="button"
                data-testid="cardswipe-quick-btn"
                onClick={() => {
                  if (solvedRef.current) return;
                  setSwipeProgress(1);
                  setSwipeVerdict('accepted');
                  onTick?.(1.6);
                  finishSolve();
                }}
                className="text-[11px] text-[#9096a0] hover:text-[#e8e6e1] underline underline-offset-2 cursor-pointer"
              >
                Steady Auto-Swipe (Accessibility)
              </button>
            </div>
          </div>
        )}

        {/* 7. AMONG US STYLE: UNLOCK MANIFOLDS (1 TO 10) */}
        {kind === 'numbers' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#c5c9d0]">
                Tap numbers in order from <span className="font-mono font-bold text-[#7dffb3]">1</span> to{' '}
                <span className="font-mono font-bold text-[#7dffb3]">10</span>.
              </span>
              <span className={`font-mono font-bold ${manifoldError ? 'text-[#ff7880]' : 'text-[#38e8ff]'}`}>
                {manifoldError ? 'RESET → 1' : `NEXT: ${Math.min(10, manifoldNext)}`}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2 bg-[#090b0f] p-3 border border-[#e8e6e1]/20">
              {manifoldNums.map((num) => {
                const pressed = num < manifoldNext;
                return (
                  <button
                    key={num}
                    type="button"
                    disabled={solved}
                    onClick={() => clickManifoldNumber(num)}
                    className={`h-14 font-mono text-xl font-bold border-2 transition-all cursor-pointer ${
                      pressed
                        ? 'bg-[#123c27] border-[#26d975] text-[#7dffb3]'
                        : manifoldError
                          ? 'bg-[#2a1215] border-[#d92632]/70 text-[#ff9aa0]'
                          : 'bg-[#19202a] border-[#e8e6e1]/20 text-[#e8e6e1] hover:border-[#38e8ff]'
                    }`}
                  >
                    {num}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
