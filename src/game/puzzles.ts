import type { PuzzleKind } from '../types/game';

/**
 * Pure, unit-testable generators & validators for 6 interactive in-map puzzles:
 *  1. 'keypad'    — 4-digit security override PIN with exact/present digit clues
 *  2. 'circuit'   — 3x3 rotating conduit grid connecting left power source to right relay
 *  3. 'frequency' — Dual-wave oscilloscope tuner (Amplitude, Frequency, Phase sliders)
 *  4. 'wires'     — Among Us style Fix Wiring (paired symbol+letter+color wire connections)
 *  5. 'cardswipe' — Among Us style Admin Card Swipe (smooth timed swipe across reader)
 *  6. 'numbers'   — Among Us style Unlock Manifolds (tap 1 through 10 in order)
 */

const PUZZLE_ROTATION: PuzzleKind[] = [
  'keypad',
  'wires',
  'numbers',
  'cardswipe',
  'circuit',
  'frequency',
];

export function getPuzzleKindForLevel(levelNumber: number): PuzzleKind {
  const idx = ((levelNumber - 1) % PUZZLE_ROTATION.length + PUZZLE_ROTATION.length) % PUZZLE_ROTATION.length;
  return PUZZLE_ROTATION[idx];
}

export function getPuzzleLabel(kind: PuzzleKind): string {
  switch (kind) {
    case 'keypad':
      return 'Security Keypad';
    case 'circuit':
      return 'Circuit Relay';
    case 'frequency':
      return 'Radio Tuner';
    case 'wires':
      return 'Fix Wiring';
    case 'cardswipe':
      return 'Admin Card Swipe';
    case 'numbers':
      return 'Unlock Manifolds';
  }
}

// ---- 1. Keypad Override Puzzle ----

export type DigitFeedback = 'exact' | 'present' | 'miss';

export interface KeypadPuzzleData {
  targetCode: string; // 4-digit string e.g. "4827"
  hintClue: string;
  hintDigits: Array<string | null>; // reveals 1 digit position softly to keep pace snappy
}

export function generateKeypadPuzzle(seed: number): KeypadPuzzleData {
  const rand = seededRng(seed * 7919 + 13);
  const pool = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  const picked: string[] = [];
  while (picked.length < 4) {
    const idx = Math.floor(rand() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  const targetCode = picked.join('');
  const sum = picked.reduce((acc, d) => acc + Number(d), 0);
  const revealIdx = Math.floor(rand() * 4);
  const hintDigits: Array<string | null> = [null, null, null, null];
  hintDigits[revealIdx] = picked[revealIdx];
  const parity = Number(picked[3]) % 2 === 0 ? 'even' : 'odd';
  const hintClue = `All 4 digits are unique · Sum is ${sum} · Last digit is ${parity}`;
  return { targetCode, hintClue, hintDigits };
}

export function evaluateKeypadGuess(target: string, guess: string): {
  solved: boolean;
  feedback: DigitFeedback[];
} {
  const feedback: DigitFeedback[] = ['miss', 'miss', 'miss', 'miss'];
  const remainingTarget: Array<string | null> = target.split('');
  const remainingGuess: Array<string | null> = guess.split('');

  for (let i = 0; i < 4; i++) {
    if (remainingGuess[i] === remainingTarget[i]) {
      feedback[i] = 'exact';
      remainingTarget[i] = null;
      remainingGuess[i] = null;
    }
  }
  for (let i = 0; i < 4; i++) {
    const ch = remainingGuess[i];
    if (!ch) continue;
    const foundIdx = remainingTarget.indexOf(ch);
    if (foundIdx >= 0) {
      feedback[i] = 'present';
      remainingTarget[foundIdx] = null;
    }
  }
  return { solved: guess === target, feedback };
}

// ---- 2. Circuit Conduit 3x3 Rotation Puzzle ----

export type CircuitTileKind = 'straight' | 'corner' | 'tee';

export interface CircuitCell {
  kind: CircuitTileKind;
  rotation: number; // 0, 1, 2, 3 (x90 deg clockwise)
}

/** Base openings [North, East, South, West] for rotation 0 */
const BASE_OPENINGS: Record<CircuitTileKind, [boolean, boolean, boolean, boolean]> = {
  straight: [false, true, false, true], // E-W horizontal
  corner: [true, true, false, false],   // N-E elbow
  tee: [true, true, false, true],       // N-E-W
};

export function getCellOpenings(cell: CircuitCell): [boolean, boolean, boolean, boolean] {
  const base = BASE_OPENINGS[cell.kind];
  const r = ((cell.rotation % 4) + 4) % 4;
  return [
    base[(4 - r) % 4],
    base[(5 - r) % 4],
    base[(6 - r) % 4],
    base[(7 - r) % 4],
  ];
}

export function generateCircuitPuzzle(seed: number): CircuitCell[][] {
  const rand = seededRng(seed * 3571 + 29);
  // Solved base path goes cleanly across middle row OR detours up/down for variety
  const variant = Math.floor(rand() * 2);
  let base: CircuitCell[][];

  if (variant === 0) {
    // Route: (1,0) -> (0,0) -> (0,1) -> (0,2) -> (1,2)
    base = [
      [
        { kind: 'corner', rotation: 1 }, // E, S
        { kind: 'straight', rotation: 0 }, // E, W
        { kind: 'corner', rotation: 2 }, // S, W
      ],
      [
        { kind: 'corner', rotation: 0 }, // N, E -> wait needs W too, use tee!
        { kind: 'straight', rotation: 1 }, // decoy N-S
        { kind: 'tee', rotation: 0 }, // N, E, W -> wait needs N, E, S? rot 1 is N,E,S!
      ],
      [
        { kind: 'corner', rotation: 0 },
        { kind: 'corner', rotation: 3 },
        { kind: 'straight', rotation: 0 },
      ],
    ];
    // Guarantee exact entry W on (1,0) and exit E on (1,2):
    base[1][0] = { kind: 'tee', rotation: 3 }; // Base N,E,W rotated 3 (270cw) = W,N,S -> wait let's compute!
    // Rot 0: N,E,W. Rot 1: N,E,S. Rot 2: E,S,W. Rot 3: N,S,W.
    // We need (1,0) to open W and N (corner rot 3 = N,W!)
    base[1][0] = { kind: 'corner', rotation: 3 };
    // We need (1,2) to open N and E (corner rot 0 = N,E!)
    base[1][2] = { kind: 'corner', rotation: 0 };
  } else {
    // Route: (1,0) -> (2,0) -> (2,1) -> (1,1) -> (1,2)
    base = [
      [
        { kind: 'corner', rotation: 1 },
        { kind: 'straight', rotation: 0 },
        { kind: 'corner', rotation: 2 },
      ],
      [
        { kind: 'corner', rotation: 2 }, // S, W
        { kind: 'corner', rotation: 1 }, // E, S
        { kind: 'straight', rotation: 0 }, // E, W
      ],
      [
        { kind: 'corner', rotation: 0 }, // N, E
        { kind: 'corner', rotation: 3 }, // N, W
        { kind: 'corner', rotation: 3 },
      ],
    ];
  }

  // Scramble rotations while guaranteeing it starts UNSOLVED
  const grid: CircuitCell[][] = base.map((row) =>
    row.map((cell) => ({
      kind: cell.kind,
      rotation: (cell.rotation + 1 + Math.floor(rand() * 3)) % 4,
    })),
  );
  if (isCircuitSolved(grid)) {
    grid[1][0].rotation = (grid[1][0].rotation + 1) % 4;
  }
  return grid;
}

/**
 * Flood-fills from entry port (row 1, col 0, West side open) and returns
 * the set of powered cell keys plus whether exit port (row 1, col 2, East side open) is lit.
 */
export function evaluateCircuitGrid(grid: CircuitCell[][]): {
  solved: boolean;
  poweredKeys: Set<string>;
} {
  const powered = new Set<string>();
  const rows = grid.length;
  const cols = grid[0].length;
  const entryCell = grid[1][0];
  if (!getCellOpenings(entryCell)[3]) {
    return { solved: false, poweredKeys: powered };
  }

  const queue: Array<[number, number]> = [[1, 0]];
  powered.add('1,0');

  const dirs: Array<[number, number, number, number]> = [
    [-1, 0, 0, 2], // N -> neighbor S
    [0, 1, 1, 3],  // E -> neighbor W
    [1, 0, 2, 0],  // S -> neighbor N
    [0, -1, 3, 1], // W -> neighbor E
  ];

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    const open = getCellOpenings(grid[r][c]);
    for (const [dr, dc, mySide, oppSide] of dirs) {
      if (!open[mySide]) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const key = `${nr},${nc}`;
      if (powered.has(key)) continue;
      if (getCellOpenings(grid[nr][nc])[oppSide]) {
        powered.add(key);
        queue.push([nr, nc]);
      }
    }
  }

  const exitOpen = powered.has('1,2') && getCellOpenings(grid[1][2])[1];
  return { solved: exitOpen, poweredKeys: powered };
}

export function isCircuitSolved(grid: CircuitCell[][]): boolean {
  return evaluateCircuitGrid(grid).solved;
}

// ---- 3. Analog Radio Frequency Tuner ----

export interface FrequencyTarget {
  amp: number;   // 20..90
  freq: number;  // 1..6 (integer step 0.5)
  phase: number; // 0..100
}

export function generateFrequencyPuzzle(seed: number): FrequencyTarget {
  const rand = seededRng(seed * 6173 + 53);
  const amp = Math.round((30 + rand() * 55) / 5) * 5;
  const freq = Math.round((1.5 + rand() * 4.0) * 2) / 2;
  const phase = Math.round((10 + rand() * 80) / 10) * 10;
  return { amp, freq, phase };
}

export function evaluateFrequencyMatch(
  target: FrequencyTarget,
  current: FrequencyTarget,
): { accuracy: number; solved: boolean } {
  const ampErr = Math.abs(target.amp - current.amp) / 70;
  const freqErr = Math.abs(target.freq - current.freq) / 5;
  const phaseErr = Math.abs(target.phase - current.phase) / 100;
  const meanErr = (ampErr + freqErr + phaseErr) / 3;
  const accuracy = Math.max(0, Math.min(1, 1 - meanErr * 2.1));
  const solved =
    Math.abs(target.amp - current.amp) <= 6 &&
    Math.abs(target.freq - current.freq) <= 0.5 &&
    Math.abs(target.phase - current.phase) <= 10;
  return { accuracy, solved };
}

// ---- 4. Among Us Style: Fix Wiring ----

export interface WireNodeDef {
  id: string;
  symbol: string; // distinct symbol so players never depend on color alone
  color: string;
}

export interface WiresPuzzleData {
  leftNodes: WireNodeDef[];
  rightNodes: WireNodeDef[];
}

export function generateWiresPuzzle(seed: number): WiresPuzzleData {
  const rand = seededRng(seed * 4999 + 41);
  const base: WireNodeDef[] = [
    { id: 'A', symbol: '▲', color: '#ff4d58' },
    { id: 'B', symbol: '●', color: '#38b6ff' },
    { id: 'C', symbol: '■', color: '#ffd147' },
    { id: 'D', symbol: '◆', color: '#e879f9' },
  ];
  const right = [...base];
  for (let i = right.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [right[i], right[j]] = [right[j], right[i]];
  }
  // Ensure right order isn't completely identical to left
  if (right.every((n, i) => n.id === base[i].id)) {
    [right[0], right[1]] = [right[1], right[0]];
  }
  return { leftNodes: base, rightNodes: right };
}

export function isWiresSolved(connections: Record<string, string>, totalCount = 4): boolean {
  const entries = Object.entries(connections);
  if (entries.length < totalCount) return false;
  return entries.every(([leftId, rightId]) => leftId === rightId);
}

// ---- 6. Among Us Style: Admin Card Swipe ----

export type CardSwipeVerdict = 'accepted' | 'too_fast' | 'too_slow' | 'incomplete';

export const CARD_SWIPE_MIN_MS = 280;
export const CARD_SWIPE_MAX_MS = 1950;

export function evaluateCardSwipe(durationMs: number, progress: number): CardSwipeVerdict {
  if (progress < 0.85) return 'incomplete';
  if (durationMs < CARD_SWIPE_MIN_MS) return 'too_fast';
  if (durationMs > CARD_SWIPE_MAX_MS) return 'too_slow';
  return 'accepted';
}

// ---- 7. Among Us Style: Unlock Manifolds (1–10) ----

export function generateManifoldSequence(seed: number): number[] {
  const rand = seededRng(seed * 7331 + 97);
  const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  for (let i = nums.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [nums[i], nums[j]] = [nums[j], nums[i]];
  }
  return nums;
}

export function evaluateManifoldTap(
  expectedNext: number,
  tappedNumber: number,
): { valid: boolean; nextExpected: number; solved: boolean } {
  if (tappedNumber !== expectedNext) {
    return { valid: false, nextExpected: 1, solved: false };
  }
  if (expectedNext >= 10) {
    return { valid: true, nextExpected: 11, solved: true };
  }
  return { valid: true, nextExpected: expectedNext + 1, solved: false };
}

function seededRng(seed: number): () => number {
  let s = (Math.floor(seed) || 1) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}
