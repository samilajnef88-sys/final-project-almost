import type { DifficultyConfig, DifficultyLevel, EnemyArchetype } from '../types/game';
import { worldToTile, tileToWorld, type MapGridDefinition } from './maps';
import { findGridPath, hasLineOfSight, type GridCoord } from './pathfinding';

export interface PlayerKinematics {
  x: number;
  y: number; // height of feet above ground (0 = standing)
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  grounded: boolean;
  stamina: number; // 0..1
  exhausted: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
}

export const PLAYER_CONSTANTS = {
  eyeHeight: 1.72,
  radius: 0.45,
  walkSpeed: 6.6,
  sprintSpeed: 11.4,
  groundAccel: 46,
  groundFriction: 11,
  airAccel: 18,
  jumpVelocity: 7.4,
  gravity: 19.5,
  holdJumpGravityScale: 0.84,
  coyoteTime: 0.14,
  jumpBufferTime: 0.16,
  staminaDrainRate: 0,
  staminaRegenRate: 1,
  staminaRecoverThreshold: 0,
  sprintHearingRangeScale: 1.18,
  jumpHearRange: 22,
  landHearRange: 16,
  blindEscapeDistance: 36,
  loseSightSeconds: 5.0,
  micHearThreshold: 0.16,
};

export interface PlayerInputState {
  forward: number; // -1..1
  right: number; // -1..1
  sprint: boolean;
  jumpJustPressed: boolean;
  jumpHeld: boolean;
}

/**
 * Steps player vertical physics, coyote time, jump buffering, variable jump height,
 * stamina exhaustion, and horizontal ground/air velocity.
 */
export function stepPlayerKinematics(
  state: PlayerKinematics,
  input: PlayerInputState,
  rawDt: number,
  maxFootY?: number,
  supportY = 0,
): { steppedX: number; steppedZ: number; jumped: boolean; landed: boolean; isSprinting: boolean } {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const wasGrounded = state.grounded;
  let jumped = false;

  // Input buffering & coyote timers (holding Space continuously queues jumps upon landing!)
  if (input.jumpJustPressed || (input.jumpHeld && state.grounded)) {
    state.jumpBufferTimer = PLAYER_CONSTANTS.jumpBufferTime;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  if (state.grounded) {
    state.coyoteTimer = PLAYER_CONSTANTS.coyoteTime;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  // Movement wish direction relative to camera yaw (yaw=0 faces -Z)
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  let wishX = -sinY * input.forward + cosY * input.right;
  let wishZ = -cosY * input.forward - sinY * input.right;
  const wishLen = Math.hypot(wishX, wishZ);
  const isMoving = wishLen > 0.01;
  if (wishLen > 1e-4) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  // Unlimited sprinting (stamina removed)
  const isSprinting = input.sprint && isMoving;
  state.stamina = 1;
  state.exhausted = false;

  const targetSpeed = isSprinting ? PLAYER_CONSTANTS.sprintSpeed : PLAYER_CONSTANTS.walkSpeed;
  const accel = state.grounded ? PLAYER_CONSTANTS.groundAccel : PLAYER_CONSTANTS.airAccel;

  if (isMoving) {
    state.vx += (wishX * targetSpeed - state.vx) * Math.min(1, accel * dt);
    state.vz += (wishZ * targetSpeed - state.vz) * Math.min(1, accel * dt);
  } else if (state.grounded) {
    const damp = Math.exp(-PLAYER_CONSTANTS.groundFriction * dt);
    state.vx *= damp;
    state.vz *= damp;
    if (Math.hypot(state.vx, state.vz) < 0.05) {
      state.vx = 0;
      state.vz = 0;
    }
  }

  // Execute buffered jump if within coyote window
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.vy = PLAYER_CONSTANTS.jumpVelocity;
    state.grounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    jumped = true;
  }

  // Longer floaty arc when holding Space, shorter hop when released early
  if (!input.jumpHeld && state.vy > 2.5) {
    state.vy *= 0.88;
  }

  // Allow walking off raised props (tables, desks, gurneys) smoothly
  if (state.grounded && state.y > supportY + 0.04) {
    state.grounded = false;
    state.vy = 0;
  }

  // Gravity, ceiling headroom clamp & surface landing (gentle extra lift while holding Space)
  if (!state.grounded) {
    const gScale = input.jumpHeld && state.vy > -1.0 ? PLAYER_CONSTANTS.holdJumpGravityScale : 1.0;
    state.vy -= PLAYER_CONSTANTS.gravity * gScale * dt;
    state.y += state.vy * dt;
    if (maxFootY !== undefined && state.y > maxFootY) {
      state.y = maxFootY;
      if (state.vy > 0) state.vy = 0;
    }
    if (state.y <= supportY) {
      state.y = supportY;
      state.vy = 0;
      state.grounded = true;
    }
  }

  const landed = !wasGrounded && state.grounded;
  return {
    steppedX: state.x + state.vx * dt,
    steppedZ: state.z + state.vz * dt,
    jumped,
    landed,
    isSprinting,
  };
}

export interface EnemyAIState {
  id: string;
  name: string;
  archetype: EnemyArchetype;
  speedMultiplier: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  mode: 'patrol' | 'alert' | 'chase' | 'stalk';
  seesPlayer: boolean;
  path: GridCoord[];
  repathTimer: number;
  alertBoost: number; // 0..1 acceleration buildup while chasing
  stuckTimer: number;
  lastDistToPlayer: number;
  bobPhase: number;
  windupTimer: number; // brief screech/telegraph when spotting player
  closeCallCooldown: number;
  spotCooldown?: number; // prevents spammy voice triggers when LoS flickers around corners
  timeSinceSeenSec?: number; // tracks seconds since last visual sighting or sound heard
  lastHeardX?: number;
  lastHeardZ?: number;
  patrolTargetX?: number;
  patrolTargetZ?: number;
  prevTickX?: number;
  prevTickZ?: number;
  avoidTiles?: number[];
  avoidTimer?: number;
}

export interface EnemyHearingContext {
  playerIsSprinting: boolean;
  micLoudness: number; // 0..1 normalized microphone input
  blindMode: boolean; // if true, monsters cannot see you and rely only on hearing!
  playerJumped?: boolean;
  playerLanded?: boolean;
  gunshotRange?: number; // > 0 when player fired a weapon this tick
}

export interface EnemyStepResult {
  caught: boolean;
  distance: number;
  triggeredSpotTelegraph: boolean;
  triggeredCloseCall: boolean;
  heardPlayer: boolean;
}

/**
 * Computes time-scaled difficulty ramp multiplier so early seconds feel fair and later waves escalate.
 */
export function computeDifficultyRamp(elapsedSeconds: number): number {
  const safe = Math.max(0, elapsedSeconds);
  // 0.82x during the first 10s -> 1.0x at 30s -> caps gently at 1.38x at 240s
  if (safe < 15) return 0.82 + (safe / 15) * 0.14;
  return Math.min(1.38, 0.96 + ((safe - 15) / 210) * 0.42);
}

export interface DifficultyFearProfile {
  loseSightSeconds: number;
  windupSec: number;
  lungeBoost: number;
  lungeWindowDuty: number;
  turnBlend: number;
  stalkerCreepScale: number;
  flankerLeadScale: number;
  hearRangeScale: number;
}

/**
 * Scales entity horror behaviors aggressively across difficulty tiers:
 * higher tiers snap into chase faster, keep memory longer, hear farther,
 * cut corners tighter, creep faster while watched, and trigger sudden lunge surges.
 */
export function getDifficultyFearProfile(difficulty: DifficultyLevel): DifficultyFearProfile {
  switch (difficulty) {
    case 'easy':
      return {
        loseSightSeconds: 3.8,
        windupSec: 0.34,
        lungeBoost: 1.0,
        lungeWindowDuty: 0,
        turnBlend: 6.8,
        stalkerCreepScale: 0.35,
        flankerLeadScale: 0.75,
        hearRangeScale: 0.85,
      };
    case 'hard':
      return {
        loseSightSeconds: 6.5,
        windupSec: 0.14,
        lungeBoost: 1.16,
        lungeWindowDuty: 0.28,
        turnBlend: 10.6,
        stalkerCreepScale: 0.56,
        flankerLeadScale: 1.28,
        hearRangeScale: 1.18,
      };
    case 'nightmare':
      return {
        loseSightSeconds: 8.2,
        windupSec: 0.06,
        lungeBoost: 1.24,
        lungeWindowDuty: 0.36,
        turnBlend: 12.8,
        stalkerCreepScale: 0.68,
        flankerLeadScale: 1.48,
        hearRangeScale: 1.32,
      };
    case 'blackout':
      return {
        loseSightSeconds: 9.2,
        windupSec: 0.05,
        lungeBoost: 1.28,
        lungeWindowDuty: 0.4,
        turnBlend: 13.5,
        stalkerCreepScale: 0.72,
        flankerLeadScale: 1.55,
        hearRangeScale: 1.42,
      };
    case 'normal':
    default:
      return {
        loseSightSeconds: PLAYER_CONSTANTS.loseSightSeconds,
        windupSec: 0.24,
        lungeBoost: 1.04,
        lungeWindowDuty: 0.15,
        turnBlend: 8.5,
        stalkerCreepScale: 0.42,
        flankerLeadScale: 1.0,
        hearRangeScale: 1.0,
      };
  }
}

/**
 * Computes target speed based on enemy archetype, distance, sightline, difficulty fear profile, and alert buildup.
 * - chaser: relentless acceleration when approaching and closing line-of-sight
 * - stalker: unnervingly fast when outside sightline or far, creeps faster when watched on harder tiers
 * - flanker: fast lateral interceptor aiming ahead of the player's velocity
 */
export function computeEnemyTargetSpeed(
  enemy: EnemyAIState,
  diff: DifficultyConfig,
  elapsedSeconds: number,
  distanceToPlayer: number,
  playerLookingAtEnemy: boolean,
): number {
  const ramp = computeDifficultyRamp(elapsedSeconds);
  const fear = getDifficultyFearProfile(diff.id);
  const base = diff.baseEnemySpeed * enemy.speedMultiplier * ramp;

  if (enemy.mode === 'patrol') {
    return base * 0.56;
  }

  // Approach acceleration increases tension as enemy gets closer
  const proximityFactor = Math.max(0, Math.min(1, 1 - distanceToPlayer / 30));
  const accelBoost = 1 + (diff.maxChaseAccel - 1) * (0.45 * enemy.alertBoost + 0.55 * proximityFactor);

  // Brief unpredictable lunge surge during close chase on harder modes
  let lungeMult = 1.0;
  if (fear.lungeWindowDuty > 0 && enemy.mode === 'chase' && distanceToPlayer < 22) {
    const phase = (elapsedSeconds * 0.55 + Math.abs(enemy.id.charCodeAt(0) * 0.17)) % 1;
    if (phase < fear.lungeWindowDuty) {
      lungeMult = fear.lungeBoost;
    }
  }

  if (enemy.archetype === 'stalker') {
    if (playerLookingAtEnemy && distanceToPlayer > 7 && distanceToPlayer < 22) {
      return base * fear.stalkerCreepScale; // creeps faster when watched on harder difficulties
    }
    return base * accelBoost * 1.12 * lungeMult;
  }

  if (enemy.archetype === 'flanker') {
    return base * accelBoost * 1.05 * lungeMult;
  }

  // chaser
  return base * accelBoost * lungeMult;
}

/**
 * Advances a single enemy AI entity using A* pathfinding around walls,
 * archetype-specific interception targets, sightline checks, and approach acceleration.
 */
export function stepEnemyAI(
  enemy: EnemyAIState,
  playerX: number,
  playerZ: number,
  playerVx: number,
  playerVz: number,
  playerYaw: number,
  grid: MapGridDefinition,
  diff: DifficultyConfig,
  elapsedSeconds: number,
  rawDt: number,
  hearing?: EnemyHearingContext,
): EnemyStepResult {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const dx = playerX - enemy.x;
  const dz = playerZ - enemy.z;
  const dist = Math.hypot(dx, dz);

  enemy.lastDistToPlayer = dist;
  enemy.closeCallCooldown = Math.max(0, enemy.closeCallCooldown - dt);
  enemy.spotCooldown = Math.max(0, (enemy.spotCooldown ?? 0) - dt);

  const catchRadius = 1.02;
  if (dist <= catchRadius) {
    return {
      caught: true,
      distance: dist,
      triggeredSpotTelegraph: false,
      triggeredCloseCall: false,
      heardPlayer: false,
    };
  }

  // Check if player is roughly looking at this enemy (dot product with forward vector)
  const forwardX = -Math.sin(playerYaw);
  const forwardZ = -Math.cos(playerYaw);
  const toEnemyX = -dx / Math.max(dist, 0.001);
  const toEnemyZ = -dz / Math.max(dist, 0.001);
  const playerLookingAtEnemy = forwardX * toEnemyX + forwardZ * toEnemyZ > 0.65;

  const blindMode = hearing?.blindMode ?? false;
  const playerIsSprinting = hearing?.playerIsSprinting ?? false;
  const micLoudness = hearing?.micLoudness ?? 0;

  const fear = getDifficultyFearProfile(diff.id);

  // Visual sight check (disabled completely in optional Blind Hearing Mode)
  const canSee = !blindMode && hasLineOfSight(grid, enemy.x, enemy.z, playerX, playerZ, diff.detectionRange);

  // Hearing check: monsters hear sprinting, loud mic voice, jumps, landings, and gunshots through walls
  const sprintHearRange = diff.detectionRange * PLAYER_CONSTANTS.sprintHearingRangeScale * fear.hearRangeScale;
  const heardSprint = playerIsSprinting && dist <= sprintHearRange;
  const micHearRange = micLoudness >= PLAYER_CONSTANTS.micHearThreshold ? (14 + micLoudness * 34) * fear.hearRangeScale : 0;
  const heardMic = micHearRange > 0 && dist <= micHearRange;
  const heardJump = Boolean(hearing?.playerJumped && dist <= PLAYER_CONSTANTS.jumpHearRange * fear.hearRangeScale);
  const heardLand = Boolean(hearing?.playerLanded && dist <= PLAYER_CONSTANTS.landHearRange * fear.hearRangeScale);
  const gunshotRange = hearing?.gunshotRange ?? 0;
  const heardShot = gunshotRange > 0 && dist <= gunshotRange * fear.hearRangeScale;
  const heardPlayer = heardSprint || heardMic || heardJump || heardLand || heardShot;

  let triggeredSpotTelegraph = false;

  if (canSee || heardPlayer) {
    if (!enemy.seesPlayer && (enemy.mode === 'patrol' || enemy.mode === 'alert') && (enemy.spotCooldown ?? 0) <= 0) {
      triggeredSpotTelegraph = true;
      enemy.spotCooldown = 2.6;
      enemy.windupTimer = fear.windupSec;
    }
    enemy.seesPlayer = canSee;
    enemy.timeSinceSeenSec = 0;
    enemy.lastHeardX = playerX;
    enemy.lastHeardZ = playerZ;
    enemy.mode = canSee && enemy.archetype === 'stalker' && playerLookingAtEnemy ? 'stalk' : 'chase';
    enemy.alertBoost = Math.min(1, enemy.alertBoost + dt * 0.45);
  } else {
    enemy.seesPlayer = false;
    const escapeDist = Math.max(diff.detectionRange * 1.15, PLAYER_CONSTANTS.blindEscapeDistance * fear.hearRangeScale);
    const stillEngagedInBlindChase =
      blindMode &&
      (enemy.mode === 'chase' || enemy.mode === 'stalk' || enemy.mode === 'alert') &&
      dist <= escapeDist;

    if (stillEngagedInBlindChase) {
      // In mic-only / blind mode, do NOT drop chase immediately when noise stops:
      // keep actively pursuing until the player gets far enough away to escape!
      enemy.mode = 'chase';
      enemy.timeSinceSeenSec = 0;
      enemy.lastHeardX = playerX;
      enemy.lastHeardZ = playerZ;
      enemy.alertBoost = Math.min(1, enemy.alertBoost + dt * 0.12);
    } else {
      enemy.timeSinceSeenSec = (enemy.timeSinceSeenSec ?? 0) + dt;
      // Lose the player after difficulty-scaled seconds of being out of sight and silent
      if (enemy.timeSinceSeenSec >= fear.loseSightSeconds) {
        if (enemy.mode !== 'patrol') {
          enemy.mode = 'patrol';
          enemy.alertBoost = 0;
          enemy.path = [];
          const pick = grid.enemySpawns[Math.floor((elapsedSeconds * 3 + enemy.x + enemy.z) * 7) % grid.enemySpawns.length];
          if (pick) {
            const pw = tileToWorld(grid, pick.col, pick.row);
            enemy.patrolTargetX = pw.x;
            enemy.patrolTargetZ = pw.z;
          }
        }
        enemy.alertBoost = Math.max(0, enemy.alertBoost - dt * 0.4);
      } else if (enemy.mode === 'chase' || enemy.mode === 'alert' || enemy.mode === 'stalk') {
        enemy.mode = 'alert';
        enemy.alertBoost = Math.max(0.1, enemy.alertBoost - dt * 0.14);
      } else {
        enemy.mode = 'patrol';
        enemy.alertBoost = 0;
      }
    }
  }

  // Determine navigation target based on mode (live chase, last heard point, or patrol wander)
  let targetX = enemy.lastHeardX ?? playerX;
  let targetZ = enemy.lastHeardZ ?? playerZ;

  if (enemy.mode === 'patrol') {
    if (enemy.patrolTargetX === undefined || enemy.patrolTargetZ === undefined ||
        Math.hypot(enemy.patrolTargetX - enemy.x, enemy.patrolTargetZ - enemy.z) < grid.meta.tileSize * 0.7) {
      const idx = Math.abs(Math.floor(enemy.x * 1.3 + enemy.z * 2.1 + elapsedSeconds * 0.7)) % grid.enemySpawns.length;
      const sp = grid.enemySpawns[idx];
      if (sp) {
        const wp = tileToWorld(grid, sp.col, sp.row);
        enemy.patrolTargetX = wp.x;
        enemy.patrolTargetZ = wp.z;
      } else {
        enemy.patrolTargetX = enemy.x;
        enemy.patrolTargetZ = enemy.z;
      }
      enemy.path = [];
    }
    targetX = enemy.patrolTargetX;
    targetZ = enemy.patrolTargetZ;
  } else if (canSee || heardPlayer) {
    targetX = playerX;
    targetZ = playerZ;
    if (enemy.archetype === 'flanker' && dist > 6) {
      const leadTime = Math.min(1.4, (dist / 10) * fear.flankerLeadScale);
      targetX = playerX + playerVx * leadTime;
      targetZ = playerZ + playerVz * leadTime;
    }
  }

  // Expire temporary avoided snag tiles after a short detour window
  if (enemy.avoidTimer !== undefined && enemy.avoidTimer > 0) {
    enemy.avoidTimer -= dt;
    if (enemy.avoidTimer <= 0) {
      enemy.avoidTimer = 0;
      enemy.avoidTiles = [];
    }
  }

  const targetSpeed = computeEnemyTargetSpeed(enemy, diff, elapsedSeconds, dist, playerLookingAtEnemy);
  if (enemy.windupTimer > 0) {
    enemy.windupTimer = Math.max(0, enemy.windupTimer - dt);
  }
  const effectiveSpeed = enemy.windupTimer > 0 ? targetSpeed * 0.3 : targetSpeed;

  // Detect if the entity got stuck against a wall or prop corner since the last tick
  let unstuckJustTriggered = false;
  if (enemy.prevTickX !== undefined && enemy.prevTickZ !== undefined && effectiveSpeed > 0.4) {
    const movedSinceLast = Math.hypot(enemy.x - enemy.prevTickX, enemy.z - enemy.prevTickZ);
    if (movedSinceLast < effectiveSpeed * dt * 0.25) {
      enemy.stuckTimer += dt;
    } else {
      enemy.stuckTimer = Math.max(0, enemy.stuckTimer - dt * 2.0);
    }
  }

  if (enemy.stuckTimer >= 0.45) {
    unstuckJustTriggered = true;
    enemy.stuckTimer = 0.08;
    const avoided = enemy.avoidTiles ? [...enemy.avoidTiles] : [];
    const curTile = worldToTile(grid, enemy.x, enemy.z);
    if (enemy.path.length > 0) {
      const blockedWp = enemy.path[0];
      const bKey = blockedWp.row * grid.width + blockedWp.col;
      if (blockedWp.col !== curTile.col || blockedWp.row !== curTile.row) {
        if (!avoided.includes(bKey)) avoided.push(bKey);
      }
      enemy.path.shift();
    } else {
      // Mark the tile straight ahead toward the target so A* routes around the snag
      const hdx = targetX - enemy.x;
      const hdz = targetZ - enemy.z;
      const hLen = Math.hypot(hdx, hdz);
      if (hLen > 0.2) {
        const aheadTile = worldToTile(
          grid,
          enemy.x + (hdx / hLen) * grid.meta.tileSize * 0.55,
          enemy.z + (hdz / hLen) * grid.meta.tileSize * 0.55,
        );
        const aKey = aheadTile.row * grid.width + aheadTile.col;
        if ((aheadTile.col !== curTile.col || aheadTile.row !== curTile.row) && !avoided.includes(aKey)) {
          avoided.push(aKey);
        }
      }
    }
    enemy.avoidTiles = avoided.slice(-6);
    enemy.avoidTimer = 3.2;
    enemy.repathTimer = 0;

    // If stuck while patrolling, jump to another reachable patrol waypoint
    if (enemy.mode === 'patrol' && grid.enemySpawns.length > 1) {
      const altIdx = Math.abs(Math.floor(elapsedSeconds * 13 + enemy.x * 7 + enemy.z * 5 + avoided.length)) % grid.enemySpawns.length;
      const sp = grid.enemySpawns[altIdx];
      if (sp) {
        const wp = tileToWorld(grid, sp.col, sp.row);
        enemy.patrolTargetX = wp.x;
        enemy.patrolTargetZ = wp.z;
        targetX = wp.x;
        targetZ = wp.z;
      }
    }
  }

  enemy.repathTimer -= dt;
  const shouldRepath = enemy.repathTimer <= 0 || enemy.path.length === 0;

  if (shouldRepath) {
    enemy.repathTimer = canSee && !unstuckJustTriggered ? 0.25 : enemy.mode === 'patrol' ? 0.85 : 0.42;
    const startTile = worldToTile(grid, enemy.x, enemy.z);
    const goalTile = worldToTile(grid, targetX, targetZ);
    const avoidSet = enemy.avoidTiles && enemy.avoidTiles.length > 0 ? new Set(enemy.avoidTiles) : undefined;
    let path = findGridPath(grid, startTile, goalTile, 1500, avoidSet);
    if (path.length === 0 && avoidSet && (startTile.col !== goalTile.col || startTile.row !== goalTile.row)) {
      // Fallback: if detours sealed every route, retry without avoidSet
      path = findGridPath(grid, startTile, goalTile, 1500);
      enemy.avoidTiles = [];
      enemy.avoidTimer = 0;
    }
    enemy.path = path;
  }

  // Follow direct sightline only when clear & not actively detoured around a snag, else follow A* waypoint
  let moveToX = targetX;
  let moveToZ = targetZ;
  const useWaypoint = (!canSee || (enemy.avoidTimer ?? 0) > 0) && enemy.path.length > 0;
  if (useWaypoint) {
    const wp = enemy.path[0];
    const worldWp = tileToWorld(grid, wp.col, wp.row);
    moveToX = worldWp.x;
    moveToZ = worldWp.z;
    if (Math.hypot(moveToX - enemy.x, moveToZ - enemy.z) < grid.meta.tileSize * 0.42) {
      enemy.path.shift();
      if (enemy.path.length > 0) {
        const nextWp = tileToWorld(grid, enemy.path[0].col, enemy.path[0].row);
        moveToX = nextWp.x;
        moveToZ = nextWp.z;
      }
    }
  }

  const mdx = moveToX - enemy.x;
  const mdz = moveToZ - enemy.z;
  const mlen = Math.hypot(mdx, mdz);

  if (mlen > 0.01) {
    let dirX = mdx / mlen;
    let dirZ = mdz / mlen;
    if (unstuckJustTriggered) {
      // Apply a perpendicular slide nudge so corner snags release immediately
      const side = (Math.floor(elapsedSeconds * 10 + (enemy.avoidTiles?.length ?? 0)) % 2 === 0 ? 1 : -1);
      const px = -dirZ * side;
      const pz = dirX * side;
      dirX = dirX * 0.35 + px * 0.94;
      dirZ = dirZ * 0.35 + pz * 0.94;
      const n = Math.hypot(dirX, dirZ) || 1;
      dirX /= n;
      dirZ /= n;
    }
    const desiredVx = dirX * effectiveSpeed;
    const desiredVz = dirZ * effectiveSpeed;
    const blend = unstuckJustTriggered ? 0.95 : Math.min(1, dt * fear.turnBlend);
    enemy.vx += (desiredVx - enemy.vx) * blend;
    enemy.vz += (desiredVz - enemy.vz) * blend;
  }

  enemy.prevTickX = enemy.x;
  enemy.prevTickZ = enemy.z;
  enemy.x += enemy.vx * dt;
  enemy.z += enemy.vz * dt;
  enemy.bobPhase += dt * (4 + Math.hypot(enemy.vx, enemy.vz) * 0.95);

  const triggeredCloseCall = dist < 4.5 && dist > catchRadius && enemy.closeCallCooldown <= 0;
  if (triggeredCloseCall) {
    enemy.closeCallCooldown = 4.0;
  }

  return {
    caught: false,
    distance: dist,
    triggeredSpotTelegraph,
    triggeredCloseCall,
    heardPlayer,
  };
}

/**
 * Formats seconds into MM:SS.d for horror HUD timers.
 */
export function formatSurvivalTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped - Math.floor(clamped)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

/**
 * Computes normalized horror danger intensity (0 = safe, 1 = imminent catch) from nearest enemy distance.
 */
export function computeDangerLevel(nearestDistance: number): number {
  if (!Number.isFinite(nearestDistance)) return 0;
  const start = 26;
  const lethal = 1.8;
  const norm = 1 - (nearestDistance - lethal) / (start - lethal);
  return Math.max(0, Math.min(1, norm));
}

/**
 * Puzzles pause gameplay ONLY on Easy and Normal.
 * On Nightmare and Blackout, monsters keep hunting in real time while you solve!
 */
export function shouldPauseDuringPuzzle(difficulty: DifficultyLevel): boolean {
  return difficulty === 'easy' || difficulty === 'normal';
}
