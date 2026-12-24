import type { BassBoostLevel, EnemySoundClip, FootstepSurface, WeaponId } from '../types/game';

/**
 * Clean Web Audio 3D Positional Horror Engine + Multi-Clip Random Custom Monster Voices.
 * Zero harsh sawtooth/square buzzing drones!
 * Features:
 *  - Master Bass Boost low-shelf EQ + DynamicsCompressor limiting (no digital clipping)
 *  - Procedural hallway convolution reverb tail for punchy realistic gunfire
 *  - Always-felt realistic lub-dub heartbeat that speeds up & gets louder as danger rises
 *  - Layered realistic player footsteps (heel thud + grit scuff) & landing impact
 *  - Per-enemy 3D HRTF positional footsteps synced to enemy movement speed
 *  - Per-enemy MULTIPLE uploaded audio clips spoken RANDOMLY while chasing through 3D HRTF space
 *  - Crisp pickup chimes, heavy door latch/creak opening swell, spot sting & jumpscare impact
 */

interface EnemyAudioNode {
  panner: PannerNode;
  lastClipIdx: number;
  clipCooldown: number;
  spotCooldown: number;
  stepTimer: number;
}

export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private outputGain: GainNode | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private roomConvolver: ConvolverNode | null = null;
  private roomSendGain: GainNode | null = null;
  private gritShaper: WaveShaperNode | null = null;
  private enemyNodes = new Map<string, EnemyAudioNode>();
  private decodedClipCache = new Map<string, AudioBuffer>();
  private decodingIds = new Set<string>();
  private initialized = false;
  private muted = false;
  private volume = 0.72;
  private bassBoost: BassBoostLevel = 'off';
  private heartbeatTimer = 0.6;
  private stepToggle = false;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Internal mix bus -> Bass Boost low-shelf -> DynamicsCompressor -> Output Volume -> Destination
      const master = ctx.createGain();
      master.gain.value = 1.0;

      const bassFilter = ctx.createBiquadFilter();
      bassFilter.type = 'lowshelf';
      bassFilter.frequency.value = 118;
      bassFilter.gain.value = this.bassBoostGainDb(this.bassBoost);

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -13;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.16;

      const output = ctx.createGain();
      output.gain.value = this.muted ? 0 : this.volume;

      master.connect(bassFilter);
      bassFilter.connect(compressor);
      compressor.connect(output);
      output.connect(ctx.destination);

      this.masterGain = master;
      this.bassFilter = bassFilter;
      this.compressor = compressor;
      this.outputGain = output;

      // Gentle saturation shaper for heavy firearm punch without digital harshness
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i / 127.5) - 1;
        curve[i] = Math.tanh(x * 1.65) / Math.tanh(1.65);
      }
      shaper.curve = curve;
      shaper.oversample = '2x';
      shaper.connect(master);
      this.gritShaper = shaper;

      // Procedural damped hallway impulse response for realistic weapon slapback & room tail
      const sampleRate = ctx.sampleRate;
      const irLen = Math.floor(sampleRate * 0.72);
      const irBuf = ctx.createBuffer(2, irLen, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const id = irBuf.getChannelData(ch);
        for (let i = 0; i < irLen; i++) {
          const t = i / irLen;
          const early = i === Math.floor(sampleRate * (0.018 + ch * 0.006)) ? 0.45 : 0;
          const slap = i === Math.floor(sampleRate * (0.085 + ch * 0.014)) ? 0.28 : 0;
          const env = Math.pow(1 - t, 3.1);
          id[i] = (Math.random() * 2 - 1) * env * 0.42 + early + slap;
        }
      }
      const convolver = ctx.createConvolver();
      convolver.buffer = irBuf;
      const roomSend = ctx.createGain();
      roomSend.gain.value = 0.26;
      roomSend.connect(convolver);
      convolver.connect(master);
      this.roomConvolver = convolver;
      this.roomSendGain = roomSend;

      const length = Math.floor(sampleRate * 1.5);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;

      // Smooth pink-filtered noise buffer (Paul Kellet approximation) for warm, non-harsh footsteps & blasts
      const pinkBuf = ctx.createBuffer(1, length, sampleRate);
      const pd = pinkBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = data[i];
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
      this.pinkNoiseBuffer = pinkBuf;

      this.initialized = true;
    } catch {
      // Ignore audio init errors in restricted browsers
    }
  }

  private bassBoostGainDb(level: BassBoostLevel): number {
    if (level === 'heavy') return 16;
    if (level === 'boost') return 10;
    return 0;
  }

  public setBassBoost(level: BassBoostLevel): void {
    this.bassBoost = level;
    if (this.bassFilter && this.ctx) {
      this.bassFilter.gain.setTargetAtTime(this.bassBoostGainDb(level), this.ctx.currentTime, 0.05);
    }
  }

  public setVolume(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.outputGain && this.ctx) {
      this.outputGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public setPaused(paused: boolean): void {
    if (!this.outputGain || !this.ctx) return;
    const target = paused || this.muted ? 0 : this.volume;
    this.outputGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
  }

  public playDoorUnlockOpen(): void {
    if (!this.ctx || !this.masterGain || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;

    // 1. Heavy deadbolt latch clunk
    const latchOsc = this.ctx.createOscillator();
    const latchG = this.ctx.createGain();
    latchOsc.type = 'triangle';
    latchOsc.frequency.setValueAtTime(195, now);
    latchOsc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    latchG.gain.setValueAtTime(0.45, now);
    latchG.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    latchOsc.connect(latchG);
    latchG.connect(this.masterGain);
    latchOsc.start(now);
    latchOsc.stop(now + 0.15);

    // 2. Subtle wooden hinge creak sweep
    const creak = this.ctx.createBufferSource();
    creak.buffer = this.pinkNoiseBuffer;
    const cbp = this.ctx.createBiquadFilter();
    cbp.type = 'bandpass';
    cbp.frequency.setValueAtTime(340, now + 0.12);
    cbp.frequency.exponentialRampToValueAtTime(620, now + 0.72);
    cbp.Q.value = 14;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, now + 0.1);
    cg.gain.linearRampToValueAtTime(0.18, now + 0.24);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    creak.connect(cbp);
    cbp.connect(cg);
    cg.connect(this.masterGain);
    creak.start(now + 0.1, 0.1, 0.82);

    // 3. Radiant doorway light swell
    const chord = [261.63, 392.0, 523.25];
    chord.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.18 + idx * 0.04);
      g.gain.setValueAtTime(0.001, now + 0.18 + idx * 0.04);
      g.gain.linearRampToValueAtTime(0.11, now + 0.52);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
      osc.connect(g);
      g.connect(this.masterGain!);
      if (this.roomSendGain) g.connect(this.roomSendGain);
      osc.start(now + 0.18 + idx * 0.04);
      osc.stop(now + 1.9);
    });
  }

  public async preloadClips(clips: EnemySoundClip[]): Promise<void> {
    if (!this.ctx) return;
    for (const clip of clips) {
      if (this.decodedClipCache.has(clip.id) || this.decodingIds.has(clip.id)) continue;
      this.decodingIds.add(clip.id);
      try {
        const res = await fetch(clip.dataUrl);
        const arrBuf = await res.arrayBuffer();
        const audioBuf = await this.ctx.decodeAudioData(arrBuf.slice(0));
        this.decodedClipCache.set(clip.id, audioBuf);
      } catch {
        // Skip undecodable audio clip safely
      } finally {
        this.decodingIds.delete(clip.id);
      }
    }
  }

  public updateListener(x: number, y: number, z: number, yaw: number): void {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const now = this.ctx.currentTime;

    if (listener.positionX) {
      listener.positionX.setTargetAtTime(x, now, 0.03);
      listener.positionY.setTargetAtTime(y, now, 0.03);
      listener.positionZ.setTargetAtTime(z, now, 0.03);
      listener.forwardX.setTargetAtTime(fx, now, 0.03);
      listener.forwardY.setTargetAtTime(0, now, 0.03);
      listener.forwardZ.setTargetAtTime(fz, now, 0.03);
      listener.upX.setTargetAtTime(0, now, 0.03);
      listener.upY.setTargetAtTime(1, now, 0.03);
      listener.upZ.setTargetAtTime(0, now, 0.03);
    }
  }

  private ensureEnemyNode(id: string, x: number, y: number, z: number): EnemyAudioNode | null {
    if (!this.ctx || !this.masterGain) return null;
    let node = this.enemyNodes.get(id);
    const now = this.ctx.currentTime;

    if (!node) {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 3.8;
      panner.maxDistance = 46;
      panner.rolloffFactor = 1.4;
      panner.connect(this.masterGain);

      node = {
        panner,
        lastClipIdx: -1,
        clipCooldown: 1.8 + Math.random() * 2.2,
        spotCooldown: 0,
        stepTimer: 0.2 + Math.random() * 0.25,
      };
      this.enemyNodes.set(id, node);
    }

    if (node.panner.positionX) {
      node.panner.positionX.setTargetAtTime(x, now, 0.04);
      node.panner.positionY.setTargetAtTime(y, now, 0.04);
      node.panner.positionZ.setTargetAtTime(z, now, 0.04);
    }
    return node;
  }

  /**
   * Immediately plays one of the entity's uploaded sound clips in 3D HRTF space
   * the moment it acquires line-of-sight on the player. Falls back to the
   * subtle spot sting only if no uploaded clips exist or while decoding.
   */
  public playEnemySpotSound(
    id: string,
    x: number,
    y: number,
    z: number,
    clips?: EnemySoundClip[],
    pitch = 1.0,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const node = this.ensureEnemyNode(id, x, y, z);
    if (!node) return;
    if (node.spotCooldown > 0) return;

    if (clips && clips.length > 0) {
      const nextIdx = this.pickRandomClipIndex(clips.length, node.lastClipIdx);
      node.lastClipIdx = nextIdx;
      const chosen = clips[nextIdx];
      const decoded = this.decodedClipCache.get(chosen.id);
      if (decoded) {
        this.playSpatialClip(decoded, node.panner, pitch, 1.0);
        node.spotCooldown = 2.6;
        node.clipCooldown = Math.max(node.clipCooldown, decoded.duration + 1.8);
        return;
      }
      // Kick off decode so subsequent sightings speak immediately
      void this.preloadClips(clips);
    }

    node.spotCooldown = 2.2;
    this.playSpotSting(pitch);
  }

  public syncEnemySound(
    id: string,
    x: number,
    y: number,
    z: number,
    pitch = 1.0,
    activeIntensity = 0.7,
    dt = 0.016,
    clips?: EnemySoundClip[],
    intervalSec = 4.5,
    enemySpeed = 5.0,
    isChasing = false,
  ): void {
    const node = this.ensureEnemyNode(id, x, y, z);
    if (!node) return;

    node.spotCooldown = Math.max(0, node.spotCooldown - dt);

    // 3D positional monster footsteps instead of continuous buzzing oscillators
    if (activeIntensity > 0.08 && enemySpeed > 0.8) {
      node.stepTimer -= dt;
      if (node.stepTimer <= 0) {
        const pace = Math.max(0.24, Math.min(0.62, 2.55 / Math.max(2.5, enemySpeed)));
        node.stepTimer = pace * (0.92 + Math.random() * 0.16);
        this.playSpatialFootstep(node.panner, activeIntensity, pitch);
      }
    }

    // Trigger random custom audio clip: rare while patrolling, frequent while chasing
    const hasCustomClips = Boolean(clips && clips.length > 0);
    if (hasCustomClips && clips && activeIntensity > 0.08) {
      const safeInterval = Math.max(1.8, intervalSec);
      // When switching into chase, trim any long leftover patrol silence so the voice ramps up promptly
      if (isChasing && node.clipCooldown > safeInterval * 1.1) {
        node.clipCooldown = Math.min(node.clipCooldown, 0.75 + Math.random() * 0.65);
      }
      node.clipCooldown -= dt;
      if (node.clipCooldown <= 0) {
        const nextIdx = this.pickRandomClipIndex(clips.length, node.lastClipIdx);
        node.lastClipIdx = nextIdx;
        const chosen = clips[nextIdx];
        const decoded = this.decodedClipCache.get(chosen.id);
        if (decoded) {
          this.playSpatialClip(decoded, node.panner, pitch, isChasing ? 0.95 : 0.72);
          if (isChasing) {
            node.clipCooldown = decoded.duration * 0.65 + safeInterval * (0.48 + Math.random() * 0.42);
          } else {
            node.clipCooldown = decoded.duration + Math.max(4.5, safeInterval) * (2.25 + Math.random() * 1.6);
          }
        } else {
          void this.preloadClips(clips);
          node.clipCooldown = 1.5;
        }
      }
    }
  }

  private playSpatialFootstep(panner: PannerNode, intensity: number, pitch: number): void {
    if (!this.ctx) return;
    const buf = this.pinkNoiseBuffer ?? this.noiseBuffer;
    if (!buf) return;
    const now = this.ctx.currentTime;

    // Warm cushioned low thud with soft attack (no clicky transient)
    const thudOsc = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thudOsc.type = 'sine';
    const baseFreq = (68 + Math.random() * 10) * Math.max(0.75, Math.min(1.22, pitch));
    thudOsc.frequency.setValueAtTime(baseFreq, now);
    thudOsc.frequency.exponentialRampToValueAtTime(28, now + 0.16);
    const vol = Math.min(0.42, 0.14 + intensity * 0.25);
    thudGain.gain.setValueAtTime(0.0008, now);
    thudGain.gain.linearRampToValueAtTime(vol, now + 0.022);
    thudGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
    thudOsc.connect(thudGain);
    thudGain.connect(panner);
    thudOsc.start(now);
    thudOsc.stop(now + 0.2);

    // Soft rolling pink-noise stride brush
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460 + Math.random() * 120;
    filter.Q.value = 0.7;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0008, now);
    nGain.gain.linearRampToValueAtTime(vol * 0.42, now + 0.026);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(panner);
    noise.start(now, Math.random() * 0.6, 0.18);
  }

  private pickRandomClipIndex(count: number, lastIdx: number): number {
    if (count <= 1) return 0;
    let idx = Math.floor(Math.random() * count);
    if (idx === lastIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (count - 1))) % count;
    }
    return idx;
  }

  private playSpatialClip(buffer: AudioBuffer, panner: PannerNode, pitch: number, gainLevel: number): void {
    if (!this.ctx) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = Math.max(0.6, Math.min(1.6, pitch));
      const clipGain = this.ctx.createGain();
      clipGain.gain.value = gainLevel;
      src.connect(clipGain);
      clipGain.connect(panner);
      src.start();
    } catch {
      // ignore playback failure
    }
  }

  public removeEnemySound(id: string): void {
    const node = this.enemyNodes.get(id);
    if (!node) return;
    try {
      node.panner.disconnect();
    } catch {
      // ignore
    }
    this.enemyNodes.delete(id);
  }

  public clearEnemySounds(): void {
    for (const id of Array.from(this.enemyNodes.keys())) {
      this.removeEnemySound(id);
    }
  }

  /**
   * Realistic dynamic heartbeat:
   * - Calm distant pulse: low warm ~62Hz thump every ~1.25s
   * - Monster closing in: pitch climbs clearly higher (62Hz -> 122Hz+),
   *   multi-harmonic chest resonance warms up, tempo races to ~0.26s, and volume swells strongly.
   */
  public tickDangerEffects(dangerLevel: number, dt: number): void {
    if (!this.ctx || !this.masterGain) return;
    const d = Math.max(0, Math.min(1, dangerLevel));

    // Exponentially tighter pacing so close chases feel frantic
    const beatInterval = Math.max(0.26, 1.24 - Math.pow(d, 0.85) * 0.98);
    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer <= 0) {
      this.heartbeatTimer = beatInterval;
      const strength = 0.2 + Math.pow(d, 0.9) * 0.65;
      this.playHeartbeat(strength, d);
    }
  }

  private playHeartbeat(strength: number, dangerLevel: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    // Opens filter higher as danger climbs so the beat sounds crisper and higher in the chest
    lowpass.frequency.value = 128 + dangerLevel * 185;
    lowpass.Q.value = 2.2 + dangerLevel * 1.4;
    lowpass.connect(this.masterGain);

    const triggerThump = (offset: number, startFreq: number, endFreq: number, vol: number, dur: number) => {
      const t0 = now + offset;
      // Primary chest cavity fundamental
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur + 0.045);
      osc.connect(gain);
      gain.connect(lowpass);
      osc.start(t0);
      osc.stop(t0 + dur + 0.06);

      // Warm upper chest harmonic (makes heartbeat feel fuller & noticeably higher as danger rises)
      const hOsc = this.ctx!.createOscillator();
      const hGain = this.ctx!.createGain();
      hOsc.type = 'triangle';
      hOsc.frequency.setValueAtTime(startFreq * 1.92, t0);
      hOsc.frequency.exponentialRampToValueAtTime(endFreq * 1.65, t0 + dur * 0.72);
      hGain.gain.setValueAtTime(0.001, t0);
      hGain.gain.linearRampToValueAtTime(vol * (0.14 + dangerLevel * 0.28), t0 + 0.01);
      hGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur * 0.75);
      hOsc.connect(hGain);
      hGain.connect(lowpass);
      hOsc.start(t0);
      hOsc.stop(t0 + dur + 0.02);
    };

    const pitchClimb = dangerLevel * 44; // +44Hz rise right when monster is on top of you!
    const dubGap = Math.max(0.095, 0.19 - dangerLevel * 0.085);
    // "LUB"
    triggerThump(0, 74 + pitchClimb, 36 + pitchClimb * 0.42, strength, 0.145);
    // "DUB"
    triggerThump(dubGap, 62 + pitchClimb * 0.92, 31 + pitchClimb * 0.38, strength * 0.78, 0.12);
  }

  public playFootstep(sprinting: boolean, heavyLanding = false, surface: FootstepSurface = 'concrete'): void {
    if (!this.ctx || !this.masterGain) return;
    const buf = this.pinkNoiseBuffer ?? this.noiseBuffer;
    if (!buf) return;
    const now = this.ctx.currentTime;
    this.stepToggle = !this.stepToggle;
    const lrPitch = this.stepToggle ? 1.025 : 0.965;
    const panVal = this.stepToggle ? 0.12 : -0.12;

    // Gentle L/R stereo bus so steps feel grounded and natural without harshness
    let bus: AudioNode = this.masterGain;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const stereo = this.ctx.createStereoPanner();
      stereo.pan.value = heavyLanding ? 0 : panVal;
      stereo.connect(this.masterGain);
      bus = stereo;
    }

    // Warm acoustic profiles matched to floor surface
    const profiles: Record<
      FootstepSurface,
      { heelFreq: number; brushFreq: number; brushQ: number; toeDelay: number; toeScale: number; wet: boolean; dur: number }
    > = {
      carpet: { heelFreq: 64, brushFreq: 340, brushQ: 0.7, toeDelay: 0.072, toeScale: 0.52, wet: false, dur: 0.14 },
      water_tile: { heelFreq: 96, brushFreq: 920, brushQ: 1.05, toeDelay: 0.064, toeScale: 0.6, wet: true, dur: 0.18 },
      marble: { heelFreq: 118, brushFreq: 1120, brushQ: 1.45, toeDelay: 0.06, toeScale: 0.58, wet: false, dur: 0.125 },
      wood: { heelFreq: 102, brushFreq: 620, brushQ: 1.25, toeDelay: 0.068, toeScale: 0.56, wet: false, dur: 0.135 },
      concrete: { heelFreq: 86, brushFreq: 560, brushQ: 0.95, toeDelay: 0.065, toeScale: 0.54, wet: false, dur: 0.13 },
    };
    const p = profiles[surface] ?? profiles.concrete;

    const triggerSoftStrike = (delay: number, gainScale: number, freqMult: number) => {
      const t0 = now + delay;
      const attack = heavyLanding ? 0.016 : 0.022;
      const decay = heavyLanding ? p.dur * 1.35 : p.dur;

      // Soft warm cushion heel thud
      const thud = this.ctx!.createOscillator();
      const thudGain = this.ctx!.createGain();
      thud.type = 'sine';
      const f0 = p.heelFreq * (heavyLanding ? 1.15 : sprinting ? 1.08 : 1.0) * lrPitch * freqMult;
      thud.frequency.setValueAtTime(f0, t0);
      thud.frequency.exponentialRampToValueAtTime(30, t0 + decay);
      const thudVol = (heavyLanding ? 0.28 : sprinting ? 0.175 : 0.115) * gainScale;
      thudGain.gain.setValueAtTime(0.0008, t0);
      thudGain.gain.linearRampToValueAtTime(thudVol, t0 + attack);
      thudGain.gain.exponentialRampToValueAtTime(0.0008, t0 + decay + 0.02);
      thud.connect(thudGain);
      thudGain.connect(bus);
      thud.start(t0);
      thud.stop(t0 + decay + 0.04);

      // Silky pink-noise sole brush (low-Q bandpass rolled gently)
      const src = this.ctx!.createBufferSource();
      src.buffer = buf;
      const lp = this.ctx!.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = Math.min(2200, p.brushFreq * 2.1);
      const bp = this.ctx!.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = p.brushFreq * (0.94 + Math.random() * 0.12) * lrPitch * freqMult;
      bp.Q.value = p.brushQ;
      const nGain = this.ctx!.createGain();
      const brushVol = (heavyLanding ? 0.3 : sprinting ? 0.22 : 0.145) * gainScale;
      nGain.gain.setValueAtTime(0.0008, t0);
      nGain.gain.linearRampToValueAtTime(brushVol, t0 + attack + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.0008, t0 + decay + 0.015);
      src.connect(lp);
      lp.connect(bp);
      bp.connect(nGain);
      nGain.connect(bus);
      src.start(t0, Math.random() * 0.7, decay + 0.03);
    };

    // Smooth heel strike + gentle toe roll-off
    triggerSoftStrike(0, 1.0, 1.0);
    triggerSoftStrike(heavyLanding ? 0.048 : p.toeDelay, p.toeScale, 1.12);

    // Gentle shallow water ripple on Poolrooms tiles
    if (p.wet) {
      const ripple = this.ctx.createBufferSource();
      ripple.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1480 + Math.random() * 320;
      bp.Q.value = 1.4;
      const rg = this.ctx.createGain();
      rg.gain.setValueAtTime(0.0008, now + 0.02);
      rg.gain.linearRampToValueAtTime(sprinting ? 0.11 : 0.065, now + 0.055);
      rg.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
      ripple.connect(bp);
      bp.connect(rg);
      rg.connect(bus);
      ripple.start(now + 0.02, Math.random() * 0.5, 0.27);
    }
  }

  public playJump(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.11);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playKeyPickup(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [587.3, 880, 1174.6];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.001, now + i * 0.06);
      gain.gain.linearRampToValueAtTime(0.18, now + i * 0.06 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.28);
    });
  }

  public playBreakerFlip(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Heavy metallic clunk + rising capacitor power-up chime
    const clunk = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    clunk.type = 'square';
    clunk.frequency.setValueAtTime(160, now);
    clunk.frequency.exponentialRampToValueAtTime(52, now + 0.08);
    cg.gain.setValueAtTime(0.22, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    clunk.connect(cg);
    cg.connect(this.masterGain);
    clunk.start(now);
    clunk.stop(now + 0.1);

    const surge = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    surge.type = 'sine';
    surge.frequency.setValueAtTime(220, now + 0.04);
    surge.frequency.exponentialRampToValueAtTime(660, now + 0.36);
    sg.gain.setValueAtTime(0.001, now + 0.04);
    sg.gain.linearRampToValueAtTime(0.16, now + 0.12);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    surge.connect(sg);
    sg.connect(this.masterGain);
    surge.start(now + 0.04);
    surge.stop(now + 0.45);
  }

  public playPuzzleTick(pitch = 1.0): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440 * pitch, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playPuzzleSolved(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.001, now + i * 0.06);
      gain.gain.linearRampToValueAtTime(0.17, now + i * 0.06 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.4);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.42);
    });
  }

  public playTapePickup(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.001, now + i * 0.055);
      gain.gain.linearRampToValueAtTime(0.16, now + i * 0.055 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.32);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.35);
    });
  }

  public playDoorUnlock(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freqs = [293.6, 369.9, 440, 587.3];
    freqs.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.001, now + i * 0.07);
      gain.gain.linearRampToValueAtTime(0.22, now + i * 0.07 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.65);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.7);
    });
  }

  public playSpotSting(pitch = 1): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(110 * pitch, now + 0.26);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playJumpscare(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    noise.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 1.0);

    for (const freq of [145, 311, 587, 932]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.85);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.95);
    }
  }

  // ---- TACTICAL SHOOTER AUDIO SUITE ----

  public playFlashlightClick(on: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 1650 : 1080, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 2200 : 720, now + 0.025);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  public playWeaponShot(weaponId: WeaponId, silenced = false): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const randPitch = 0.94 + Math.random() * 0.12;
    const dryDest = this.gritShaper ?? this.masterGain;
    const roomSend = this.roomSendGain;

    const sendNoiseBurst = (
      offset: number,
      dur: number,
      filterType: BiquadFilterType,
      fStart: number,
      fEnd: number,
      q: number,
      peak: number,
      usePink = false,
      reverbAmt = 0.25,
    ) => {
      const t = now + offset;
      const src = ctx.createBufferSource();
      src.buffer = usePink && this.pinkNoiseBuffer ? this.pinkNoiseBuffer : this.noiseBuffer!;
      const flt = ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(fStart * randPitch, t);
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t + dur);
      flt.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(dryDest);
      if (roomSend && reverbAmt > 0) {
        const rg = ctx.createGain();
        rg.gain.value = reverbAmt;
        g.connect(rg);
        rg.connect(roomSend);
      }
      src.start(t, Math.random() * 0.45, dur + 0.03);
    };

    const sendBodyPunch = (
      offset: number,
      type: OscillatorType,
      fStart: number,
      fEnd: number,
      dur: number,
      peak: number,
      lpFreq?: number,
    ) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(fStart * randPitch, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(18, fEnd), t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(peak, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.02);
      if (lpFreq) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(lpFreq, t);
        lp.frequency.exponentialRampToValueAtTime(Math.max(90, lpFreq * 0.25), t + dur);
        osc.connect(lp);
        lp.connect(g);
      } else {
        osc.connect(g);
      }
      g.connect(dryDest);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    };

    const triggerMechanicalClick = (offset: number, freq: number, dur: number, vol: number, q = 3.6) => {
      const t = now + offset;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * randPitch;
      bp.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(t, Math.random() * 0.5, dur + 0.02);
    };

    const triggerCasingClink = (offset: number, pitchBase: number, vol = 0.055) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitchBase * (0.94 + Math.random() * 0.12), t);
      osc.frequency.exponentialRampToValueAtTime(pitchBase * 0.82, t + 0.048);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.065);
    };

    if (silenced && (weaponId === 'pistol' || weaponId === 'smg' || weaponId === 'rifle' || weaponId === 'sniper')) {
      // Muffled tactical suppressor: short pneumatic "thwip/pffft" + soft low tap + bolt click (no hallway reverb!)
      const isHeavy = weaponId === 'sniper';
      const isRifle = weaponId === 'rifle';
      const puffPeak = isHeavy ? 0.34 : isRifle ? 0.28 : 0.22;
      const puffDur = isHeavy ? 0.095 : isRifle ? 0.068 : 0.052;
      sendNoiseBurst(0, puffDur, 'bandpass', isHeavy ? 1450 : 2100, isHeavy ? 420 : 680, 2.2, puffPeak, true, 0);
      sendNoiseBurst(0, puffDur * 0.65, 'highpass', 3200, 1900, 1.4, puffPeak * 0.45, false, 0);
      sendBodyPunch(0, 'sine', isHeavy ? 135 : 175, isHeavy ? 44 : 62, isHeavy ? 0.095 : 0.055, isHeavy ? 0.36 : 0.24, 380);
      triggerMechanicalClick(isHeavy ? 0.055 : 0.028, 3400, 0.022, 0.14, 5.5);
      if (isHeavy) {
        triggerMechanicalClick(0.42, 2600, 0.04, 0.18, 5.2);
        triggerMechanicalClick(0.56, 1460, 0.065, 0.2, 3.8);
        triggerMechanicalClick(0.76, 2950, 0.045, 0.2, 4.8);
      } else {
        triggerCasingClink(0.28, 4200, 0.022);
      }
      return;
    }

    if (weaponId === 'pistol') {
      // Tactical 9mm: crisp supersonic crack, warm tight low-mid thump, slide snap, double brass bounce
      sendNoiseBurst(0, 0.032, 'highpass', 2400, 1400, 0.8, 0.5, false, 0.25);
      sendNoiseBurst(0, 0.14, 'bandpass', 1750, 420, 0.75, 0.58, true, 0.42);
      sendBodyPunch(0, 'triangle', 250, 58, 0.095, 0.52, 620);
      sendBodyPunch(0, 'sine', 120, 42, 0.085, 0.42);
      triggerMechanicalClick(0.048, 3100, 0.028, 0.13, 5.2);
      triggerCasingClink(0.32, 4350, 0.042);
      triggerCasingClink(0.41, 4120, 0.024);
    } else if (weaponId === 'revolver') {
      // .44 Magnum: roaring chest cannon, ringing cylinder steel, hallway reverb tail
      sendNoiseBurst(0, 0.042, 'highpass', 2800, 1100, 0.7, 0.68, false, 0.45);
      sendNoiseBurst(0, 0.46, 'lowpass', 2900, 210, 0.7, 0.85, true, 0.68);
      sendBodyPunch(0, 'sawtooth', 165, 29, 0.29, 0.55, 760);
      sendBodyPunch(0, 'sine', 128, 26, 0.34, 0.68);
      triggerCasingClink(0.015, 1820, 0.11);
      triggerMechanicalClick(0.24, 2480, 0.052, 0.16, 5.5);
    } else if (weaponId === 'shotgun') {
      // M870 12ga Trench: massive low-end boom, tearing scatter blast, crisp dual-stroke rack, hollow hull bounce
      sendNoiseBurst(0, 0.048, 'highpass', 2200, 820, 0.6, 0.78, false, 0.55);
      sendNoiseBurst(0, 0.5, 'lowpass', 3800, 220, 0.65, 0.96, true, 0.78);
      sendBodyPunch(0, 'sine', 142, 22, 0.36, 0.9);
      sendBodyPunch(0, 'sawtooth', 112, 34, 0.22, 0.42, 420);
      // Iconic KA-CHIK pump cycle
      triggerMechanicalClick(0.29, 1180, 0.068, 0.26, 3.0);
      triggerMechanicalClick(0.32, 2450, 0.048, 0.18, 4.4);
      triggerMechanicalClick(0.45, 1820, 0.068, 0.28, 3.4);
      triggerMechanicalClick(0.48, 3200, 0.04, 0.16, 5.0);
      triggerCasingClink(0.64, 1120, 0.055);
      triggerCasingClink(0.75, 980, 0.032);
    } else if (weaponId === 'sniper') {
      // AWP .338: thunderclap crack, sub drop, deep cavernous slap, 3-step machined bolt cycle
      sendNoiseBurst(0, 0.055, 'highpass', 3200, 950, 0.6, 0.82, false, 0.65);
      sendNoiseBurst(0, 0.86, 'lowpass', 4800, 190, 0.7, 0.98, false, 0.9);
      sendBodyPunch(0, 'sine', 132, 19, 0.55, 0.96);
      sendBodyPunch(0, 'sawtooth', 190, 38, 0.28, 0.48, 650);
      // 3-step bolt cycle: unlock lift -> pull back/eject -> push forward/lock
      triggerMechanicalClick(0.42, 2600, 0.045, 0.23, 5.2);
      triggerMechanicalClick(0.56, 1460, 0.08, 0.26, 3.8);
      triggerCasingClink(0.68, 3250, 0.052);
      triggerMechanicalClick(0.76, 2950, 0.052, 0.27, 4.8);
    } else if (weaponId === 'rifle') {
      // M4A1 5.56: aggressive supersonic bark, tight gas thump, buffer-tube twang, quick brass ring
      sendNoiseBurst(0, 0.028, 'highpass', 2800, 1600, 0.75, 0.6, false, 0.34);
      sendNoiseBurst(0, 0.19, 'bandpass', 1900, 380, 0.65, 0.72, false, 0.52);
      sendBodyPunch(0, 'sawtooth', 260, 52, 0.115, 0.44, 780);
      sendBodyPunch(0, 'sine', 155, 42, 0.12, 0.52);
      triggerCasingClink(0.036, 980, 0.045);
      triggerCasingClink(0.27, 3780, 0.036);
    } else if (weaponId === 'lmg') {
      // M249 SAW: weighty hollow gas-piston slam, rich midrange roar, metal belt clink
      sendNoiseBurst(0, 0.036, 'highpass', 2100, 900, 0.7, 0.58, false, 0.38);
      sendNoiseBurst(0, 0.23, 'lowpass', 2400, 290, 0.7, 0.8, true, 0.55);
      sendBodyPunch(0, 'square', 168, 36, 0.145, 0.42, 390);
      sendBodyPunch(0, 'sine', 132, 30, 0.16, 0.62);
      triggerMechanicalClick(0.032, 3300, 0.026, 0.16, 5.2);
      triggerCasingClink(0.22, 3150, 0.03);
    } else {
      // MPX SMG: tight rapid suppressed-edge crack + snappy bolt tick
      sendNoiseBurst(0, 0.022, 'highpass', 2600, 1800, 0.8, 0.44, false, 0.22);
      sendNoiseBurst(0, 0.09, 'bandpass', 2100, 620, 0.9, 0.48, false, 0.3);
      sendBodyPunch(0, 'triangle', 320, 88, 0.056, 0.36, 720);
      sendBodyPunch(0, 'sine', 150, 58, 0.05, 0.3);
      triggerMechanicalClick(0.026, 3950, 0.02, 0.12, 6.2);
    }
  }

  public playDryFire(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.024);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.036);

    const tick = this.ctx.createBufferSource();
    tick.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3400;
    bp.Q.value = 5.0;
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.14, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    tick.connect(bp);
    bp.connect(tg);
    tg.connect(this.masterGain);
    tick.start(now, Math.random() * 0.4, 0.03);
  }

  public playReloadSound(durationSec = 1.2): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const click = (offset: number, freq: number, q: number, vol: number, dur = 0.06) => {
      const t = now + offset;
      const src = this.ctx!.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const bp = this.ctx!.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      bp.Q.value = q;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(t, Math.random() * 0.5, dur + 0.02);
    };
    const thump = (offset: number, f: number, vol: number) => {
      const t = now + offset;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.42, t + 0.055);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.075);
    };
    // Mag release -> slide out -> firm mag seat -> bolt/slide rack
    click(0.06, 2100, 4.0, 0.18, 0.04);
    click(0.14, 780, 2.2, 0.22, 0.075);
    thump(durationSec * 0.5, 220, 0.2);
    click(durationSec * 0.51, 1520, 3.2, 0.28, 0.065);
    click(durationSec * 0.8, 1950, 3.4, 0.24, 0.055);
    click(durationSec * 0.87, 3050, 4.6, 0.3, 0.05);
  }

  public playWeaponSwap(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.exponentialRampToValueAtTime(2200, now + 0.08);
    bp.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.1);
  }

  public playBulletRicochet(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const start = 1900 + Math.random() * 900;
    osc.frequency.setValueAtTime(start, now);
    osc.frequency.exponentialRampToValueAtTime(start * 0.42, now + 0.09);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playHitMarker(isHeadshot = false): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const ping = (offset: number, freq: number, vol: number) => {
      const t = now + offset;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.045);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.06);
    };
    if (isHeadshot) {
      ping(0, 1780, 0.24);
      ping(0.032, 2480, 0.28);
    } else {
      ping(0, 1320, 0.19);
    }
  }

  public playEnemyKill(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Satisfying low crunch + bright metallic kill confirm chime
    const boom = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(140, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    bg.gain.setValueAtTime(0.35, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    boom.connect(bg);
    bg.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.26);

    [880, 1318.5].forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      g.gain.setValueAtTime(0.2, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.26);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.28);
    });
  }

  public playAmmoPickup(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [520, 740].forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + i * 0.05);
      g.gain.setValueAtTime(0.08, now + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.09);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.1);
    });
  }

  public playSilencerPickup(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Crisp metallic thread chime
    [680, 1020, 1360].forEach((f, i) => {
      const t = now + i * 0.045;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.06, t + 0.075);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public playSilencerToggle(attached: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const freqs = attached ? [1100, 1650] : [1500, 920];
    freqs.forEach((f, i) => {
      const t = now + i * 0.042;
      const src = this.ctx!.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const bp = this.ctx!.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = 4.6;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(t, Math.random() * 0.4, 0.05);
    });
  }

  public playSilencerBreak(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Metallic shatter crack + escaping hiss + descending rattle
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.24);
    bp.Q.value = 2.0;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.42, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    crack.connect(bp);
    bp.connect(cg);
    cg.connect(this.masterGain);
    crack.start(now, Math.random() * 0.3, 0.32);

    [980, 660, 410].forEach((f, i) => {
      const t = now + i * 0.055;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.09);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public dispose(): void {
    this.clearEnemySounds();
    this.decodedClipCache.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
