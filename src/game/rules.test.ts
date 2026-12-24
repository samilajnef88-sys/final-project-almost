import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAP_ORDER,
  getPropHalfExtents,
  getSolidColliders,
  isSolidCell,
  parseMapGrid,
  tileToWorld,
} from './maps';
import {
  findGridPath,
  getSupportHeightAt,
  hasLineOfSight,
  resolveCircleCollisions,
  verifyMapConnectivity,
} from './pathfinding';
import {
  PLAYER_CONSTANTS,
  computeDangerLevel,
  computeDifficultyRamp,
  computeEnemyTargetSpeed,
  formatSurvivalTime,
  getDifficultyFearProfile,
  shouldPauseDuringPuzzle,
  stepEnemyAI,
  stepPlayerKinematics,
  type EnemyAIState,
  type PlayerKinematics,
} from './rules';
import { DIFFICULTY_CONFIGS, type CustomEnemy } from '../types/game';
import { mergeEntityRosters, parseAndValidateBackupJson } from '../utils/enemyStorage';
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
  getPuzzleKindForLevel,
  isCircuitSolved,
  isWiresSolved,
} from './puzzles';
import {
  MAX_SILENCER_DURABILITY,
  WEAPONS,
  WEAPON_ORDER,
  applyReload,
  canWeaponEquipSilencer,
  computeBulletDamage,
  computeDynamicCrosshairSpreadPx,
  computeEnemyMaxHp,
  consumeSilencerDurability,
  createInitialAmmoMap,
  getShotHearRange,
} from './weapons';

test('all five curated multi-room maps parse cleanly with uniform rows, tight room footprints, reachable objectives, and enemy spawns', () => {
  assert.deepEqual(MAP_ORDER, ['backrooms', 'hospital', 'school', 'library', 'cloudcore']);
  for (const mapId of MAP_ORDER) {
    const grid = parseMapGrid(mapId);
    assert.ok(grid.width >= 20 && grid.height >= 20, `${mapId} should be a compact multi-room arena (${grid.width}x${grid.height})`);
    const worldW = grid.width * grid.meta.tileSize;
    const worldH = grid.height * grid.meta.tileSize;
    assert.ok(worldW >= 90 && worldW <= 115 && worldH >= 90 && worldH <= 115, `${mapId} physical footprint should be tight 90-115m (got ${worldW.toFixed(1)}x${worldH.toFixed(1)})`);
    for (let r = 0; r < grid.rows.length; r++) {
      assert.equal(grid.rows[r].length, grid.width, `${mapId} row ${r} must match grid width`);
    }
    assert.equal(
      isSolidCell(grid, grid.spawnTile.col, grid.spawnTile.row),
      false,
      `${mapId} player spawn must be open`,
    );
    assert.ok(grid.enemySpawns.length >= 6, `${mapId} has at least 6 enemy spawns after expansion`);
    assert.ok(grid.keyTiles.length >= 3, `${mapId} has at least 3 collectible keys`);
    assert.ok(grid.breakerTiles.length >= 2, `${mapId} has at least 2 power breakers`);
    assert.ok(grid.puzzleTiles.length >= 3, `${mapId} has at least 3 interactive puzzle terminals`);
    assert.ok(grid.tapeTile !== null, `${mapId} has a bonus signal tape`);
    assert.equal(
      isSolidCell(grid, grid.doorTile.col, grid.doorTile.row),
      false,
      `${mapId} escape door must be open`,
    );
    for (const kt of grid.keyTiles) {
      assert.equal(isSolidCell(grid, kt.col, kt.row), false, `${mapId} key tile must be open`);
      const kPath = findGridPath(grid, grid.spawnTile, kt, 3000);
      assert.ok(kPath.length > 0, `${mapId} key (${kt.col},${kt.row}) must be reachable`);
    }
    for (const bt of grid.breakerTiles) {
      assert.equal(isSolidCell(grid, bt.col, bt.row), false, `${mapId} breaker tile must be open`);
      const bPath = findGridPath(grid, grid.spawnTile, bt, 3000);
      assert.ok(bPath.length > 0, `${mapId} breaker (${bt.col},${bt.row}) must be reachable`);
    }
    for (const pt of grid.puzzleTiles) {
      assert.equal(isSolidCell(grid, pt.col, pt.row), false, `${mapId} puzzle tile must be open`);
      const pPath = findGridPath(grid, grid.spawnTile, pt, 3000);
      assert.ok(pPath.length > 0, `${mapId} puzzle terminal (${pt.col},${pt.row}) must be reachable`);
    }
    if (grid.tapeTile) {
      assert.equal(isSolidCell(grid, grid.tapeTile.col, grid.tapeTile.row), false, `${mapId} tape tile must be open`);
      assert.ok(findGridPath(grid, grid.spawnTile, grid.tapeTile, 3000).length > 0, `${mapId} tape must be reachable`);
    }
    const dPath = findGridPath(grid, grid.spawnTile, grid.doorTile, 3000);
    assert.ok(dPath.length > 0, `${mapId} escape door must be reachable`);
    assert.equal(
      verifyMapConnectivity(grid),
      true,
      `${mapId} must have unobstructed paths from every enemy spawn to player spawn`,
    );
  }
});

test('prop hitboxes accurately match rotated 3D mesh extents and breaker consoles', () => {
  const bunkerGrid = parseMapGrid('bunker');
  const colliders = getSolidColliders(bunkerGrid);
  const firstProp = bunkerGrid.propTiles[0];
  const propWorld = tileToWorld(bunkerGrid, firstProp.col, firstProp.row);
  const expected = getPropHalfExtents('bunker', bunkerGrid.meta.tileSize, 17);
  const match = colliders.find(
    (b) => Math.abs((b.minX + b.maxX) / 2 - propWorld.x) < 0.01 && Math.abs((b.minZ + b.maxZ) / 2 - propWorld.z) < 0.01,
  );
  assert.ok(match, 'expected collider centered on first bunker server rack');
  assert.ok(Math.abs((match!.maxX - match!.minX) / 2 - expected.hx) < 0.01, 'bunker rack width matches exact plinth');
  assert.ok(Math.abs((match!.maxZ - match!.minZ) / 2 - expected.hz) < 0.01, 'bunker rack depth matches exact plinth');

  // Verify fixed-size bunker server rack is NOT bloated to tileSize * 0.36
  assert.ok(expected.hx < 0.7 && expected.hz < 0.7, 'bunker rack hitbox must stay tight to visible cabinet');

  // Verify breaker console has physical collider
  const firstBreaker = bunkerGrid.breakerTiles[0];
  const brkWorld = tileToWorld(bunkerGrid, firstBreaker.col, firstBreaker.row);
  const brkBox = colliders.find(
    (b) => Math.abs((b.minX + b.maxX) / 2 - brkWorld.x) < 0.01 && Math.abs((b.minZ + b.maxZ) / 2 - brkWorld.z) < 0.01,
  );
  assert.ok(brkBox, 'breaker console should have solid hitbox');
});

test('A* pathfinding routes around solid obstacles without clipping walls', () => {
  const grid = parseMapGrid('school');
  const start = grid.enemySpawns[0];
  const goal = grid.spawnTile;
  const path = findGridPath(grid, start, goal, 3000);
  assert.ok(path.length > 0, 'path must be non-empty');
  for (const step of path) {
    assert.equal(isSolidCell(grid, step.col, step.row), false, 'waypoint must never enter solid cell');
  }
  const last = path[path.length - 1];
  assert.equal(last.col, goal.col);
  assert.equal(last.row, goal.row);
});

test('circle-vs-AABB collision smoothly pushes player out of walls without tunneling', () => {
  const grid = parseMapGrid('school');
  const colliders = getSolidColliders(grid);
  const wallPos = tileToWorld(grid, 0, 0);
  const res = resolveCircleCollisions(wallPos.x, wallPos.z, PLAYER_CONSTANTS.radius, colliders);
  assert.equal(res.collided, true);
  assert.ok(Math.hypot(res.x - wallPos.x, res.z - wallPos.z) > 0.1);
});

test('player kinematics remove stamina drain and support higher, longer hold-to-jump', () => {
  const player: PlayerKinematics = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    grounded: true,
    stamina: 1,
    exhausted: false,
    coyoteTimer: 0.14,
    jumpBufferTimer: 0,
  };

  const jumpRes = stepPlayerKinematics(
    player,
    { forward: 1, right: 0, sprint: true, jumpJustPressed: true, jumpHeld: true },
    0.016,
  );
  assert.equal(jumpRes.jumped, true);
  assert.equal(player.grounded, false);
  assert.ok(player.vy > 6.5 && player.vy < 8.5, `balanced jump launch velocity (got ${player.vy.toFixed(2)})`);
  assert.equal(player.stamina, 1, 'stamina removed — stays full while sprinting');
  assert.equal(player.exhausted, false, 'player never gets exhausted');

  let peakY = 0;
  let rejumpedWhileHolding = false;
  let landedOnce = false;
  for (let i = 0; i < 160; i++) {
    const r = stepPlayerKinematics(
      player,
      { forward: 0, right: 0, sprint: true, jumpJustPressed: false, jumpHeld: true },
      0.016,
      5.0,
    );
    if (player.y > peakY) peakY = player.y;
    if (r.landed) landedOnce = true;
    if (landedOnce && r.jumped) rejumpedWhileHolding = true;
  }
  assert.ok(peakY >= 1.3 && peakY <= 2.2, `expected balanced hold-jump peak 1.3m-2.2m (got ${peakY.toFixed(2)}m)`);
  assert.equal(landedOnce, true, 'player lands under gravity');
  assert.equal(rejumpedWhileHolding, true, 'holding Space automatically jumps again on landing');

  // Verify hard ceiling clamp stops player head before roof
  const clampedPlayer: PlayerKinematics = {
    ...player,
    y: 0,
    vy: 0,
    grounded: true,
    coyoteTimer: 0.14,
    jumpBufferTimer: 0,
  };
  let clampedPeak = 0;
  for (let i = 0; i < 40; i++) {
    stepPlayerKinematics(
      clampedPlayer,
      { forward: 0, right: 0, sprint: false, jumpJustPressed: i === 0, jumpHeld: true },
      0.016,
      0.9,
    );
    if (clampedPlayer.y > clampedPeak) clampedPeak = clampedPlayer.y;
  }
  assert.ok(clampedPeak <= 0.9 + 1e-6, `ceiling clamp must stop jump at maxFootY (got ${clampedPeak.toFixed(3)}m)`);
});

test('enemy AI accelerates, triggers spot voice line on alert sightline reacquisition, and uses tight catch hitbox', () => {
  const grid = parseMapGrid('supermarket');
  const diff = DIFFICULTY_CONFIGS.normal;
  const enemy: EnemyAIState = {
    id: 'e1',
    name: 'TestFriend',
    archetype: 'chaser',
    speedMultiplier: 1.0,
    x: 0,
    z: 10,
    vx: 0,
    vz: 0,
    mode: 'chase',
    seesPlayer: true,
    path: [],
    repathTimer: 0,
    alertBoost: 0.9,
    stuckTimer: 0,
    lastDistToPlayer: 10,
    bobPhase: 0,
    windupTimer: 0,
    closeCallCooldown: 0,
    spotCooldown: 0,
  };

  const farSpeed = computeEnemyTargetSpeed(enemy, diff, 30, 22, false);
  const nearSpeed = computeEnemyTargetSpeed(enemy, diff, 30, 4, false);
  assert.ok(nearSpeed > farSpeed, 'chaser must accelerate when closing distance');

  const stalker: EnemyAIState = { ...enemy, archetype: 'stalker' };
  const watchedSpeed = computeEnemyTargetSpeed(stalker, diff, 30, 14, true);
  const unwatchedSpeed = computeEnemyTargetSpeed(stalker, diff, 30, 14, false);
  assert.ok(watchedSpeed < unwatchedSpeed, 'stalker must slow down when player looks directly at it');

  // Verify alert enemy reacquiring sightline triggers spot voice sound with cooldown
  // Place enemy straight north through the starter room doorway (-Z)
  const spawn = tileToWorld(grid, grid.spawnTile.col, grid.spawnTile.row);
  const spottingEnemy: EnemyAIState = {
    ...enemy,
    mode: 'alert',
    seesPlayer: false,
    spotCooldown: 0,
    x: spawn.x,
    z: spawn.z - 5.0,
  };
  const spotRes = stepEnemyAI(spottingEnemy, spawn.x, spawn.z, 0, 0, 0, grid, diff, 20, 0.016);
  assert.equal(spotRes.triggeredSpotTelegraph, true, 'fresh sighting from alert mode should trigger uploaded spot sound');
  assert.ok((spottingEnemy.spotCooldown ?? 0) > 1.5, 'spotCooldown should prevent spam');

  // Verify tight catch hitbox (1.20 misses, 0.95 catches)
  const missEnemy: EnemyAIState = { ...enemy, x: spawn.x, z: spawn.z + 1.2 };
  const missRes = stepEnemyAI(missEnemy, spawn.x, spawn.z, 0, 0, 0, grid, diff, 20, 0.016);
  assert.equal(missRes.caught, false, 'tight hitbox should not catch at 1.2m');

  const catchEnemy: EnemyAIState = { ...enemy, x: spawn.x, z: spawn.z + 0.95 };
  const catchRes = stepEnemyAI(catchEnemy, spawn.x, spawn.z, 0, 0, 0, grid, diff, 20, 0.016);
  assert.equal(catchRes.caught, true, 'tight hitbox must catch at 0.95m');
});

test('mergeEntityRosters preserves custom player cards across updates and queues unsynced cards for permanent save', () => {
  const mk = (id: string, name: string, updatedAt: number, isPreset = false): CustomEnemy => ({
    id,
    name,
    imageDataUrl: 'data:image/png;base64,AA==',
    cropFocusX: 0.5,
    cropFocusY: 0.5,
    cropZoom: 1,
    speedMultiplier: 1,
    archetype: 'chaser',
    enabled: true,
    isPreset,
    accentColor: '#d92632',
    soundPitch: 1,
    soundClips: [],
    soundNames: [],
    soundIntervalSec: 4.5,
    createdAt: 1000,
    updatedAt,
  });

  const local = [mk('preset-smiler', 'Smiler', 100, true), mk('custom-bob', 'Bob', 500, false)];
  const server = [mk('custom-alex', 'Alex', 300, false)];
  const { merged, toPushToServer } = mergeEntityRosters(local, server, new Set());
  assert.equal(merged.length, 3, 'all cards from both local and server must be preserved');
  assert.ok(merged.some((e) => e.id === 'custom-bob'), 'local custom card survives update');
  assert.ok(merged.some((e) => e.id === 'custom-alex'), 'server card loads for all players');
  assert.equal(toPushToServer.length, 1);
  assert.equal(toPushToServer[0].id, 'custom-bob', 'unsynced local custom card is pushed to server file');
});

test('line of sight detects unobstructed corridors and respects walls', () => {
  const grid = parseMapGrid('parking');
  const spawn = tileToWorld(grid, grid.spawnTile.col, grid.spawnTile.row);
  assert.equal(hasLineOfSight(grid, spawn.x, spawn.z, spawn.x - 4, spawn.z), true);
  const outsideWall = tileToWorld(grid, 0, 0);
  assert.equal(hasLineOfSight(grid, spawn.x, spawn.z, outsideWall.x, outsideWall.z), false);
});

test('danger level, difficulty ramp, and survival clock formatting behave predictably', () => {
  assert.equal(computeDangerLevel(32), 0);
  assert.equal(computeDangerLevel(1.5), 1);
  assert.ok(computeDangerLevel(10) > 0.5 && computeDangerLevel(10) < 0.8);
  assert.ok(computeDifficultyRamp(5) < computeDifficultyRamp(120));
  assert.equal(formatSurvivalTime(65.4), '01:05.4');
});

test('in-map puzzle generators and validators cover all 6 puzzle types including Among Us tasks', () => {
  assert.equal(getPuzzleKindForLevel(1), 'keypad');
  assert.equal(getPuzzleKindForLevel(2), 'wires');
  assert.equal(getPuzzleKindForLevel(3), 'numbers');
  assert.equal(getPuzzleKindForLevel(4), 'cardswipe');
  assert.equal(getPuzzleKindForLevel(5), 'circuit');
  assert.equal(getPuzzleKindForLevel(6), 'frequency');
  assert.equal(getPuzzleKindForLevel(7), 'keypad');

  // Fix Wiring (Among Us)
  const wires = generateWiresPuzzle(11);
  assert.equal(wires.leftNodes.length, 4);
  assert.equal(wires.rightNodes.length, 4);
  assert.equal(isWiresSolved({ A: 'A', B: 'B', C: 'C' }), false);
  assert.equal(isWiresSolved({ A: 'A', B: 'C', C: 'B', D: 'D' }), false);
  assert.equal(isWiresSolved({ A: 'A', B: 'B', C: 'C', D: 'D' }), true);

  // Admin Card Swipe (Among Us)
  assert.equal(evaluateCardSwipe(120, 0.95), 'too_fast');
  assert.equal(evaluateCardSwipe(2500, 0.95), 'too_slow');
  assert.equal(evaluateCardSwipe(800, 0.4), 'incomplete');
  assert.equal(evaluateCardSwipe(750, 0.95), 'accepted');

  // Unlock Manifolds 1-10 (Among Us)
  const seq = generateManifoldSequence(7);
  assert.equal(seq.length, 10);
  assert.equal(new Set(seq).size, 10);
  assert.equal(evaluateManifoldTap(1, 3).valid, false);
  assert.equal(evaluateManifoldTap(1, 3).nextExpected, 1);
  assert.equal(evaluateManifoldTap(1, 1).nextExpected, 2);
  assert.equal(evaluateManifoldTap(10, 10).solved, true);

  // Keypad Mastermind evaluation
  const kp = generateKeypadPuzzle(42);
  assert.equal(kp.targetCode.length, 4);
  assert.equal(new Set(kp.targetCode.split('')).size, 4, 'keypad digits are unique');
  const exactRes = evaluateKeypadGuess(kp.targetCode, kp.targetCode);
  assert.equal(exactRes.solved, true);
  assert.deepEqual(exactRes.feedback, ['exact', 'exact', 'exact', 'exact']);

  const partial = evaluateKeypadGuess('1234', '1499');
  assert.equal(partial.solved, false);
  assert.deepEqual(partial.feedback, ['exact', 'present', 'miss', 'miss']);

  // Circuit puzzle starts unsolved and can be solved by rotating tiles
  for (let seed = 1; seed <= 12; seed++) {
    const grid = generateCircuitPuzzle(seed);
    assert.equal(isCircuitSolved(grid), false, `circuit seed ${seed} must start unsolved`);
    // Brute-force check that a valid solution exists via cell rotations along the 5-tile path
    const copy = grid.map((row) => row.map((c) => ({ ...c })));
    let found = false;
    // Variant 0 uses (1,0),(0,0),(0,1),(0,2),(1,2); Variant 1 uses (1,0),(2,0),(2,1),(1,1),(1,2)
    const paths = [
      [[1, 0], [0, 0], [0, 1], [0, 2], [1, 2]],
      [[1, 0], [2, 0], [2, 1], [1, 1], [1, 2]],
    ];
    for (const p of paths) {
      if (found) break;
      const testSolve = (idx: number) => {
        if (found) return;
        if (idx === p.length) {
          if (evaluateCircuitGrid(copy).solved) found = true;
          return;
        }
        const [r, c] = p[idx];
        const orig = copy[r][c].rotation;
        for (let rot = 0; rot < 4; rot++) {
          copy[r][c].rotation = rot;
          testSolve(idx + 1);
          if (found) return;
        }
        copy[r][c].rotation = orig;
      };
      testSolve(0);
    }
    assert.equal(found, true, `circuit seed ${seed} must have a reachable rotation solution`);
  }

  // Frequency tuner evaluates exact match and drift accurately
  const target = generateFrequencyPuzzle(17);
  assert.equal(evaluateFrequencyMatch(target, target).solved, true);
  assert.equal(evaluateFrequencyMatch(target, target).accuracy, 1);
  const farCurrent = { amp: target.amp > 55 ? 20 : 90, freq: target.freq > 3 ? 1 : 6, phase: target.phase > 50 ? 0 : 100 };
  assert.equal(evaluateFrequencyMatch(target, farCurrent).solved, false);
  assert.ok(evaluateFrequencyMatch(target, farCurrent).accuracy < 0.5);
});

test('shooter weapon math handles 7 weapons, reloads, sniper headshots, blackout scaling, falloff, and ADS spread', () => {
  assert.deepEqual(WEAPON_ORDER, ['pistol', 'revolver', 'shotgun', 'smg', 'rifle', 'sniper', 'lmg']);
  const ammo = createInitialAmmoMap();
  assert.equal(ammo.pistol.mag, WEAPONS.pistol.magSize);
  assert.equal(ammo.revolver.mag, WEAPONS.revolver.magSize);
  assert.equal(ammo.shotgun.reserve, WEAPONS.shotgun.startingReserve);
  assert.equal(ammo.smg.mag, WEAPONS.smg.magSize);
  assert.equal(ammo.rifle.mag, WEAPONS.rifle.magSize);
  assert.equal(ammo.sniper.mag, WEAPONS.sniper.magSize);
  assert.equal(ammo.lmg.mag, WEAPONS.lmg.magSize);
  assert.equal(WEAPONS.sniper.isSniperScope, true);
  assert.ok(WEAPONS.sniper.damage >= 150, 'sniper deals heavy single-shot damage');

  const partial = applyReload({ mag: 4, reserve: 5 }, WEAPONS.pistol.magSize);
  assert.equal(partial.reloaded, 5);
  assert.equal(partial.next.mag, 9);
  assert.equal(partial.next.reserve, 0);

  const full = applyReload({ mag: 2, reserve: 40 }, WEAPONS.pistol.magSize);
  assert.equal(full.reloaded, 10);
  assert.equal(full.next.mag, 12);
  assert.equal(full.next.reserve, 30);

  assert.ok(DIFFICULTY_CONFIGS.blackout, 'blackout difficulty config exists');
  assert.equal(computeEnemyMaxHp('blackout', 'chaser'), computeEnemyMaxHp('nightmare', 'chaser'));
  assert.ok(computeEnemyMaxHp('nightmare', 'chaser') > computeEnemyMaxHp('normal', 'chaser'));
  assert.ok(computeEnemyMaxHp('normal', 'chaser') > computeEnemyMaxHp('easy', 'chaser'));
  assert.ok(computeEnemyMaxHp('normal', 'chaser') > computeEnemyMaxHp('normal', 'flanker'));

  const bodyClose = computeBulletDamage(WEAPONS.pistol, 5, false);
  const headClose = computeBulletDamage(WEAPONS.pistol, 5, true);
  assert.equal(bodyClose, WEAPONS.pistol.damage);
  assert.equal(headClose, Math.round(WEAPONS.pistol.damage * 1.75));
  assert.ok(computeBulletDamage(WEAPONS.sniper, 10, true) > 250, 'sniper headshot devastates enemies');

  const bodyFar = computeBulletDamage(WEAPONS.shotgun, 200, false);
  assert.equal(bodyFar, Math.round(WEAPONS.shotgun.damage * 0.45), 'falloff clamps at 45%');

  const hipSpread = computeDynamicCrosshairSpreadPx(WEAPONS.shotgun, false, 6, 0.5);
  const adsSpread = computeDynamicCrosshairSpreadPx(WEAPONS.shotgun, true, 6, 0.5);
  assert.ok(adsSpread < hipSpread, 'ADS aiming tightens crosshair spread');
});

test('backup JSON parser preserves monsters and sound clips while dropping unsafe media URLs', () => {
  const validPayload = {
    format: 'friends-exe-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    enemies: [
      {
        id: 'custom-dave',
        name: 'Dave',
        imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        originalImageDataUrl: 'data:image/webp;base64,UklGRg==',
        cropFocusX: 0.4,
        cropFocusY: 0.3,
        cropZoom: 1.5,
        speedMultiplier: 1.2,
        archetype: 'flanker',
        enabled: true,
        accentColor: '#5fa4ad',
        soundPitch: 0.85,
        soundClips: [
          {
            id: 'clip-1',
            name: 'Hey!',
            dataUrl: 'data:audio/mpeg;base64,SUQz',
            mimeType: 'audio/mpeg',
          },
          {
            id: 'bad-clip',
            name: 'Evil',
            dataUrl: 'javascript:alert(1)',
            mimeType: 'audio/mpeg',
          },
        ],
        soundIntervalSec: 3.5,
      },
      {
        id: 'bad-img',
        name: 'Invalid',
        imageDataUrl: 'https://evil.example/a.png',
      },
    ],
    settings: { showFps: false, graphicsQuality: 'high' },
    clearedLevels: ['backrooms', 'poolrooms'],
    bestSurvival: { backrooms: 120.5 },
    bestEscape: { backrooms: 64.2 },
  };

  const parsed = parseAndValidateBackupJson(JSON.stringify(validPayload));
  assert.equal(parsed.enemies.length, 1, 'drops enemy with invalid non-data image URL');
  assert.equal(parsed.enemies[0].id, 'custom-dave');
  assert.equal(parsed.enemies[0].soundClips?.length, 1, 'preserves valid audio clip and drops unsafe clip');
  assert.equal(parsed.totalClips, 1);
  assert.equal(parsed.bestSurvival.backrooms, 120.5);
  assert.equal(parsed.bestEscape.backrooms, 64.2);
  assert.deepEqual(parsed.clearedLevels, ['backrooms', 'poolrooms']);
  assert.equal(parsed.settings?.showFps, false);

  assert.throws(() => parseAndValidateBackupJson('not json'));
  assert.throws(() => parseAndValidateBackupJson('{"foo":"bar"}'));
});

test('puzzles pause only on Easy/Normal and Hard sits cleanly between Normal and Nightmare', () => {
  assert.equal(shouldPauseDuringPuzzle('easy'), true);
  assert.equal(shouldPauseDuringPuzzle('normal'), true);
  assert.equal(shouldPauseDuringPuzzle('hard'), false);
  assert.equal(shouldPauseDuringPuzzle('nightmare'), false);
  assert.equal(shouldPauseDuringPuzzle('blackout'), false);

  assert.ok(DIFFICULTY_CONFIGS.hard.baseEnemySpeed > DIFFICULTY_CONFIGS.normal.baseEnemySpeed);
  assert.ok(DIFFICULTY_CONFIGS.hard.baseEnemySpeed < DIFFICULTY_CONFIGS.nightmare.baseEnemySpeed);
  assert.ok(DIFFICULTY_CONFIGS.hard.initialEnemies > DIFFICULTY_CONFIGS.normal.initialEnemies);
  assert.ok(DIFFICULTY_CONFIGS.hard.initialEnemies < DIFFICULTY_CONFIGS.nightmare.initialEnemies);
  assert.ok(DIFFICULTY_CONFIGS.hard.spawnIntervalSec < DIFFICULTY_CONFIGS.normal.spawnIntervalSec);
  assert.ok(DIFFICULTY_CONFIGS.hard.spawnIntervalSec > DIFFICULTY_CONFIGS.nightmare.spawnIntervalSec);
  assert.ok(DIFFICULTY_CONFIGS.nightmare.initialEnemies > DIFFICULTY_CONFIGS.normal.initialEnemies);
  assert.ok(DIFFICULTY_CONFIGS.nightmare.maxEnemies > DIFFICULTY_CONFIGS.normal.maxEnemies);
  assert.ok(DIFFICULTY_CONFIGS.nightmare.spawnIntervalSec < DIFFICULTY_CONFIGS.normal.spawnIntervalSec);
  assert.ok(DIFFICULTY_CONFIGS.blackout.initialEnemies > DIFFICULTY_CONFIGS.normal.initialEnemies);
  assert.ok(DIFFICULTY_CONFIGS.blackout.spawnIntervalSec < DIFFICULTY_CONFIGS.normal.spawnIntervalSec);
});

test('monsters hear running/mic voice but not walking, honor blind mode, and lose chase after 5s out of sight', () => {
  const grid = parseMapGrid('granny1');
  const diff = DIFFICULTY_CONFIGS.normal;
  const wallTile = tileToWorld(grid, 0, 0);
  const spawn = tileToWorld(grid, grid.spawnTile.col, grid.spawnTile.row);

  const mkEnemy = (x: number, z: number): EnemyAIState => ({
    id: 'h1',
    name: 'Listener',
    archetype: 'chaser',
    speedMultiplier: 1,
    x,
    z,
    vx: 0,
    vz: 0,
    mode: 'patrol',
    seesPlayer: false,
    path: [],
    repathTimer: 0,
    alertBoost: 0,
    stuckTimer: 0,
    lastDistToPlayer: 10,
    bobPhase: 0,
    windupTimer: 0,
    closeCallCooldown: 0,
    spotCooldown: 0,
    timeSinceSeenSec: 0,
  });

  // Walking behind wall -> NOT heard, stays patrolling
  const eWalk = mkEnemy(spawn.x, spawn.z + 12);
  const rWalk = stepEnemyAI(eWalk, wallTile.x, wallTile.z, 0, 0, 0, grid, diff, 10, 0.05, {
    playerIsSprinting: false,
    micLoudness: 0,
    blindMode: true,
  });
  assert.equal(rWalk.heardPlayer, false);
  assert.equal(eWalk.mode, 'patrol');

  // Running within hearing range -> HEARD through walls, switches to chase
  const eRun = mkEnemy(spawn.x, spawn.z + 10);
  const rRun = stepEnemyAI(eRun, spawn.x + 8, spawn.z + 10, 0, 0, 0, grid, diff, 10, 0.05, {
    playerIsSprinting: true,
    micLoudness: 0,
    blindMode: true,
  });
  assert.equal(rRun.heardPlayer, true);
  assert.equal(eRun.mode, 'chase');

  // Loud microphone voice -> HEARD even while standing still!
  const eMic = mkEnemy(spawn.x, spawn.z + 10);
  const rMic = stepEnemyAI(eMic, spawn.x + 12, spawn.z + 10, 0, 0, 0, grid, diff, 10, 0.05, {
    playerIsSprinting: false,
    micLoudness: 0.75,
    blindMode: true,
  });
  assert.equal(rMic.heardPlayer, true);
  assert.equal(eMic.mode, 'chase');

  // Out of sight & silent for > 5 seconds -> drops chase and returns to patrol!
  for (let i = 0; i < 110; i++) {
    stepEnemyAI(eMic, wallTile.x, wallTile.z, 0, 0, 0, grid, diff, 20 + i * 0.05, 0.05, {
      playerIsSprinting: false,
      micLoudness: 0,
      blindMode: true,
    });
  }
  assert.equal(eMic.mode, 'patrol', 'monster must lose player after 5 seconds out of sight/unheard');
});

test('all 5 maps place player in a walled south starter room facing north and escape door at far north end', () => {
  for (const mapId of MAP_ORDER) {
    const grid = parseMapGrid(mapId);
    const sp = grid.spawnTile;
    const dr = grid.doorTile;

    assert.equal(sp.row, grid.height - 2, `${mapId} player spawn must be in the south starter room`);
    assert.equal(sp.yaw, 0, `${mapId} spawn must face straight north out of the starter room doorway`);
    assert.equal(dr.row, 1, `${mapId} escape door must sit at the far north end`);
    assert.ok(sp.row - dr.row >= grid.height - 4, `${mapId} door must be far away from starter room`);

    // Starter room has walls on left/right/back (offset ±2 from sp.col) and open doorway directly north (row sp.row - 2)
    assert.equal(grid.rows[sp.row][sp.col - 2], '#', `${mapId} starter room left wall`);
    assert.equal(grid.rows[sp.row][sp.col + 2], '#', `${mapId} starter room right wall`);
    assert.equal(grid.rows[sp.row + 1][sp.col], '#', `${mapId} starter room back wall`);
    assert.equal(grid.rows[sp.row - 2][sp.col], '.', `${mapId} starter room front doorway open`);
    assert.equal(grid.rows[sp.row - 2][sp.col - 1], '#', `${mapId} starter room front-left wall`);
    assert.equal(grid.rows[sp.row - 2][sp.col + 1], '#', `${mapId} starter room front-right wall`);

    // No enemy spawns inside the starter room or immediately outside its doorway
    for (const esp of grid.enemySpawns) {
      const tooClose = esp.row >= grid.height - 4 && Math.abs(esp.col - sp.col) <= 3;
      assert.equal(tooClose, false, `${mapId} enemy spawn (${esp.col},${esp.row}) must not sit inside starter room`);
    }
  }
});

test('low props like tables, desks, gurneys, and consoles are jumpable and support landing on top', () => {
  const tableBox = { minX: -1, maxX: 1, minZ: -0.6, maxZ: 0.6, height: 0.96 };
  const wallBox = { minX: -1, maxX: 1, minZ: 4, maxZ: 6 };

  // Grounded -> collides with table
  const groundHit = resolveCircleCollisions(0, 0.7, 0.45, [tableBox, wallBox], 0);
  assert.equal(groundHit.collided, true);

  // Airborne above tabletop -> passes straight over without horizontal blocking
  const jumpOver = resolveCircleCollisions(0, 0.1, 0.45, [tableBox, wallBox], 1.15);
  assert.equal(jumpOver.collided, false);

  // Support height detects tabletop when landing from above
  const onTop = getSupportHeightAt(0, 0, 0.45, 1.05, [tableBox, wallBox]);
  assert.equal(onTop, 0.96);

  // Full-height walls always block even while jumping
  const wallHit = resolveCircleCollisions(0, 3.8, 0.45, [tableBox, wallBox], 1.5);
  assert.equal(wallHit.collided, true);

  // Real map check: hospital gurneys & consoles have finite jumpable heights
  const hospital = parseMapGrid('hospital');
  const hColliders = getSolidColliders(hospital);
  assert.ok(hColliders.some((c) => c.height !== undefined && c.height <= 1.0), 'hospital gurneys must be jumpable');
  assert.ok(hColliders.some((c) => c.height === undefined), 'hospital walls must remain full-height');
});

test('blind/mic-only mode keeps chasing after silence until player escapes far away, and monsters hear jumps and bullets', () => {
  const grid = parseMapGrid('backrooms');
  const diff = DIFFICULTY_CONFIGS.normal;
  const spawn = tileToWorld(grid, grid.spawnTile.col, grid.spawnTile.row);

  const mkEnemy = (x: number, z: number): EnemyAIState => ({
    id: 'b1',
    name: 'Hunter',
    archetype: 'chaser',
    speedMultiplier: 1,
    x,
    z,
    vx: 0,
    vz: 0,
    mode: 'patrol',
    seesPlayer: false,
    path: [],
    repathTimer: 0,
    alertBoost: 0,
    stuckTimer: 0,
    lastDistToPlayer: 10,
    bobPhase: 0,
    windupTimer: 0,
    closeCallCooldown: 0,
    spotCooldown: 0,
    timeSinceSeenSec: 0,
  });

  // 1. Jump noise heard within range
  const eJump = mkEnemy(spawn.x, spawn.z - 12);
  const rJump = stepEnemyAI(eJump, spawn.x, spawn.z, 0, 0, 0, grid, diff, 10, 0.05, {
    playerIsSprinting: false,
    micLoudness: 0,
    blindMode: true,
    playerJumped: true,
  });
  assert.equal(rJump.heardPlayer, true, 'monster must hear jump within range');
  assert.equal(eJump.mode, 'chase');

  // 2. Gunshot heard at much longer range (shotgun 68m)
  const eShot = mkEnemy(spawn.x, spawn.z - 45);
  const rShot = stepEnemyAI(eShot, spawn.x, spawn.z, 0, 0, 0, grid, diff, 10, 0.05, {
    playerIsSprinting: false,
    micLoudness: 0,
    blindMode: true,
    gunshotRange: 68,
  });
  assert.equal(rShot.heardPlayer, true, 'monster must hear shotgun blast from far away');
  assert.equal(eShot.mode, 'chase');

  // 3. Mic-only / blind mode: stop making noise while still close -> STAYS in 'chase'
  const ePersist = mkEnemy(spawn.x, spawn.z - 10);
  stepEnemyAI(ePersist, spawn.x, spawn.z, 0, 0, 0, grid, diff, 10, 0.05, {
    playerIsSprinting: false,
    micLoudness: 0.8,
    blindMode: true,
  });
  assert.equal(ePersist.mode, 'chase');

  for (let i = 0; i < 60; i++) {
    stepEnemyAI(ePersist, spawn.x, spawn.z, 0, 0, 0, grid, diff, 11 + i * 0.05, 0.05, {
      playerIsSprinting: false,
      micLoudness: 0,
      blindMode: true,
    });
  }
  assert.equal(ePersist.mode, 'chase', 'blind-mode entity must stay chasing after silence when player is still nearby');
});

test('stuck AI detects lack of progress and marks blocked tiles to reroute with A*', () => {
  const grid = parseMapGrid('granny1');
  const diff = DIFFICULTY_CONFIGS.normal;
  // Place enemy in the open foyer north of the starter room where alternate A* routes exist
  const start = tileToWorld(grid, grid.spawnTile.col, grid.spawnTile.row - 3);
  const goal = tileToWorld(grid, grid.doorTile.col, grid.doorTile.row);

  const enemy: EnemyAIState = {
    id: 's1',
    name: 'StuckBot',
    archetype: 'chaser',
    speedMultiplier: 1,
    x: start.x,
    z: start.z,
    vx: 0,
    vz: 0,
    mode: 'chase',
    seesPlayer: false,
    path: [],
    repathTimer: 0,
    alertBoost: 0.5,
    stuckTimer: 0,
    lastDistToPlayer: 40,
    bobPhase: 0,
    windupTimer: 0,
    closeCallCooldown: 0,
    spotCooldown: 0,
    timeSinceSeenSec: 0,
    lastHeardX: goal.x,
    lastHeardZ: goal.z,
  };

  // Pin enemy at exact same coords every tick to simulate being wedged on a corner
  for (let i = 0; i < 16; i++) {
    enemy.x = start.x;
    enemy.z = start.z;
    stepEnemyAI(enemy, goal.x, goal.z, 0, 0, 0, grid, diff, 20 + i * 0.05, 0.05, {
      playerIsSprinting: false,
      micLoudness: 0,
      blindMode: true,
    });
  }
  assert.ok((enemy.avoidTiles?.length ?? 0) > 0, 'stuck AI must add blocked tile to avoidTiles to find another path');
  assert.ok((enemy.avoidTimer ?? 0) > 0, 'avoidTimer must remain active during detour');
});

test('difficulty fear profile escalates terror monotonically from Easy to Blackout', () => {
  const easy = getDifficultyFearProfile('easy');
  const normal = getDifficultyFearProfile('normal');
  const hard = getDifficultyFearProfile('hard');
  const nightmare = getDifficultyFearProfile('nightmare');
  const blackout = getDifficultyFearProfile('blackout');

  assert.ok(easy.loseSightSeconds < normal.loseSightSeconds);
  assert.ok(normal.loseSightSeconds < hard.loseSightSeconds);
  assert.ok(hard.loseSightSeconds < nightmare.loseSightSeconds);
  assert.ok(nightmare.loseSightSeconds < blackout.loseSightSeconds);

  assert.ok(easy.windupSec > normal.windupSec);
  assert.ok(normal.windupSec > hard.windupSec);
  assert.ok(hard.windupSec > nightmare.windupSec);
  assert.ok(nightmare.windupSec >= blackout.windupSec);

  assert.ok(easy.lungeBoost < normal.lungeBoost);
  assert.ok(normal.lungeBoost < hard.lungeBoost);
  assert.ok(hard.lungeBoost < nightmare.lungeBoost);
  assert.ok(nightmare.lungeBoost < blackout.lungeBoost);

  assert.ok(easy.hearRangeScale < hard.hearRangeScale);
  assert.ok(hard.hearRangeScale < blackout.hearRangeScale);
  assert.ok(easy.stalkerCreepScale < hard.stalkerCreepScale);
  assert.ok(hard.stalkerCreepScale < blackout.stalkerCreepScale);
});

test('non-escape modes omit breaker and puzzle terminal colliders so invisible boxes never block', () => {
  const grid = parseMapGrid('backrooms');
  const withObjectives = getSolidColliders(grid, true);
  const withoutObjectives = getSolidColliders(grid, false);
  const expectedOmitted = grid.breakerTiles.length + grid.puzzleTiles.length;
  assert.ok(expectedOmitted > 0, 'backrooms should have breakers or puzzle terminals in escape mode');
  assert.equal(withObjectives.length - withoutObjectives.length, expectedOmitted);
});

test('breakable silencer supports only threaded-barrel weapons, wears down to zero, and breaks cleanly', () => {
  assert.equal(canWeaponEquipSilencer('pistol'), true);
  assert.equal(canWeaponEquipSilencer('smg'), true);
  assert.equal(canWeaponEquipSilencer('rifle'), true);
  assert.equal(canWeaponEquipSilencer('sniper'), true);
  assert.equal(canWeaponEquipSilencer('revolver'), false);
  assert.equal(canWeaponEquipSilencer('shotgun'), false);
  assert.equal(canWeaponEquipSilencer('lmg'), false);

  // Sniper breaks a full silencer in exactly 5 shots (20 wear each)
  let dur = MAX_SILENCER_DURABILITY;
  let broke = false;
  let shots = 0;
  while (!broke && shots < 20) {
    const res = consumeSilencerDurability(dur, 'sniper');
    dur = res.nextDurability;
    broke = res.broke;
    shots += 1;
  }
  assert.equal(shots, 5);
  assert.equal(dur, 0);
  assert.equal(broke, true);

  // Firing again at 0 durability stays clamped at 0 and does not re-trigger break
  const afterBreak = consumeSilencerDurability(0, 'pistol');
  assert.deepEqual(afterBreak, { nextDurability: 0, broke: false });

  // Incompatible weapon does not consume silencer durability
  const shotgunShot = consumeSilencerDurability(80, 'shotgun');
  assert.deepEqual(shotgunShot, { nextDurability: 80, broke: false });

  // Suppressed shots drastically reduce monster hearing range vs loud shots
  for (const id of ['pistol', 'smg', 'rifle', 'sniper'] as const) {
    assert.ok(
      getShotHearRange(id, true) <= getShotHearRange(id, false) * 0.25,
      `${id} silenced hearing range should be <= 25% of unsilenced`,
    );
  }
  // Incompatible weapons always keep their loud hearing range
  assert.equal(getShotHearRange('shotgun', true), getShotHearRange('shotgun', false));
});

