type Direction = { x: number; z: number };
export type PassingTrain = Direction & { speed: number };
type Shelter = 'outside' | 'carriage' | 'hall' | 'tunnel';
type Layer = { level: number; rate: number; pan: number; cutoff: number };
export type PassingMix = { wheels: Layer; motor: Layer };

const walls = {
  outside: { level: 1, cutoff: 6200 },
  carriage: { level: 0.68, cutoff: 1050 },
  hall: { level: 0.36, cutoff: 550 },
  tunnel: { level: 0.46, cutoff: 290 }
};

// Coordinates are relative to the listener. Motion along +Z is measured
// against the track for wheel speed and against the listener for Doppler.
export function passingMix(dx: number, dy: number, dz: number, right: Direction,
  speed: number, listenerSpeed: number, shelter: Shelter): PassingMix {
  const wall = walls[shelter];
  const rolling = Math.min(1, speed / 19);
  function source(offset: number) {
    const z = dz + offset;
    const distance = Math.max(2, Math.hypot(dx, dy, z));
    // Fade to silence before the distant consist is recycled or skipped.
    const range = Math.max(0, 1 - (distance / 120) ** 2);
    const gain = range * range / (1 + (distance / 15) ** 2);
    const radial = (speed + listenerSpeed) * z / distance;
    return {
      gain,
      pan: 0.87 * (dx * right.x + z * right.z) / distance,
      pitch: 343 / (343 + radial)
    };
  }
  // The locomotive leads at +38.5 m. Spread the rolling noise over the
  // bogies, so it follows the carriages after the engine has passed.
  const engine = source(38.5);
  let power = 0, pan = 0, pitch = 0;
  for (const offset of [-26.5, -13.5, -6.5, 6.5, 13.5, 26.5, 34, 43]) {
    const wheel = source(offset);
    const weight = wheel.gain ** 2;
    power += weight;
    pan += weight * wheel.pan;
    pitch += weight * wheel.pitch;
  }
  const proximity = Math.min(1, Math.sqrt(power / 2.3));
  return {
    wheels: {
      level: wall.level * proximity * Math.sqrt(rolling) * 1.05,
      rate: (0.47 + 0.79 * rolling) * (power ? pitch / power : 1),
      pan: power ? pan / power : 0,
      cutoff: Math.min(wall.cutoff, 680 + 5200 * proximity)
    },
    motor: {
      level: wall.level * engine.gain * (0.31 + 0.74 * rolling),
      rate: (1.18 + 0.48 * rolling) * engine.pitch,
      pan: engine.pan,
      cutoff: Math.min(wall.cutoff, 210 + 220 * rolling)
    }
  };
}

// Independent playheads reuse the decoded recordings without phase-locking
// to our own wheels. Both share the game's suspendable audio clock.
export class PassingAudio {
  private previous: Layer | null = null;
  private source: AudioBufferSourceNode;
  private filter: BiquadFilterNode;
  private gain: GainNode;
  private stereo: StereoPannerNode;

  constructor(context: AudioContext, output: AudioNode, buffer: AudioBuffer) {
    this.source = context.createBufferSource();
    this.source.buffer = buffer;
    this.source.loop = true;
    this.filter = context.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = -3;
    this.gain = context.createGain();
    this.gain.gain.value = 0;
    this.stereo = context.createStereoPanner();
    this.stereo.channelCount = 1;
    this.source.connect(this.filter).connect(this.gain).connect(this.stereo).connect(output);
    this.source.start(0, buffer.duration * 0.37);
  }

  update(now: number, next?: Layer) {
    const prev = this.previous;
    if (!next?.level) {
      if (prev) this.gain.gain.setTargetAtTime(0, now, 0.035);
      this.previous = null;
      return;
    }
    if (next.level !== prev?.level) this.gain.gain.setTargetAtTime(next.level, now, 0.085);
    if (next.rate !== prev?.rate) this.source.playbackRate.setTargetAtTime(next.rate, now, 0.075);
    if (next.pan !== prev?.pan) this.stereo.pan.setTargetAtTime(next.pan, now, 0.055);
    if (next.cutoff !== prev?.cutoff) this.filter.frequency.setTargetAtTime(next.cutoff, now, 0.12);
    this.previous = next;
  }
}
