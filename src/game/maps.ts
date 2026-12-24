import type { MapId, MapThemeMeta } from '../types/game';

/**
 * Tile legend for architectural grids:
 *  '#' = solid structural wall (full ceiling height)
 *  '.' = open floor corridor/room
 *  'P' = player spawn (open area facing clear corridor)
 *  'E' = enemy spawn node
 *  'L' = ceiling light / skylight fixture anchor
 *  'O' = composite prop / pillar obstacle
 *  'K' = collectible Key / Fuse / Relic needed to unlock the Escape Door
 *  'S' = Power Breaker Switch needed to restore power to the Escape Door
 *  'X' = Interactive Puzzle Terminal (Keypad / Circuit / Signal Lock)
 *  'T' = optional Bonus VHS Signal Tape relic
 *  'D' = Escape Door exit portal
 */
export interface MapGridDefinition {
  meta: MapThemeMeta;
  rows: string[];
  width: number;
  height: number;
  spawnTile: { col: number; row: number; yaw: number };
  enemySpawns: Array<{ col: number; row: number }>;
  lightTiles: Array<{ col: number; row: number }>;
  propTiles: Array<{ col: number; row: number }>;
  keyTiles: Array<{ col: number; row: number }>;
  breakerTiles: Array<{ col: number; row: number }>;
  puzzleTiles: Array<{ col: number; row: number }>;
  tapeTile: { col: number; row: number } | null;
  doorTile: { col: number; row: number };
}

export const MAP_THEMES: Record<MapId, MapThemeMeta> = {
  granny1: {
    id: 'granny1',
    levelNumber: 1,
    name: 'Granny House — Ch. 1',
    shortName: 'Granny Ch. 1',
    collectionTag: 'Granny House',
    subtitle: 'Creaking oak mansion, peeling Victorian wallpaper, dining hall, bedrooms & front padlock door.',
    locationCode: 'House-01',
    keyItemName: 'Padlock Key',
    surface: 'wood',
    fogHex: 0x16110c,
    fogCss: '#16110c',
    fogDensity: 0.029,
    ceilingHeight: 7.8,
    tileSize: 5.1,
    keyLightHex: 0xffd28c,
    keyLightIntensity: 1.05,
    hemiSkyHex: 0x806a4a,
    hemiGroundHex: 0x241910,
    hemiIntensity: 0.56,
    accentHex: '#d49a48',
    flashlightIntensity: 84,
    flashlightColor: 0xfff0c8,
    ambientTone: 'granny',
    previewGradient: 'linear-gradient(135deg, #3c2a19 0%, #17110b 58%, #54371f 100%)',
  },
  granny2: {
    id: 'granny2',
    levelNumber: 2,
    name: 'Granny House — Ch. 2',
    shortName: 'Granny Ch. 2',
    collectionTag: 'Granny House',
    subtitle: 'Grandpa’s coastal manor, damp stone corridors, security room & locked boat-dock wing.',
    locationCode: 'Manor-02',
    keyItemName: 'Boat Key',
    surface: 'wood',
    fogHex: 0x101414,
    fogCss: '#101414',
    fogDensity: 0.031,
    ceilingHeight: 8.0,
    tileSize: 5.1,
    keyLightHex: 0xd8e0be,
    keyLightIntensity: 1.0,
    hemiSkyHex: 0x5c6e69,
    hemiGroundHex: 0x1a1c17,
    hemiIntensity: 0.52,
    accentHex: '#92a88d',
    flashlightIntensity: 86,
    flashlightColor: 0xf4f0d8,
    ambientTone: 'granny2',
    previewGradient: 'linear-gradient(135deg, #25302c 0%, #101413 58%, #3c3a29 100%)',
  },
  granny_cellar: {
    id: 'granny_cellar',
    levelNumber: 3,
    name: 'Granny House — Cellar',
    shortName: 'Granny Cellar',
    collectionTag: 'Granny House',
    subtitle: 'Slick brick arches, rusted basement pipes, moldy storage crates & sewer hatch escape.',
    locationCode: 'Cellar-B1',
    keyItemName: 'Cellar Key',
    surface: 'concrete',
    fogHex: 0x0b0e0b,
    fogCss: '#0b0e0b',
    fogDensity: 0.035,
    ceilingHeight: 7.4,
    tileSize: 5.0,
    keyLightHex: 0xc2d49a,
    keyLightIntensity: 0.9,
    hemiSkyHex: 0x455240,
    hemiGroundHex: 0x11120e,
    hemiIntensity: 0.48,
    accentHex: '#7fa858',
    flashlightIntensity: 90,
    flashlightColor: 0xfff0d0,
    ambientTone: 'cellar',
    previewGradient: 'linear-gradient(135deg, #222a1b 0%, #0a0c09 58%, #3d3320 100%)',
  },
  backrooms: {
    id: 'backrooms',
    levelNumber: 1,
    name: 'Backrooms — Level 0',
    shortName: 'Backrooms 0',
    collectionTag: 'Backrooms',
    subtitle: 'Crimson-lit liminal halls, glowing red EXIT signs, stretchers, armchairs, yellow wallpaper & graffiti.',
    locationCode: 'Level 0',
    keyItemName: 'Exit Fuse',
    surface: 'carpet',
    fogHex: 0x330505,
    fogCss: '#330505',
    fogDensity: 0.036,
    ceilingHeight: 4.1,
    tileSize: 4.5,
    keyLightHex: 0xff1c1c,
    keyLightIntensity: 1.95,
    hemiSkyHex: 0xa31414,
    hemiGroundHex: 0x3d0907,
    hemiIntensity: 0.92,
    accentHex: '#ff2b2b',
    flashlightIntensity: 48,
    flashlightColor: 0xffb8a6,
    ambientTone: 'backrooms',
    previewGradient: 'linear-gradient(135deg, #7a0c10 0%, #330505 55%, #5c2a12 100%)',
  },
  poolrooms: {
    id: 'poolrooms',
    levelNumber: 5,
    name: 'Dreamcore — Poolrooms',
    shortName: 'Poolrooms',
    collectionTag: 'Dreamcore',
    subtitle: 'Sunlit white ceramic tile halls, shallow turquoise water, echoing arches.',
    locationCode: 'Dream-02',
    keyItemName: 'Brass Valve',
    surface: 'water_tile',
    fogHex: 0x7cb8bf,
    fogCss: '#7cb8bf',
    fogDensity: 0.019,
    ceilingHeight: 5.8,
    tileSize: 4.8,
    keyLightHex: 0xeaffff,
    keyLightIntensity: 1.48,
    hemiSkyHex: 0xc6f2f5,
    hemiGroundHex: 0x3c7d86,
    hemiIntensity: 0.98,
    accentHex: '#59cdd4',
    flashlightIntensity: 36,
    flashlightColor: 0xe8ffff,
    ambientTone: 'poolrooms',
    previewGradient: 'linear-gradient(135deg, #2b6e78 0%, #16404a 55%, #5aaeb8 100%)',
  },
  cloudcore: {
    id: 'cloudcore',
    levelNumber: 5,
    name: 'Cloud Atrium',
    shortName: 'Cloud Atrium',
    collectionTag: 'Dreamcore',
    subtitle: 'Airy twilight lavender skylight atrium, fluted columns, reflective pools, glass pedestals & quiet galleries.',
    locationCode: 'Atrium-05',
    keyItemName: 'Prism Relic',
    surface: 'marble',
    fogHex: 0x342848,
    fogCss: '#342848',
    fogDensity: 0.022,
    ceilingHeight: 6.2,
    tileSize: 4.8,
    keyLightHex: 0xf7d4e6,
    keyLightIntensity: 1.4,
    hemiSkyHex: 0xb29fd8,
    hemiGroundHex: 0x312642,
    hemiIntensity: 0.92,
    accentHex: '#e08ec0',
    flashlightIntensity: 56,
    flashlightColor: 0xfff0fa,
    ambientTone: 'dreamcore',
    previewGradient: 'linear-gradient(135deg, #523b75 0%, #211834 55%, #8a5178 100%)',
  },
  school: {
    id: 'school',
    levelNumber: 3,
    name: 'Abandoned School',
    shortName: 'School',
    collectionTag: 'Found Footage',
    subtitle: 'Cinderblock dado walls, navy double doors, broken acoustic ceiling tiles, dangling wires & student desks.',
    locationCode: 'School-03',
    keyItemName: 'Brass Key',
    surface: 'wood',
    fogHex: 0x161412,
    fogCss: '#161412',
    fogDensity: 0.032,
    ceilingHeight: 4.15,
    tileSize: 4.5,
    keyLightHex: 0xe6dbc8,
    keyLightIntensity: 1.08,
    hemiSkyHex: 0x6f685c,
    hemiGroundHex: 0x24201b,
    hemiIntensity: 0.68,
    accentHex: '#3e6b9c',
    flashlightIntensity: 78,
    flashlightColor: 0xffeccf,
    ambientTone: 'fluorescent',
    previewGradient: 'linear-gradient(135deg, #1b2f45 0%, #1c1915 58%, #4d453a 100%)',
  },
  supermarket: {
    id: 'supermarket',
    levelNumber: 8,
    name: 'Dark Supermarket',
    shortName: 'Market',
    collectionTag: 'Found Footage',
    subtitle: 'Dead checkout lanes, towering empty grocery aisles, cold-storage glow.',
    locationCode: 'Store-19',
    keyItemName: 'Power Cell',
    surface: 'marble',
    fogHex: 0x080c12,
    fogCss: '#080c12',
    fogDensity: 0.027,
    ceilingHeight: 9.0,
    tileSize: 5.2,
    keyLightHex: 0xcbe3ff,
    keyLightIntensity: 1.12,
    hemiSkyHex: 0x53708d,
    hemiGroundHex: 0x16181c,
    hemiIntensity: 0.68,
    accentHex: '#63a3c7',
    flashlightIntensity: 78,
    flashlightColor: 0xf0f6ff,
    ambientTone: 'sodium',
    previewGradient: 'linear-gradient(135deg, #132232 0%, #0a0f15 58%, #281b19 100%)',
  },
  parking: {
    id: 'parking',
    levelNumber: 9,
    name: 'Underground Parking Garage',
    shortName: 'Garage',
    collectionTag: 'Found Footage',
    subtitle: 'Oil-stained concrete decks, painted hazard columns, red exit beacons.',
    locationCode: 'Level B3',
    keyItemName: 'Gate Card',
    surface: 'concrete',
    fogHex: 0x0b0a08,
    fogCss: '#0b0a08',
    fogDensity: 0.028,
    ceilingHeight: 7.6,
    tileSize: 5.8,
    keyLightHex: 0xffc073,
    keyLightIntensity: 1.08,
    hemiSkyHex: 0x565960,
    hemiGroundHex: 0x16120f,
    hemiIntensity: 0.6,
    accentHex: '#d49a45',
    flashlightIntensity: 76,
    flashlightColor: 0xffe8c2,
    ambientTone: 'emergency',
    previewGradient: 'linear-gradient(135deg, #2b2114 0%, #0f0e0c 55%, #2a1214 100%)',
  },
  hospital: {
    id: 'hospital',
    levelNumber: 2,
    name: 'Hospital Ward',
    shortName: 'Hospital',
    collectionTag: 'Found Footage',
    subtitle: 'Mint-green two-tone corridors, blue waiting chairs, glass observation bays, numbered doors & gurneys.',
    locationCode: 'Ward-02',
    keyItemName: 'Ward Badge',
    surface: 'marble',
    fogHex: 0x143832,
    fogCss: '#143832',
    fogDensity: 0.028,
    ceilingHeight: 3.9,
    tileSize: 4.5,
    keyLightHex: 0xd6fff6,
    keyLightIntensity: 1.24,
    hemiSkyHex: 0x74bdb0,
    hemiGroundHex: 0x1e5249,
    hemiIntensity: 0.84,
    accentHex: '#4fa89b',
    flashlightIntensity: 68,
    flashlightColor: 0xeafffb,
    ambientTone: 'clinical',
    previewGradient: 'linear-gradient(135deg, #277368 0%, #103530 55%, #489488 100%)',
  },
  maze: {
    id: 'maze',
    levelNumber: 11,
    name: 'Large Dark Maze',
    shortName: 'Maze',
    collectionTag: 'Found Footage',
    subtitle: 'Weathered brutalist concrete labyrinth with narrow turns and fog.',
    locationCode: 'Sector-9',
    keyItemName: 'Conduit Key',
    surface: 'concrete',
    fogHex: 0x09070a,
    fogCss: '#09070a',
    fogDensity: 0.033,
    ceilingHeight: 8.8,
    tileSize: 5.2,
    keyLightHex: 0xd9c2b8,
    keyLightIntensity: 0.92,
    hemiSkyHex: 0x4e4656,
    hemiGroundHex: 0x120e10,
    hemiIntensity: 0.58,
    accentHex: '#c94c4c',
    flashlightIntensity: 82,
    flashlightColor: 0xffdfb8,
    ambientTone: 'void',
    previewGradient: 'linear-gradient(135deg, #24191f 0%, #0b090c 55%, #2a1013 100%)',
  },
  arcade: {
    id: 'arcade',
    levelNumber: 12,
    name: 'Dreamcore — Neon Arcade',
    shortName: 'Neon Arcade',
    collectionTag: 'Dreamcore',
    subtitle: 'UV star-speckled carpet, dead cabinet rows, electric magenta haze.',
    locationCode: 'Dream-04',
    keyItemName: 'Token Core',
    surface: 'carpet',
    fogHex: 0x1a0e29,
    fogCss: '#1a0e29',
    fogDensity: 0.025,
    ceilingHeight: 8.4,
    tileSize: 5.2,
    keyLightHex: 0xff8ce3,
    keyLightIntensity: 1.18,
    hemiSkyHex: 0x6f439e,
    hemiGroundHex: 0x1b0f2c,
    hemiIntensity: 0.76,
    accentHex: '#ff52c8',
    flashlightIntensity: 68,
    flashlightColor: 0xfff0fa,
    ambientTone: 'neon',
    previewGradient: 'linear-gradient(135deg, #3b175c 0%, #140821 55%, #661d52 100%)',
  },
  subway: {
    id: 'subway',
    levelNumber: 13,
    name: 'Backrooms — Ghost Subway',
    shortName: 'Subway',
    collectionTag: 'Backrooms',
    subtitle: 'Endless tiled metro platform, rusted turnstiles, yellow edge strip.',
    locationCode: 'Line-18',
    keyItemName: 'Metro Pass',
    surface: 'concrete',
    fogHex: 0x141715,
    fogCss: '#141715',
    fogDensity: 0.029,
    ceilingHeight: 8.0,
    tileSize: 5.5,
    keyLightHex: 0xdbe6cf,
    keyLightIntensity: 1.14,
    hemiSkyHex: 0x68736a,
    hemiGroundHex: 0x1b1d1b,
    hemiIntensity: 0.66,
    accentHex: '#e6c245',
    flashlightIntensity: 74,
    flashlightColor: 0xf7ffe6,
    ambientTone: 'subway',
    previewGradient: 'linear-gradient(135deg, #252c28 0%, #0f1210 55%, #403a21 100%)',
  },
  library: {
    id: 'library',
    levelNumber: 4,
    name: 'Grand Library',
    shortName: 'Library',
    collectionTag: 'Dreamcore',
    subtitle: 'Towering walnut bookshelves, green banker-lamp reading tables, woven runner rugs, globes & study rooms.',
    locationCode: 'Archive-04',
    keyItemName: 'Brass Tome',
    surface: 'wood',
    fogHex: 0x1a110a,
    fogCss: '#1a110a',
    fogDensity: 0.029,
    ceilingHeight: 5.2,
    tileSize: 4.6,
    keyLightHex: 0xffd088,
    keyLightIntensity: 1.2,
    hemiSkyHex: 0x8a6942,
    hemiGroundHex: 0x261a10,
    hemiIntensity: 0.74,
    accentHex: '#d49a48',
    flashlightIntensity: 72,
    flashlightColor: 0xffe9c2,
    ambientTone: 'library',
    previewGradient: 'linear-gradient(135deg, #422b18 0%, #140d07 55%, #215238 100%)',
  },
  bunker: {
    id: 'bunker',
    levelNumber: 15,
    name: 'Research Bunker',
    shortName: 'Bunker',
    collectionTag: 'Found Footage',
    subtitle: 'Riveted steel blast corridors, dead server racks, crimson alarm glow.',
    locationCode: 'Sector-00',
    keyItemName: 'Alpha Card',
    surface: 'concrete',
    fogHex: 0x0b0f14,
    fogCss: '#0b0f14',
    fogDensity: 0.031,
    ceilingHeight: 7.9,
    tileSize: 5.2,
    keyLightHex: 0x99ccff,
    keyLightIntensity: 1.05,
    hemiSkyHex: 0x455a70,
    hemiGroundHex: 0x11151b,
    hemiIntensity: 0.62,
    accentHex: '#ff4757',
    flashlightIntensity: 80,
    flashlightColor: 0xe8f3ff,
    ambientTone: 'bunker',
    previewGradient: 'linear-gradient(135deg, #1b2836 0%, #090c11 55%, #3d141a 100%)',
  },
};

export const MAP_ORDER: MapId[] = [
  'backrooms',
  'hospital',
  'school',
  'library',
  'cloudcore',
];

export function getNextMapId(mapId: MapId): MapId | null {
  const idx = MAP_ORDER.indexOf(mapId);
  if (idx < 0 || idx >= MAP_ORDER.length - 1) return null;
  return MAP_ORDER[idx + 1];
}

// Expanded base map layouts: wrapped in a generous outer ring corridor by expandMapRing()
// so every level becomes ~26x24 tiles (~135m+ across!) with extra flank routes and sightlines.
// All 12 maps guarantee:
// 1. Closed outer wall perimeter '#'
// 2. Open spawn 'P' facing clear vista
// 3. Every 'E', 'K', 'S' (breaker switch), 'T' (bonus tape), and 'D' (escape door) is reachable from 'P'
const BASE_MAP_ROWS: Record<MapId, string[]> = {
  granny1: [
    '####################',
    '#E..L...#..D..#...E#',
    '#..O.K..#..L..#.O..#',
    '#..O....#.....#..K.#',
    '#...L...#..S..#..L.#',
    '###..####..#..###..#',
    '#...L...#.....#...L#',
    '#..OO...#..O..#.OO.#',
    '#..T....#..L..#....#',
    '#..###..#..P..#.##.#',
    '#..L.#...........L.#',
    '#..O.#..##...##..O.#',
    '#....#..#..L..#....#',
    '#..S.#..#..O..#.K..#',
    '#..###..#.....###..#',
    '#..E....#..L..#...E#',
    '#..L..O.#..O..#.L..#',
    '#.......#.....#....#',
    '#..L.......L.....L.#',
    '####################',
  ],
  granny2: [
    '####################',
    '#E..L...#..D..#...E#',
    '#..O....#..L..#.K..#',
    '#..K.L..#..O..#..O.#',
    '#...S...#.....#..L.#',
    '##..#####..#..###..#',
    '#..L....#..L..#...L#',
    '#..OO...#..O..#.O..#',
    '#..T....#.....#..O.#',
    '#...L......P....L..#',
    '#..###..##...##..#.#',
    '#..O.#..#..L..#..S.#',
    '#..L.#..#..O..#..L.#',
    '#..K.#..#.....#..O.#',
    '#..###..###.###.##.#',
    '#..E....#..L..#...E#',
    '#..O..L.#..O..#.L..#',
    '#.......#.....#....#',
    '#..L.......L.....L.#',
    '####################',
  ],
  granny_cellar: [
    '####################',
    '#E..L...#..D..#...E#',
    '#..O.K..#..L..#.O..#',
    '#..###..#..O..#.K..#',
    '#..L....#..S..#..L.#',
    '#..#.##.#..#..##.#.#',
    '#..#..L.#..L..#..#.#',
    '#..O..#.#..O..#..O.#',
    '#..T..#....P.....L.#',
    '#..L..###..#..###..#',
    '#..O..#...L....#...#',
    '#..S..#..OO.O..#.K.#',
    '#..L..#...L....#...#',
    '#..####...#...###..#',
    '#..E..L...#...L...E#',
    '#..O..#...#...#..O.#',
    '#..L..#...#...#..L.#',
    '#.....#...L...#....#',
    '#..L.......L.....L.#',
    '####################',
  ],
  backrooms: [
    '####################',
    '#E..L...#...L..#..E#',
    '#...K...#..S...#...#',
    '#..###..#..OO..#...#',
    '#..L....#..L...#..D#',
    '#...#...###..####..#',
    '#...#...#...L..#...#',
    '#..OO...#......#...#',
    '#...L...#..OO..#..L#',
    '#..T....#......#...#',
    '#..###..####..###..#',
    '#..K.#...L.....#...#',
    '#....#..OO..P..#...#',
    '#..L.#.........#..L#',
    '#....####..##..#...#',
    '#..E.#....L....#.K.#',
    '#....#..O...O..#.S.#',
    '#....#.........#..E#',
    '#..L......L......L.#',
    '####################',
  ],
  poolrooms: [
    '####################',
    '#E...L........L...E#',
    '#..O..K..O..O..D...#',
    '#...S..........T...#',
    '#..O..L.O..O.L..O..#',
    '#..................#',
    '#..###..####..###..#',
    '#..L....#..#....L..#',
    '#..O..K.#..#..O.K..#',
    '#..........P.......#',
    '#..O..L.O..O.L..O..#',
    '#..................#',
    '#..######..######..#',
    '#..L.....S......L..#',
    '#..O....O..O....O..#',
    '#..................#',
    '#E...L........L...E#',
    '#..................#',
    '####################',
  ],
  cloudcore: [
    '####################',
    '#E...L...D....L...E#',
    '#..O..O..O..O..O...#',
    '#..K....S.......K..#',
    '#...L..##..##..L...#',
    '#......#....#......#',
    '#..OO..#..L.#..OO..#',
    '#..L...#.T..#...L..#',
    '#......#....#......#',
    '#..O...L..P.L...O..#',
    '#..................#',
    '#..###..####..###..#',
    '#..L.#...L....#.L..#',
    '#..E.#..O..O..#..E.#',
    '#....#...K....#.S..#',
    '#..L.#........#..L.#',
    '#..O...L....L...O..#',
    '#..................#',
    '####################',
  ],
  school: [
    '####################',
    '#E..L...#..L...#..E#',
    '#...K...#..D...#...#',
    '#..OO...#..OO......#',
    '#..OO.S.#..OO..#...#',
    '#...L...L......#...#',
    '###..######..####..#',
    '#...L..#...L...#...#',
    '#..OO..#...O...#..L#',
    '#..T...#...K...#...#',
    '#..L...#...L...#...#',
    '#......#.......#...#',
    '#..OO..#..OO...#...#',
    '#...L...L..P...L...#',
    '###..####..##..###.#',
    '#..E.#....L....#.S.#',
    '#....#..O...O..#.K.#',
    '#....#.........#..E#',
    '#..L......L......L.#',
    '####################',
  ],
  supermarket: [
    '####################',
    '#E...L...D....L...E#',
    '#...K....S.....K...#',
    '#..OO..OO..OO..OO..#',
    '#..OO..OO..OO..OO..#',
    '#..L...L....L...L..#',
    '#..OO..OO..OO..OO..#',
    '#..OO..OO..OO..OO..#',
    '#...T..............#',
    '#..L...#..P..#..L..#',
    '#......#.....#.....#',
    '#..OO..OO...OO..O..#',
    '#..OO..OO...OO..O..#',
    '#...L...L...L...L..#',
    '#..OO..OO...OO..O..#',
    '#..OO..OO...OO..O..#',
    '#........K...S.....#',
    '#E...L........L...E#',
    '#..................#',
    '####################',
  ],
  parking: [
    '####################',
    '#E...L...D....L...E#',
    '#..O.K..O..O..K.O..#',
    '#...S...........T..#',
    '#..O..L.O..O.L..O..#',
    '#..................#',
    '#..######..######..#',
    '#..L............L..#',
    '#..O....O..O....O..#',
    '#..........P.......#',
    '#..O..L.O..O.L..O..#',
    '#..................#',
    '#..######..######..#',
    '#..L.....K...S..L..#',
    '#..O....O..O....O..#',
    '#..................#',
    '#E...L........L...E#',
    '#..................#',
    '####################',
  ],
  hospital: [
    '####################',
    '#E..L...#..L...#..E#',
    '#..O.K..#..O.D.#.S.#',
    '#..O....#..O...#...#',
    '#...L...L......L...#',
    '##..####..##..####.#',
    '#...L...#...L..#...#',
    '#..OO...#..OO..#.K.#',
    '#..T....#......#..L#',
    '#...L...L..P...#...#',
    '#.......#......#...#',
    '##..###....###..##.#',
    '#..E..#..L..#..E...#',
    '#..O..#..K..#..O...#',
    '#..L..#..O..#..L...#',
    '#..S..#.....#......#',
    '#..OO....L....OO...#',
    '#...L.........L....#',
    '####################',
  ],
  maze: [
    '######################',
    '#E..L....#..D.L.....E#',
    '#..####..#..######...#',
    '#..#..L..#..L..K.#...#',
    '#..#..####..###..#..L#',
    '#..#.K...S..#....#...#',
    '#..#####..###..###...#',
    '#..L...#..L.#..L.#...#',
    '#..#.T.#....#....#...#',
    '#..#...###..##...#...#',
    '#..#...#....P....#...#',
    '#..L...#..#...#..L...#',
    '#..##..#..#####..##..#',
    '#..K...#....L..K.#...#',
    '#..###.###..###..#...#',
    '#..#...#..S.#....#...#',
    '#..#...L..#.#..L.#...#',
    '#..####...#.#..###...#',
    '#..E..L...#.#...L...E#',
    '######################',
  ],
  arcade: [
    '####################',
    '#E...L...D....L...E#',
    '#..OO..K...K..OO...#',
    '#..L...O...O...L...#',
    '#....S..###..S.....#',
    '#..OO...#.#...OO...#',
    '#..L....#.#....L...#',
    '#..OO..O...O..OO...#',
    '#....T..L.L........#',
    '#...OO.....P..OO...#',
    '#...L...OO.....L...#',
    '#..###..####..###..#',
    '#..L....#..#....L..#',
    '#..OO...#K.#...OO..#',
    '#..E....#..#....E..#',
    '#...L..........L...#',
    '#..OO..O...O..OO...#',
    '#..................#',
    '####################',
  ],
  subway: [
    '######################',
    '#E..L.....D.....L...E#',
    '#..O..O...O...O..O...#',
    '#...K..S.....S..K....#',
    '#..L...#######...L...#',
    '#..#...#..T..#...#...#',
    '#..O...#.....#...O...#',
    '#..L...L..P..L...L...#',
    '#..O...#.....#...O...#',
    '#..#...#######...#...#',
    '#..L.............L...#',
    '#..O..O..K..O..O..O..#',
    '#..E..L.......L..E...#',
    '#..OO....OO.....OO...#',
    '#..L.............L...#',
    '#..O..O...O...O..O...#',
    '#E......L...L.......E#',
    '######################',
  ],
  library: [
    '####################',
    '#E..L...D....L....E#',
    '#..OO..OO..OO..OO..#',
    '#..K...S.....S..K..#',
    '#..OO..OO..OO..OO..#',
    '#..L...L....L...L..#',
    '#..###..#..#..###..#',
    '#..L....#..#....L..#',
    '#..OO..#..T.#..OO..#',
    '#......#..P.#......#',
    '#..OO..#....#..OO..#',
    '#..L...L....L...L..#',
    '#..OO..OO..OO..OO..#',
    '#..E...K....OO..E..#',
    '#..OO..OO..OO..OO..#',
    '#..L...L....L...L..#',
    '#..................#',
    '####################',
  ],
  bunker: [
    '######################',
    '#E..L...#..D..#..L..E#',
    '#..OO.K.#..O..#.K.O..#',
    '#..L..S.#..L..#.S.L..#',
    '###..####..#..####..##',
    '#...L......#......L..#',
    '#..OO..###...###..O..#',
    '#..L...#...T...#..L..#',
    '#..#...#...P...#..#..#',
    '#..O...#..###..#..O..#',
    '#..L...L...K...L..L..#',
    '###..####..#..####..##',
    '#..E..O.#..L..#.O.E..#',
    '#..L....#..O..#...L..#',
    '#..OO...#.....#..OO..#',
    '#..L......L......L...#',
    '######################',
  ],
};

/**
 * Wraps each base architectural grid in a wide outer perimeter hall ring with
 * pillars, flanking corridors, extra lights, and breached doorways into the core wing.
 * Expands every map from ~20x19 to ~26x24 tiles (~135m x 125m+ playable arena!).
 */
function expandMapRing(base: string[]): string[] {
  const innerH = base.length;
  const innerW = base[0].length;
  const padX = 3; // 1 outer wall + 2 wide outer gallery corridor tiles per side
  const padTop = 3; // north outer wall + far-end Escape Door bay + north corridor
  const padBottom = 5; // extra depth at south end for the walled Starter Room
  const outW = innerW + padX * 2;
  const outH = innerH + padTop + padBottom;
  const midC = Math.floor(outW / 2);
  const midR = Math.floor((padTop + (outH - padBottom)) / 2);

  const grid: string[][] = Array.from({ length: outH }, (_, r) =>
    Array.from({ length: outW }, (_, c) => {
      if (r === 0 || r === outH - 1 || c === 0 || c === outW - 1) return '#';
      return '.';
    }),
  );

  // Copy original interior, stripping old mid-map P/D so every map uses the starter room & far-end exit
  for (let r = 0; r < innerH; r++) {
    for (let c = 0; c < innerW; c++) {
      const ch = base[r][c];
      grid[r + padTop][c + padX] = ch === 'P' || ch === 'D' ? '.' : ch;
    }
  }

  // Open generous doorway breaches along the old inner perimeter wall so the outer ring
  // seamlessly loops around the interior wings (all four sides, including center axis)
  const breachCols = [padX + 3, midC - 1, midC, midC + 1, outW - padX - 4];
  const breachRows = [padTop + 3, midR - 1, midR, outH - padBottom - 4];

  for (const bc of breachCols) {
    if (bc > padX + 1 && bc < outW - padX - 2) {
      grid[padTop][bc] = '.';
      grid[outH - padBottom - 1][bc] = '.';
      if (grid[padTop + 1][bc] === '#') grid[padTop + 1][bc] = '.';
      if (grid[outH - padBottom - 2][bc] === '#') grid[outH - padBottom - 2][bc] = '.';
    }
  }
  for (const br of breachRows) {
    if (br > padTop + 1 && br < outH - padBottom - 2) {
      grid[br][padX] = '.';
      grid[br][outW - padX - 1] = '.';
      if (grid[br][padX + 1] === '#') grid[br][padX + 1] = '.';
      if (grid[br][outW - padX - 2] === '#') grid[br][outW - padX - 2] = '.';
    }
  }

  // Place ambient ceiling lights along the outer corridor ring (skipping door bay & starter walls)
  for (let c = 4; c < outW - 4; c += 5) {
    if (Math.abs(c - midC) > 2) grid[1][c] = 'L';
    if (Math.abs(c - midC) > 3) grid[outH - 5][c] = 'L';
  }
  for (let r = 4; r < outH - 5; r += 5) {
    grid[r][1] = 'L';
    grid[r][outW - 2] = 'L';
  }

  // Scatter corner/mid-gallery props well away from breaches, door bay & starter room doorway
  for (const pr of [2, outH - 5]) {
    for (const pc of [2, Math.floor(outW / 3), Math.floor((outW * 2) / 3), outW - 3]) {
      if (Math.abs(pc - midC) <= 3) continue;
      if (grid[pr][pc] === '.') grid[pr][pc] = 'O';
    }
  }
  for (const pr of [Math.floor(outH / 3), Math.floor((outH * 2) / 3)]) {
    if (pr >= outH - 4) continue;
    if (grid[pr][2] === '.') grid[pr][2] = 'O';
    if (grid[pr][outW - 3] === '.') grid[pr][outW - 3] = 'O';
  }

  // Flanking enemy spawns in the far NORTH outer corners (maximum distance from south starter room!)
  grid[1][1] = 'E';
  grid[1][outW - 2] = 'E';

  // Ensure no enemy spawns inside the starter room or right outside its doorway
  for (let r = outH - 5; r < outH - 1; r++) {
    for (let c = 1; c < outW - 1; c++) {
      if (grid[r][c] === 'E' && (r >= outH - 4 || Math.abs(c - midC) <= 5)) {
        grid[r][c] = '.';
      }
    }
  }

  // ---- Build Far-End Escape Door Bay at NORTH end (row = 1, col = midC) ----
  grid[1][midC - 2] = '#';
  grid[1][midC - 1] = '.';
  grid[1][midC] = 'D';
  grid[1][midC + 1] = '.';
  grid[1][midC + 2] = '#';
  grid[2][midC - 1] = '.';
  grid[2][midC] = '.';
  grid[2][midC + 1] = '.';
  if (grid[padTop][midC] === '#') grid[padTop][midC] = '.';
  if (grid[padTop + 1][midC] === '#') grid[padTop + 1][midC] = '.';

  // ---- Build Walled Safe Starter Room at SOUTH end (faces NORTH, yaw = 0) ----
  // Front wall with centered doorway straight ahead
  grid[outH - 4][midC - 2] = '#';
  grid[outH - 4][midC - 1] = '#';
  grid[outH - 4][midC] = '.';
  grid[outH - 4][midC + 1] = '#';
  grid[outH - 4][midC + 2] = '#';
  // Starter room interior (3 wide x 2 deep, lit overhead)
  grid[outH - 3][midC - 2] = '#';
  grid[outH - 3][midC - 1] = '.';
  grid[outH - 3][midC] = 'L';
  grid[outH - 3][midC + 1] = '.';
  grid[outH - 3][midC + 2] = '#';
  grid[outH - 2][midC - 2] = '#';
  grid[outH - 2][midC - 1] = '.';
  grid[outH - 2][midC] = 'P';
  grid[outH - 2][midC + 1] = '.';
  grid[outH - 2][midC + 2] = '#';
  // Clear foyer directly outside the doorway so spawn sightline is always open
  grid[outH - 5][midC - 1] = '.';
  grid[outH - 5][midC] = '.';
  grid[outH - 5][midC + 1] = '.';
  grid[outH - 6][midC] = '.';
  if (grid[outH - 7][midC] === '#') grid[outH - 7][midC] = '.';

  // Keep side alcoves flanking the starter room open to outer corridors (no stray isolated pockets)
  for (let c = 1; c < outW - 1; c++) {
    if (c < midC - 2 || c > midC + 2) {
      if (grid[outH - 4][c] === '#') grid[outH - 4][c] = '.';
      if (grid[outH - 3][c] === '#') grid[outH - 3][c] = '.';
      if (grid[outH - 2][c] === '#') grid[outH - 2][c] = '.';
    }
  }

  // Place 3 interactive Puzzle Terminals ('X') across opposite outer corridors
  const puzzleCandidates: Array<[number, number]> = [
    [midR, 1],
    [midR, outW - 2],
    [2, midC - 4],
    [2, midC + 4],
    [outH - 5, 2],
    [outH - 5, outW - 3],
  ];
  let placedPuzzles = 0;
  for (const [pr, pc] of puzzleCandidates) {
    if (placedPuzzles >= 3) break;
    if (grid[pr]?.[pc] === '.') {
      grid[pr][pc] = 'X';
      placedPuzzles += 1;
    }
  }

  return grid.map((row) => row.join(''));
}

// Hand-crafted tight 21x21 multi-room layouts for the 5 curated rooms.
// Each balances closed interior rooms/doorways with open spine halls/courts,
// keeps a walled south starter room (P at row 19, col 10 facing north yaw=0),
// and mounts the Escape Door at the far north end (D at row 1, col 10).
const CURATED_FIVE_ROWS: Partial<Record<MapId, string[]>> = {
  backrooms: [
    '#####################',
    '#E...L..#.D.#..L...E#',
    '#..O....#...#..O.K..#',
    '#..##.###...###.##..#',
    '#..#..L.#.L.#.L..#..#',
    '#..#..O.#...#.O..#..#',
    '#..##.#.##.##.#.##..#',
    '#..K..#.X...X.#..S..#',
    '###.###...O...###.###',
    '#E.L..#...L...#..L.E#',
    '#..O..#.O...O.#..O..#',
    '#..#..#...T...#..#..#',
    '#..#..###...###..#..#',
    '#..#..L.#.L.#.L..#..#',
    '#..##.#.#...#.#.##..#',
    '#..S..#...O...#..K..#',
    '#E.O..#.L...L.#..X.E#',
    '#..L..####.####..L..#',
    '#.......#.L.#.......#',
    '#..O..L.#.P.#.L..O..#',
    '#####################',
  ],
  hospital: [
    '#####################',
    '#E..L...#.D.#...L..E#',
    '#..O.K..#...#..O.S..#',
    '#..###.##...##.###..#',
    '#..#...#..L..#...#..#',
    '#..#.O.#..O..#.O.#..#',
    '#..#.#.##...##.#.#..#',
    '#..L.#.L..X..L.#.L..#',
    '##.#.###..#..###.#.##',
    '#E.O...#.....#...O.E#',
    '#..L...#.O.O.#...L..#',
    '#..#...#..T..#...#..#',
    '#..###.##...##.###..#',
    '#..K...#..L..#...K..#',
    '#..#.#.#..O..#.#.#..#',
    '#..#.O.#..X..#.O.#..#',
    '#E.S...#..L..#...X.E#',
    '#..L..####.####..L..#',
    '#..O....#.L.#....O..#',
    '#..L..O.#.P.#.O..L..#',
    '#####################',
  ],
  school: [
    '#####################',
    '#E...L..#.D.#..L...E#',
    '#..O.O..#...#..K.O..#',
    '#.##.####...####.##.#',
    '#.#..L..#...#..L..#.#',
    '#.#.OO..#.L.#..OO.#.#',
    '#.#.....#...#.....#.#',
    '#.###.#.#...#.#.###.#',
    '#..K..#.X.L.X.#..S..#',
    '#E.L..#.......#..L.E#',
    '#..##.####.####.##..#',
    '#..#..L...T...L..#..#',
    '#..#.O....O....O.#..#',
    '#..#..###...###..#..#',
    '#..##.#.#.L.#.#.##..#',
    '#..S..#...K...#..O..#',
    '#E.L..#.O...O.#..X.E#',
    '#..O..####.####..L..#',
    '#.......#.L.#.......#',
    '#..L..O.#.P.#.O..L..#',
    '#####################',
  ],
  library: [
    '#####################',
    '#E..L...#.D.#...L..E#',
    '#..O.K..#...#..O.K..#',
    '#..#.#.##...##.#.#..#',
    '#..#.#..O.L.O..#.#..#',
    '#..#....#...#....#..#',
    '#..###.##...##.###..#',
    '#..L...#..L..#...L..#',
    '#..O.X.#.O.O.#.S.O..#',
    '#E.#...#..T..#...#.E#',
    '#..#.#.#..L..#.#.#..#',
    '#..#.#.#.O.O.#.#.#..#',
    '#..###.##...##.###..#',
    '#..S...#..L..#...K..#',
    '#..O.#.#..O..#.#.O..#',
    '#..L.#....X....#.L..#',
    '#E.O.###..L..###.X.E#',
    '#..L..####.####..L..#',
    '#.......#.L.#.......#',
    '#..O..L.#.P.#.L..O..#',
    '#####################',
  ],
  cloudcore: [
    '#####################',
    '#E...L..#.D.#..L...E#',
    '#..O.K..#...#..S.O..#',
    '#..###.##...##.###..#',
    '#..#...L..X..L...#..#',
    '#..#.O...O.O...O.#..#',
    '#..#.#.........#.#..#',
    '#..L.#..L...L..#.L..#',
    '#..X.#..O.T.O..#.K..#',
    '#E...#.........#...E#',
    '#..###..O...O..###..#',
    '#..#...L..L..L...#..#',
    '#..#.O.#.....#.O.#..#',
    '#..#.#.#.###.#.#.#..#',
    '#..L.#....K....#.L..#',
    '#..S.##...O...##.X..#',
    '#E.O..#.L...L.#..O.E#',
    '#..L..####.####..L..#',
    '#.......#.L.#.......#',
    '#..O..L.#.P.#.L..O..#',
    '#####################',
  ],
};

const RAW_MAP_ROWS: Record<MapId, string[]> = {
  granny1: expandMapRing(BASE_MAP_ROWS.granny1),
  granny2: expandMapRing(BASE_MAP_ROWS.granny2),
  granny_cellar: expandMapRing(BASE_MAP_ROWS.granny_cellar),
  backrooms: CURATED_FIVE_ROWS.backrooms!,
  poolrooms: expandMapRing(BASE_MAP_ROWS.poolrooms),
  cloudcore: CURATED_FIVE_ROWS.cloudcore!,
  school: CURATED_FIVE_ROWS.school!,
  supermarket: expandMapRing(BASE_MAP_ROWS.supermarket),
  parking: expandMapRing(BASE_MAP_ROWS.parking),
  hospital: CURATED_FIVE_ROWS.hospital!,
  maze: expandMapRing(BASE_MAP_ROWS.maze),
  arcade: expandMapRing(BASE_MAP_ROWS.arcade),
  subway: expandMapRing(BASE_MAP_ROWS.subway),
  library: CURATED_FIVE_ROWS.library!,
  bunker: expandMapRing(BASE_MAP_ROWS.bunker),
};

// Every map spawns inside the south starter room looking straight north (yaw = 0) out the doorway
const MAP_SPAWN_YAW: Record<MapId, number> = {
  granny1: 0,
  granny2: 0,
  granny_cellar: 0,
  backrooms: 0,
  poolrooms: 0,
  cloudcore: 0,
  school: 0,
  supermarket: 0,
  parking: 0,
  hospital: 0,
  maze: 0,
  arcade: 0,
  subway: 0,
  library: 0,
  bunker: 0,
};

function propSeedRandom(seed: number): number {
  const s = Math.sin(seed * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Deterministic prop Y-rotation shared between 3D geometry builder and 2D physics hitboxes
 * so every rotated locker, bed, cabinet, shelf, and server rack has an exact collider.
 */
export function getPropRotationY(mapId: MapId, seed: number): number {
  const rnd = propSeedRandom(seed);
  if (mapId === 'school' || mapId === 'library' || mapId === 'granny1' || mapId === 'granny2' || mapId === 'backrooms') {
    return rnd > 0.5 ? Math.PI / 2 : 0;
  }
  if (mapId === 'hospital' || mapId === 'arcade' || mapId === 'bunker' || mapId === 'granny_cellar' || mapId === 'cloudcore') {
    return Math.floor(rnd * 4) * (Math.PI / 2);
  }
  return 0;
}

/**
 * Returns exact half-extents (hx, hz) matching the visible 3D prop plinth in mapBuilder.ts.
 */
export function getPropHalfExtents(
  mapId: MapId,
  tileSize: number,
  seed: number,
): { hx: number; hz: number } {
  const rotY = getPropRotationY(mapId, seed);
  const swapXZ = Math.abs(Math.sin(rotY)) > 0.5;
  let w = tileSize * 0.56;
  let d = tileSize * 0.56;

  switch (mapId) {
    case 'granny1': {
      const variant = Math.floor(propSeedRandom(seed + 3) * 3);
      if (variant === 0) {
        w = 1.65;
        d = 0.85;
      } else if (variant === 1) {
        w = 2.05;
        d = 1.15;
      } else {
        w = 1.1;
        d = 0.9;
      }
      break;
    }
    case 'granny2': {
      const variant = Math.floor(propSeedRandom(seed + 5) * 2);
      if (variant === 0) {
        w = 1.85;
        d = 0.95;
      } else {
        w = 1.45;
        d = 1.45;
      }
      break;
    }
    case 'granny_cellar': {
      w = 1.4;
      d = 1.3;
      break;
    }
    case 'backrooms': {
      // Seed offset +7 synced with mapBuilder.ts: stretcher, armchair, rolling cart, or wallpapered pillar
      const variant = Math.floor(propSeedRandom(seed + 7) * 4);
      if (variant === 0) {
        w = 2.1;
        d = 0.92;
      } else if (variant === 1) {
        w = 0.95;
        d = 0.92;
      } else if (variant === 2) {
        w = 1.5;
        d = 0.78;
      } else {
        w = 1.55;
        d = 1.55;
      }
      break;
    }
    case 'poolrooms': {
      const side = tileSize * 0.38 + 0.38;
      w = side;
      d = side;
      break;
    }
    case 'cloudcore': {
      const variant = Math.floor(propSeedRandom(seed + 11) * 3);
      if (variant === 0) {
        w = 1.45;
        d = 1.45;
      } else if (variant === 1) {
        w = 1.18;
        d = 1.18;
      } else {
        w = 2.0;
        d = 0.78;
      }
      break;
    }
    case 'school': {
      const variant = Math.floor(propSeedRandom(seed + 9) * 3);
      if (variant === 0) {
        w = 2.25;
        d = 0.72;
      } else if (variant === 1) {
        w = 1.52;
        d = 1.1;
      } else {
        w = 1.6;
        d = 0.84;
      }
      break;
    }
    case 'supermarket': {
      w = tileSize * 0.68;
      d = tileSize * 0.56;
      break;
    }
    case 'parking': {
      const side = tileSize * 0.38 + 0.28;
      w = side;
      d = side;
      break;
    }
    case 'hospital': {
      const variant = Math.floor(propSeedRandom(seed + 5) * 3);
      if (variant === 0) {
        w = 2.2;
        d = 0.96;
      } else if (variant === 1) {
        w = 2.48;
        d = 0.72;
      } else {
        w = 1.52;
        d = 0.72;
      }
      break;
    }
    case 'arcade': {
      w = 1.89;
      d = 0.94;
      break;
    }
    case 'subway': {
      const side = tileSize * 0.34 + 0.34;
      w = side;
      d = side;
      break;
    }
    case 'library': {
      const variant = Math.floor(propSeedRandom(seed + 13) * 3);
      if (variant === 0) {
        w = 2.58;
        d = 0.7;
      } else if (variant === 1) {
        w = 2.1;
        d = 1.16;
      } else {
        w = 1.38;
        d = 0.68;
      }
      break;
    }
    case 'bunker': {
      w = 1.21;
      d = 1.08;
      break;
    }
    default: {
      const side = tileSize * 0.62 + 0.26;
      w = side;
      d = side;
      break;
    }
  }

  return swapXZ ? { hx: d / 2, hz: w / 2 } : { hx: w / 2, hz: d / 2 };
}

/**
 * Returns the jumpable top height (meters) for low furniture/props (tables, desks, gurneys, chairs, carts)
 * matching mapBuilder.ts. Returns `undefined` for full-height walls, pillars, wardrobes, bookshelves & lockers.
 */
export function getPropHeight(mapId: MapId, seed: number): number | undefined {
  if (mapId === 'granny1') {
    const variant = Math.floor(propSeedRandom(seed + 3) * 3);
    if (variant === 1) return 0.96;
    return undefined;
  }
  if (mapId === 'granny2') {
    const variant = Math.floor(propSeedRandom(seed + 5) * 2);
    if (variant === 0) return 1.02;
    return 1.24;
  }
  if (mapId === 'backrooms') {
    const variant = Math.floor(propSeedRandom(seed + 7) * 4);
    if (variant === 0) return 0.9; // stretcher bed
    if (variant === 1) return 1.04; // high-back armchair
    if (variant === 2) return 0.86; // rolling tray cart
    return undefined; // partition pillar
  }
  if (mapId === 'hospital') {
    const variant = Math.floor(propSeedRandom(seed + 5) * 3);
    if (variant === 0) return 0.94; // steel gurney
    if (variant === 1) return 0.88; // waiting chair row
    return 1.12; // medical cart
  }
  if (mapId === 'school') {
    const variant = Math.floor(propSeedRandom(seed + 9) * 3);
    if (variant === 0) return undefined; // locker bank
    if (variant === 1) return 0.82; // student desk & blue chair
    return 1.04; // leaning plywood & debris
  }
  if (mapId === 'library') {
    const variant = Math.floor(propSeedRandom(seed + 13) * 3);
    if (variant === 0) return undefined; // tall walnut bookshelf
    if (variant === 1) return 0.88; // reading table
    return 1.06; // book cart
  }
  if (mapId === 'cloudcore') {
    const variant = Math.floor(propSeedRandom(seed + 11) * 3);
    if (variant === 0) return undefined; // fluted marble column
    if (variant === 1) return 1.24; // glass pedestal
    return 0.72; // atrium bench
  }
  return undefined;
}

export function parseMapGrid(mapId: MapId): MapGridDefinition {
  const meta = MAP_THEMES[mapId];
  const rows = RAW_MAP_ROWS[mapId];
  const height = rows.length;
  const width = rows[0].length;
  let spawnTile = { col: Math.floor(width / 2), row: Math.floor(height / 2), yaw: MAP_SPAWN_YAW[mapId] };
  const enemySpawns: Array<{ col: number; row: number }> = [];
  const lightTiles: Array<{ col: number; row: number }> = [];
  const propTiles: Array<{ col: number; row: number }> = [];
  const keyTiles: Array<{ col: number; row: number }> = [];
  const breakerTiles: Array<{ col: number; row: number }> = [];
  const puzzleTiles: Array<{ col: number; row: number }> = [];
  let tapeTile: { col: number; row: number } | null = null;
  let doorTile = { col: Math.floor(width / 2), row: 1 };

  for (let row = 0; row < height; row++) {
    const line = rows[row];
    for (let col = 0; col < width; col++) {
      const ch = line[col];
      if (ch === 'P') {
        spawnTile = { col, row, yaw: MAP_SPAWN_YAW[mapId] };
      } else if (ch === 'E') {
        enemySpawns.push({ col, row });
      } else if (ch === 'L') {
        lightTiles.push({ col, row });
      } else if (ch === 'O') {
        propTiles.push({ col, row });
      } else if (ch === 'K') {
        keyTiles.push({ col, row });
      } else if (ch === 'S') {
        breakerTiles.push({ col, row });
      } else if (ch === 'X') {
        puzzleTiles.push({ col, row });
      } else if (ch === 'T') {
        tapeTile = { col, row };
      } else if (ch === 'D') {
        doorTile = { col, row };
      }
    }
  }

  return {
    meta,
    rows,
    width,
    height,
    spawnTile,
    enemySpawns,
    lightTiles,
    propTiles,
    keyTiles,
    breakerTiles,
    puzzleTiles,
    tapeTile,
    doorTile,
  };
}

export function isSolidCell(grid: MapGridDefinition, col: number, row: number): boolean {
  if (row < 0 || row >= grid.height || col < 0 || col >= grid.width) return true;
  const ch = grid.rows[row][col];
  return ch === '#' || ch === 'O';
}

export function isWallCell(grid: MapGridDefinition, col: number, row: number): boolean {
  if (row < 0 || row >= grid.height || col < 0 || col >= grid.width) return true;
  return grid.rows[row][col] === '#';
}

export function tileToWorld(grid: MapGridDefinition, col: number, row: number): { x: number; z: number } {
  const ts = grid.meta.tileSize;
  const x = (col - grid.width / 2 + 0.5) * ts;
  const z = (row - grid.height / 2 + 0.5) * ts;
  return { x, z };
}

export function worldToTile(grid: MapGridDefinition, x: number, z: number): { col: number; row: number } {
  const ts = grid.meta.tileSize;
  const col = Math.floor(x / ts + grid.width / 2);
  const row = Math.floor(z / ts + grid.height / 2);
  return { col, row };
}

export interface AABB2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Optional top height in meters; undefined means full-height (unjumpable). */
  height?: number;
}

export function getSolidColliders(grid: MapGridDefinition, includeObjectives = true): AABB2D[] {
  const ts = grid.meta.tileSize;
  const boxes: AABB2D[] = [];
  let propIdx = 0;

  for (let row = 0; row < grid.height; row++) {
    for (let col = 0; col < grid.width; col++) {
      const ch = grid.rows[row][col];
      if (ch === '#') {
        const { x, z } = tileToWorld(grid, col, row);
        // Match visible wall + baseboard trim width cleanly so camera doesn't clip baseboards
        const h = ts / 2 + 0.04;
        boxes.push({ minX: x - h, maxX: x + h, minZ: z - h, maxZ: z + h });
      } else if (ch === 'O') {
        const { x, z } = tileToWorld(grid, col, row);
        const seed = propIdx + 17;
        const { hx, hz } = getPropHalfExtents(grid.meta.id, ts, seed);
        const height = getPropHeight(grid.meta.id, seed);
        propIdx += 1;
        boxes.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, height });
      } else if (ch === 'S' && includeObjectives) {
        // Breaker switch console physical cabinet (0.95 x 0.56) — jumpable low console
        const { x, z } = tileToWorld(grid, col, row);
        boxes.push({ minX: x - 0.48, maxX: x + 0.48, minZ: z - 0.3, maxZ: z + 0.3, height: 1.12 });
      } else if (ch === 'X' && includeObjectives) {
        // Interactive puzzle terminal desk console (1.1 x 0.72) — jumpable low console
        const { x, z } = tileToWorld(grid, col, row);
        boxes.push({ minX: x - 0.55, maxX: x + 0.55, minZ: z - 0.36, maxZ: z + 0.36, height: 1.24 });
      }
    }
  }
  return boxes;
}
