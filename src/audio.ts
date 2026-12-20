import { PassingAudio, type PassingMix } from './passing-audio';
import { TaxiMotor } from './taxi-audio';
import type { ExteriorTaxi } from './world-contract';
import { ANNOUNCEMENT_AUDIO } from './announcement-audio';

type SoundEnvironment = 'home' | 'stairwell' | 'courtyard' | 'taxi' | 'station' | 'train' | 'beach';

type TransportSound = 'train-wheels' | 'train-room' | 'car-idle' | 'car-road' | 'car-exterior' | 'tyres';
type RecordedTrack = { source: AudioBufferSourceNode; gain: GainNode; level: number; rate: number };

type SoundKind = 'pour' | 'sip' | 'wash' | 'click' | 'tea' | 'door' | 'stamp' | 'photo' | 'announcement' | 'flush';

const ANNOUNCEMENT_GAIN = 0.7;
const CARRIAGE_GAIN = 0.8;
const MUSIC_STEP_SECONDS = 60 / 72 / 4;
const MUSIC_CHORDS = [[57, 60, 64, 67, 71], [53, 57, 60, 64], [55, 59, 60, 64], [55, 59, 62, 69], [53, 57, 60, 65], [52, 57, 60, 67], [53, 57, 60, 64], [52, 55, 59, 62]];
const MUSIC_BASS = [45, 41, 48, 43, 38, 45, 41, 40];
const MUSIC_PHRASES = [
  [0, 0, 1, 1, 2, 2, 3, 3],
  [0, 1, 2, 3, 4, 5, 6, 7],
  [4, 5, 2, 3, 1, 6, 0, 7],
  [1, 1, 6, 6, 5, 5, 7, 7],
  [0, 4, 1, 2, 5, 6, 3, 7],
  [5, 1, 6, 2, 4, 0, 3, 7],
  [4, 4, 1, 1, 2, 2, 3, 3],
  [5, 5, 6, 6, 1, 1, 0, 0],
];
const MUSIC_MELODY = [[9, 10, 67], [11, 5, 64], [14, 11, 65], [17, 5, 69], [19, 11, 67], [22, 6, 64], [33, 11, 64], [36, 5, 67], [38, 10, 62], [41, 6, 69], [43, 11, 65], [45, 6, 64], [50, 10, 60], [54, 6, 62], [58, 11, 60]];

export class TrainAudio {
  private context: AudioContext | null = null;
  private paused = false;
  private voicePaused = false;
  private master: GainNode | null = null;
  private wind: GainNode | null = null;
  private surf: GainNode | null = null;
  private foam: GainNode | null = null;
  private recordings = new Map<TransportSound, RecordedTrack>();
  private recordingsReady: Promise<void> | null = null;
  private footsteps = new Map<string, AudioBuffer[]>();
  private previousFootstep = new Map<string, number>();
  private noise: AudioBuffer | null = null;
  private readonly volume = 0.585;
  private moving = false;
  private indoors = false;
  private speed = 1;
  private environment: SoundEnvironment = 'train';
  private backgroundChanged = true;
  private nextStreetPass = 0;
  private passingWheels?: PassingAudio;
  private passingMotor?: PassingAudio;
  private readonly taxiMotor = new TaxiMotor();
  private motorFilter: BiquadFilterNode | null = null;
  private exteriorPan: StereoPannerNode | null = null;
  private music: GainNode | null = null;
  private radio: GainNode | null = null;
  private musicInput: BiquadFilterNode | null = null;
  private pianoWave: PeriodicWave | null = null;
  private radioEnabled = true;
  private musicVolume = -1;
  private beachFinaleMusic = false;
  private radioVolume = -1;
  private musicStep = 0;
  private nextMusicNote = 0;
  private musicDuckUntil = 0;
  private speech: SpeechSynthesisUtterance | null = null;
  private speechTimer = 0;
  private speechDelay: { remaining: number; started: number; run: () => void } | null = null;
  private speechStarted = false;
  private speechRequest = 0;
  private speechText = '';
  private speechSource: AudioBufferSourceNode | null = null;
  private speechGain: GainNode | null = null;
  private announcementLevel = ANNOUNCEMENT_GAIN;
  private speechBuffers = new Map<string, AudioBuffer>();
  private voicesReady = () => {
    if (this.speech && !this.speechStarted) this.startSpeech(this.speech);
  };
  private leftFoot = false;

  constructor() {
    if ('speechSynthesis' in window) window.speechSynthesis.addEventListener('voiceschanged', this.voicesReady);
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    // The context clock drives every loop, one-shot, echo and scheduled note.
    // Suspending it also preserves the exact offset of recorded announcements.
    const context = this.context;
    if (context) {
      void this.syncClock(context).catch(error => {
        if (this.context === context) console.warn('Audio clock unavailable', error);
      });
    }
    // Browser speech is a fallback outside Web Audio, with its own clock.
    if (paused) {
      if (this.speechStarted) {
        window.speechSynthesis.pause();
        this.voicePaused = true;
      }
      if (this.speechDelay) {
        window.clearTimeout(this.speechTimer);
        this.speechDelay.remaining = Math.max(0, this.speechDelay.remaining - (performance.now() - this.speechDelay.started));
      }
    } else {
      if (this.voicePaused) window.speechSynthesis.resume();
      this.voicePaused = false;
      if (this.speechDelay) this.delaySpeech(this.speechDelay.run, this.speechDelay.remaining);
      this.voicesReady();
    }
  }

  private async syncClock(context: AudioContext): Promise<void> {
    const paused = this.paused;
    if (paused) await context.suspend();
    else await context.resume();
    // A quick second Escape can arrive while the browser is switching devices.
    if (context === this.context && paused !== this.paused) await this.syncClock(context);
  }

  async start(): Promise<void> {
    if (this.context) {
      await this.syncClock(this.context);
      return;
    }
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = this.volume;
    const limiter = this.context.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    this.master.connect(limiter);
    limiter.connect(this.context.destination);
    this.speechGain = this.context.createGain();
    this.speechGain.gain.value = 0.259 * this.announcementLevel;
    this.speechGain.connect(this.master);
    for (const [delaySeconds, level] of [[0.14, 0.18], [0.31, 0.09]]) {
      const echo = this.context.createDelay(0.5);
      echo.delayTime.value = delaySeconds;
      const echoFilter = this.context.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 1800;
      const echoGain = this.context.createGain();
      echoGain.gain.value = level;
      this.speechGain.connect(echo);
      echo.connect(echoFilter);
      echoFilter.connect(echoGain);
      echoGain.connect(this.master);
    }
    this.noise = this.context.createBuffer(1, this.context.sampleRate * 4, this.context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    this.wind = this.createNoiseLayer('lowpass', 420, 0);
    this.nextStreetPass = this.context.currentTime + 7;
    this.musicInput = this.context.createBiquadFilter();
    this.musicInput.type = 'lowpass';
    this.musicInput.frequency.value = 2900;
    this.musicInput.Q.value = 0.45;
    const musicBassCut = this.context.createBiquadFilter();
    musicBassCut.type = 'highpass';
    musicBassCut.frequency.value = 60;
    this.music = this.context.createGain();
    this.music.gain.value = 0;
    this.musicInput.connect(musicBassCut);
    musicBassCut.connect(this.music);
    this.music.connect(this.master);
    const radioSpeaker = this.context.createBiquadFilter();
    radioSpeaker.type = 'bandpass';
    radioSpeaker.frequency.value = 1100;
    radioSpeaker.Q.value = 0.45;
    this.radio = this.context.createGain();
    this.radio.gain.value = 0;
    musicBassCut.connect(radioSpeaker);
    radioSpeaker.connect(this.radio);
    this.radio.connect(this.master);
    const musicReflection = this.context.createDelay(0.2);
    musicReflection.delayTime.value = 0.085;
    const reflectionVolume = this.context.createGain();
    reflectionVolume.gain.value = 0.10;
    this.music.connect(musicReflection);
    musicReflection.connect(reflectionVolume);
    reflectionVolume.connect(this.master);
    this.pianoWave = this.context.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, 0.23, 0.08, 0.025, 0.01]));
    this.musicVolume = -1;
    this.radioVolume = -1;
    await this.syncClock(this.context);
    this.backgroundChanged = true;
    this.recordingsReady = this.loadRecordings();
    this.update(this.moving, this.indoors, false, this.speed);
  }

  update(moving: boolean, indoors: boolean, _snowfall: boolean, speed: number, outside: ExteriorTaxi | null = null, passing: PassingMix | null = null): void {
    if (this.paused) return;
    indoors = indoors && this.environment !== 'courtyard';
    this.backgroundChanged ||= this.moving !== moving || this.indoors !== indoors || (this.environment === 'taxi' && this.speed !== speed);
    this.moving = moving;
    this.indoors = indoors;
    this.speed = speed;
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    this.passingWheels?.update(now, passing?.wheels);
    this.passingMotor?.update(now, passing?.motor);
    const onRail = moving && this.environment === 'train';
    const inTaxi = this.environment === 'taxi';
    // Keep one engine running through boarding. The closed cabin muffles
    // the same motor, while the stereo road recording takes over from the tyres.
    const motor = this.taxiMotor.sample(now, inTaxi ? (moving ? speed : 0) : null, outside);
    if (motor.engine || this.recordings.get('car-exterior')?.level) {
      this.exteriorPan?.pan.setTargetAtTime(motor.pan, now, 0.09);
      this.motorFilter?.frequency.setTargetAtTime(motor.cutoff, now, 0.12);
    }
    this.setRecording('car-exterior', motor.engine, motor.rate);
    this.setRecording('tyres', motor.tyres, 0.8 + Math.min(1, (outside?.speedKmh ?? 0) / 32) * 0.24);
    const taxiSpeed = inTaxi && moving ? Math.max(0, Math.min(1, speed / 45)) : 0;
    const inStairwell = this.environment === 'stairwell';
    if (this.backgroundChanged) {
      this.wind?.gain.setTargetAtTime(this.environment === 'home' ? 0.001 : inStairwell ? 0.0005 : inTaxi ? 0.0008 + taxiSpeed * 0.001 : indoors ? 0.001 : this.environment === 'beach' ? 0.0015 : 0.003, now, 0.8);
      this.backgroundChanged = false;
    }
    if (this.environment === 'beach') {
      this.surf ??= this.createNoiseLayer('lowpass', 220, 0);
      this.foam ??= this.createNoiseLayer('bandpass', 900, 0);
      this.surf.gain.setTargetAtTime(0.13 + 0.04 * Math.sin(now * 0.6), now, 1.1);
      this.foam.gain.setTargetAtTime(0.025 + 0.012 * Math.sin(now * 0.6 + 1), now, 1.1);
    }
    const railSpeed = onRail ? Math.min(1, Math.max(0, speed)) : 0;
    this.setRecording('train-wheels', CARRIAGE_GAIN * 0.62 * railSpeed, 0.42 + 0.58 * railSpeed);
    this.setRecording('train-room', CARRIAGE_GAIN * 0.20 * Math.sqrt(railSpeed));
    this.setRecording('car-road', inTaxi ? taxiSpeed * 0.26 : 0, 0.89 + taxiSpeed * 0.16);
    if (this.environment === 'courtyard' && now >= this.nextStreetPass) {
      this.streetPass(now);
      this.nextStreetPass = now + 22 + Math.random() * 16;
    }
    this.updateMusic(now);
  }

  setEnvironment(environment: 'home' | 'taxi' | 'station' | 'train' | 'beach', homeArea: 'apartment' | 'stairwell' | 'courtyard' = 'apartment'): void {
    const next = environment === 'home' && homeArea !== 'apartment' ? homeArea : environment;
    if (this.environment === 'beach' && next !== 'beach' && this.context) {
      // A restart or checkpoint change must not carry the surf into town.
      for (const layer of [this.surf, this.foam]) {
        layer?.gain.cancelScheduledValues(this.context.currentTime);
        layer?.gain.setValueAtTime(0, this.context.currentTime);
      }
    }
    this.backgroundChanged ||= this.environment !== next;
    this.environment = next;
  }

  setBeachFinaleMusic(enabled: boolean): void {
    this.beachFinaleMusic = enabled;
  }

  setRadioEnabled(enabled: boolean): void {
    this.radioEnabled = enabled;
    if (this.context) this.updateMusic(this.context.currentTime);
  }

  private lastUnderpassTrain = -Infinity;

  hearTrainOverhead() {
    const context = this.context;
    const buffer = this.recordings.get('train-wheels')?.source.buffer;
    if (this.paused || !context || !this.master || !buffer || context.currentTime - this.lastUnderpassTrain < 45) return;
    const now = this.lastUnderpassTrain = context.currentTime;
    const wheels = context.createBufferSource();
    wheels.buffer = buffer;
    wheels.loop = true;
    wheels.playbackRate.value = 0.78;
    const ceiling = context.createBiquadFilter();
    ceiling.type = 'lowpass';
    ceiling.frequency.value = 290;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 2.6);
    gain.gain.linearRampToValueAtTime(0.21, now + 4.2);
    gain.gain.linearRampToValueAtTime(0, now + 8);
    wheels.connect(ceiling).connect(gain).connect(this.master);
    wheels.start(now);
    wheels.stop(now + 8);
    wheels.onended = () => { wheels.disconnect(); ceiling.disconnect(); gain.disconnect(); };
  }

  playStep(surface: 'wood' | 'tile' | 'pavement' | 'carpet' | 'sand', underground = false): void {
    const context = this.context;
    if (this.paused || !context || !this.master) return;
    const material = surface === 'tile' || surface === 'pavement' ? 'concrete' : surface === 'sand' ? 'carpet' : surface;
    const variants = this.footsteps.get(material);
    if (!variants?.length) return;
    const previous = this.previousFootstep.get(material) ?? -1;
    let selected = variants.length > 1 ? Math.floor(Math.random() * (variants.length - 1)) : 0;
    if (variants.length > 1 && selected >= previous && previous >= 0) selected++;
    this.previousFootstep.set(material, selected);
    const source = context.createBufferSource();
    source.buffer = variants[selected];
    source.playbackRate.value = surface === 'sand' ? 0.70 + Math.random() * 0.12 : 0.96 + Math.random() * 0.08;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = { wood: 3200, tile: 2600, pavement: 4200, carpet: 2100, sand: 1300 }[surface];
    const gain = context.createGain();
    gain.gain.value = { wood: 0.22, tile: 0.19, pavement: 0.20, carpet: 0.14, sand: 0.18 }[surface] * (0.88 + Math.random() * 0.22);
    this.leftFoot = !this.leftFoot;
    const pan = context.createStereoPanner();
    pan.pan.value = this.leftFoot ? -0.07 : 0.07;
    // The apartment floor has a strong low thud in headphones. Keep the
    // attack of the same recording and leave the stairwell and carriage dry.
    const floor = this.environment === 'home' ? context.createBiquadFilter() : null;
    if (floor) {
      floor.type = 'lowshelf';
      floor.frequency.value = 180;
      floor.gain.value = -8;
      source.connect(floor).connect(filter);
    } else source.connect(filter);
    filter.connect(gain);
    gain.connect(pan);
    pan.connect(this.master);
    if (underground) {
      // Short, progressively quieter reflections from the tiled walls.
      for (const [delay, level] of [[0.065, 0.27], [0.14, 0.14], [0.23, 0.06]]) {
        const echo = context.createDelay();
        echo.delayTime.value = delay;
        const reflection = context.createGain();
        reflection.gain.value = level;
        gain.connect(echo).connect(reflection).connect(this.master);
      }
    }
    source.onended = () => { source.disconnect(); floor?.disconnect(); filter.disconnect(); gain.disconnect(); pan.disconnect(); };
    source.start();
  }

  private async loadRecordings(): Promise<void> {
    const context = this.context!;
    async function decode(path: string) {
      const response = await fetch(path);
      if (!response.ok) throw new Error(`Audio recording unavailable: ${path}`);
      return context.decodeAudioData(await response.arrayBuffer());
    }
    this.exteriorPan = context.createStereoPanner();
    this.exteriorPan.connect(this.master!);
    const transport: TransportSound[] = ['train-wheels', 'train-room', 'car-idle', 'car-road', 'car-exterior'];
    await Promise.allSettled([
      ...transport.map(async name => {
        const buffer = await decode(`/audio/travel/${name}.${name === 'car-exterior' ? 'wav' : 'mp3'}`);
        if (this.context !== context) return;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const gain = context.createGain();
        gain.gain.value = 0;
        source.connect(gain);
        if (name === 'train-wheels') this.passingWheels = new PassingAudio(context, this.master!, buffer);
        if (name === 'train-room') this.passingMotor = new PassingAudio(context, this.master!, buffer);
        if (name === 'car-exterior') {
          this.motorFilter = context.createBiquadFilter();
          this.motorFilter.type = 'lowpass';
          this.motorFilter.Q.value = -3;
          gain.connect(this.motorFilter).connect(this.exteriorPan!);
        } else if (name === 'car-road') {
          // Isolate the rolling hiss for listeners outdoors. Both the tyres
          // and the motor follow the car when the player turns their head.
          const tyres = context.createBufferSource();
          tyres.buffer = buffer;
          tyres.loop = true;
          const high = context.createBiquadFilter();
          high.type = 'highpass';
          high.frequency.value = 420;
          const volume = context.createGain();
          volume.gain.value = 0;
          tyres.connect(high).connect(volume).connect(this.exteriorPan!);
          tyres.start();
          this.recordings.set('tyres', { source: tyres, gain: volume, level: 0, rate: 1 });
          gain.connect(this.master!);
        } else gain.connect(this.master!);
        source.start();
        this.recordings.set(name, { source, gain, level: 0, rate: 1 });
      }),
      ...['wood', 'concrete', 'carpet'].map(async material => {
        const results = await Promise.allSettled(Array.from({ length: 5 }, (_, index) => decode(`/audio/steps/${material}-${index}.mp3`)));
        if (this.context !== context) return;
        const buffers = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
        if (buffers.length) this.footsteps.set(material, buffers);
      })
    ]);
  }

  private setRecording(name: TransportSound, level: number, rate = 1): void {
    const track = this.recordings.get(name);
    if (!track || !this.context) return;
    const now = this.context.currentTime;
    if (track.level !== level) {
      track.gain.gain.setTargetAtTime(level, now, name === 'car-exterior' || name === 'tyres' ? 0.14 : level ? 0.8 : 0.12);
      track.level = level;
    }
    if (Math.abs(track.rate - rate) > 0.005) {
      track.source.playbackRate.setTargetAtTime(rate, now, name === 'car-exterior' ? 0.22 : 0.65);
      track.rate = rate;
    }
  }

  play(kind: SoundKind): void {
    if (this.paused || !this.context || !this.master) return;
    const now = this.context.currentTime;
    if (kind === 'click') this.impact(now, 0.04, 800, 0.07);
    if (kind === 'pour') {
      this.impact(now, 0.07, 720, 0.035);
      for (let i = 0; i < 64; i++) {
        const fill = i / 64;
        this.impact(now + fill * 4, 0.23, 850 + fill * 1150 + Math.random() * 650, 0.019);
      }
      this.impact(now + 4, 0.07, 600, 0.03);
    }
    if (kind === 'wash') {
      this.impact(now, 0.09, 900, 0.04);
      for (let i = 0; i < 49; i++) {
        this.impact(now + 0.06 + i * 0.065, 0.65, 2300 + Math.random() * 1800, 0.025);
      }
    }
    if (kind === 'sip') {
      for (let i = 0; i < 6; i++) this.impact(now + i * 0.037, 0.16, 1550 - i * 120, 0.016);
      this.impact(now + 0.24, 0.15, 480, 0.10);
      this.impact(now + 0.34, 0.20, 320, 0.075);
    }
    if (kind === 'tea') {
      this.tone(1770, now, 0.65, 0.055);
      this.tone(2560, now + 0.015, 0.4, 0.02);
      this.impact(now + 0.2, 0.18, 3000, 0.04);
    }
    if (kind === 'door') {
      this.impact(now, 0.35, 380, 0.18);
      this.tone(95, now + 0.02, 0.22, 0.08);
      this.impact(now + 0.2, 0.08, 900, 0.08);
      if (this.environment === 'stairwell') {
        this.impact(now + 0.12, 0.16, 500, 0.045);
        this.impact(now + 0.29, 0.18, 340, 0.018);
      }
    }
    if (kind === 'stamp') {
      this.impact(now, 0.07, 450, 0.22);
      this.impact(now + 0.06, 0.035, 1200, 0.06);
    }
    if (kind === 'photo') {
      this.impact(now, 0.025, 2200, 0.12);
      this.impact(now + 0.08, 0.045, 1400, 0.12);
    }
    if (kind === 'flush') {
      this.impact(now, 0.12, 600, 0.12);
      this.impact(now + 0.08, 1.5, 1200, 0.24);
      this.impact(now + 0.35, 1.9, 450, 0.15);
      this.impact(now + 1.7, 0.7, 800, 0.07);
    }
    if (kind === 'announcement') {
      this.musicDuckUntil = now + 2;
      this.updateMusic(now);
      this.tone(659, now, 0.85, 0.0147 * this.announcementLevel);
      this.tone(523, now + 0.42, 1.2, 0.0133 * this.announcementLevel);
    }
  }

  announce(text: string, inTrain: boolean): void {
    text = text.replace('Прибываем:', 'Прибываем на станцию').trim().replace(/\s+/g, ' ');
    if (!ANNOUNCEMENT_AUDIO[text]) return;
    this.announcementLevel = ANNOUNCEMENT_GAIN * (inTrain ? 0.8 : 1);
    if (this.speechGain) this.speechGain.gain.value = 0.259 * this.announcementLevel;
    this.play('announcement');
    this.speak(text);
  }

  getSpeechStatus() {
    return {
      text: this.speechText,
      source: this.speechSource ? 'recording' : this.speech ? 'browser' : this.speechText ? 'loading' : 'none',
      playing: !this.paused && (!!this.speechSource || this.speechStarted),
      contextState: this.context?.state ?? 'not-started',
    };
  }

  private speak(text: string): void {
    this.stopSpeech();
    if (!this.volume) return;
    this.speechText = text;
    if (this.context) this.updateMusic(this.context.currentTime);
    const recording = ANNOUNCEMENT_AUDIO[text];
    if (recording && this.context && this.speechGain) {
      void this.playRecording(recording, text, this.speechRequest);
      return;
    }
    this.speakWithBrowser(text);
  }

  private async playRecording(path: string, text: string, request: number): Promise<void> {
    const context = this.context!;
    try {
      let buffer = this.speechBuffers.get(path);
      if (!buffer) {
        const response = await fetch(path);
        if (!response.ok) throw new Error(`Voice recording unavailable: ${response.status}`);
        buffer = await context.decodeAudioData(await response.arrayBuffer());
        if (request !== this.speechRequest) return;
        this.speechBuffers.set(path, buffer);
      }
      // A late decode can safely queue a source on a suspended clock.
      if (request !== this.speechRequest) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.speechGain!);
      source.onended = () => {
        source.disconnect();
        if (request !== this.speechRequest) return;
        this.speechSource = null;
        this.finishSpeech();
      };
      this.speechSource = source;
      source.start();
    } catch {
      if (request === this.speechRequest) this.speakWithBrowser(text);
    }
  }

  private delaySpeech(run: () => void, remaining: number) {
    window.clearTimeout(this.speechTimer);
    this.speechDelay = { run, remaining, started: performance.now() };
    if (this.paused) return;
    this.speechTimer = window.setTimeout(() => {
      this.speechDelay = null;
      run();
    }, remaining);
  }

  private speakWithBrowser(text: string): void {
    if (!('speechSynthesis' in window)) { this.finishSpeech(); return; }
    const invitation = 'Можно выйти на перрон.';
    const split = text.endsWith(' ' + invitation);
    const spoken = new SpeechSynthesisUtterance(split ? text.slice(0, -invitation.length).trim() : text);
    spoken.lang = 'ru-RU';
    spoken.rate = 0.93;
    spoken.volume = this.volume * 0.245 * this.announcementLevel;
    this.speech = spoken;
    const finished = () => {
      if (this.speech !== spoken) return;
      this.speech = null;
      this.finishSpeech();
    };
    spoken.onend = () => {
      if (!split) { finished(); return; }
      if (this.speech !== spoken) return;
      this.speech = null;
      this.speechStarted = false;
      this.delaySpeech(() => this.speakWithBrowser(invitation), 300);
    };
    spoken.onerror = finished;
    this.delaySpeech(() => { if (this.speech === spoken && !this.speechStarted) this.stopSpeech(); }, 5000);
    this.startSpeech(spoken);
  }

  stopSpeech(): void {
    this.speechRequest++;
    window.clearTimeout(this.speechTimer);
    this.speechTimer = 0;
    this.speechDelay = null;
    this.speech = null;
    this.speechStarted = false;
    this.speechText = '';
    if (this.speechSource) {
      this.speechSource.onended = null;
      this.speechSource.stop();
      this.speechSource.disconnect();
      this.speechSource = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (this.context) this.updateMusic(this.context.currentTime);
  }

  private startSpeech(spoken: SpeechSynthesisUtterance): void {
    if (this.paused || this.speech !== spoken) return;
    const russianVoices = window.speechSynthesis.getVoices().filter(voice => /^ru(?:[-_]|$)/i.test(voice.lang));
    const voice = russianVoices.find(voice => /Milena/i.test(voice.name)) ?? russianVoices[0];
    if (!voice) return;
    window.clearTimeout(this.speechTimer);
    this.speechTimer = 0;
    this.speechDelay = null;
    this.speechStarted = true;
    spoken.voice = voice;
    window.speechSynthesis.speak(spoken);
  }

  private finishSpeech(): void {
    this.speechText = '';
    this.speechStarted = false;
    if (this.context) {
      this.musicDuckUntil = this.context.currentTime + 0.4;
      this.updateMusic(this.context.currentTime);
    }
  }

  dispose(): void {
    this.stopSpeech();
    if (this.voicePaused) window.speechSynthesis.resume();
    this.voicePaused = this.paused = false;
    if ('speechSynthesis' in window) window.speechSynthesis.removeEventListener('voiceschanged', this.voicesReady);
    for (const track of this.recordings.values()) {
      track.source.stop();
      track.source.disconnect();
      track.gain.disconnect();
    }
    this.recordings.clear();
    this.motorFilter = null;
    this.exteriorPan = null;
    this.footsteps.clear();
    this.previousFootstep.clear();
    void this.context?.close();
    this.context = null;
    this.surf = this.foam = null;
    this.master = null;
    this.speechGain = null;
    this.speechBuffers.clear();
    this.music = null;
    this.radio = null;
    this.musicInput = null;
    this.pianoWave = null;
    this.nextMusicNote = 0;
  }

  private createNoiseLayer(type: BiquadFilterType, frequency: number, volume: number): GainNode {
    const context = this.context!;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.4;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    source.start();
    return gain;
  }

  private impact(when: number, duration: number, frequency: number, volume: number, pan = 0, output: GainNode | null = this.master): void {
    const context = this.context!;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    source.connect(filter);
    filter.connect(gain);
    const position = context.createStereoPanner();
    position.pan.value = pan;
    gain.connect(position);
    position.connect(output!);
    source.start(when, Math.random() * 2);
    source.stop(when + duration + 0.02);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      position.disconnect();
    };
  }

  private updateMusic(now: number): void {
    if (this.paused || !this.music || !this.radio || !this.musicInput) return;
    const announcementPlaying = !!this.speechText || now < this.musicDuckUntil;
    const musicGain = 1.5;
    // Keep the same phrase across the platform/carriage boundary. Compensate
    // for the rolling noise, then ease back to the platform level at a stop.
    let score = this.beachFinaleMusic ? 0.377 : 0.286;
    if (this.environment === 'station') score = 0.49;
    if (this.environment === 'train') score = this.moving ? 0.78 : 0.49;
    const musicVolume = musicGain * score * (announcementPlaying ? 0.32 : 1);
    const radioVolume = this.environment === 'taxi' && this.radioEnabled
      ? musicGain * (announcementPlaying ? 0.014 : 0.07) : 0;
    if (musicVolume !== this.musicVolume) {
      this.musicVolume = musicVolume;
      this.music.gain.setTargetAtTime(musicVolume, now, announcementPlaying ? 0.15 : 0.65);
    }
    if (radioVolume !== this.radioVolume) {
      this.radioVolume = radioVolume;
      this.radio.gain.setTargetAtTime(radioVolume, now, 0.3);
    }
    if (!this.nextMusicNote || this.nextMusicNote < now - 0.5) {
      this.nextMusicNote = now + 0.04;
    }
    while (this.nextMusicNote < now + 0.65) {
      this.scheduleMusicBeat(this.nextMusicNote, this.musicStep);
      this.nextMusicNote += MUSIC_STEP_SECONDS;
      this.musicStep = (this.musicStep + 1) % (64 * 16);
    }
  }

  private scheduleMusicBeat(when: number, step: number): void {
    const bar = Math.floor(step / 16);
    const beat = step % 16;
    const phrase = Math.floor(bar / 8);
    const chord = MUSIC_PHRASES[phrase][bar % 8];
    const quiet = phrase === 0 || phrase === 3 || phrase === 6 || phrase === 7;
    if (bar === 47) return;
    if (beat === 0 && (!quiet || bar % 2 === 0)) {
      // Quiet phrases span two bars. Bar 47 also has no new attack.
      // Let the preceding chord ring through to the next one.
      const sustain = (quiet || bar === 46 ? 32 : 16) * MUSIC_STEP_SECONDS;
      MUSIC_CHORDS[chord].forEach((note, index) =>
        this.musicNote(note, when + index * 0.022, sustain, quiet ? 0.019 : 0.024, 'chord'));
      this.musicNote(MUSIC_BASS[chord], when, quiet ? 1.6 : 1.1, quiet ? 0.032 : 0.048, 'bass');
    }
    if (!quiet && beat === 10 && bar % 2 === 1) {
      this.musicNote(MUSIC_BASS[chord] + 7, when + 0.025, 0.8, 0.028, 'bass');
    }
    for (const [melodyBar, at, note] of MUSIC_MELODY) if (bar === melodyBar && beat === at) this.musicNote(note, when + 0.025, 1.8, 0.016);
  }

  private musicNote(note: number, when: number, duration: number, volume: number, voice: 'bass' | 'chord' | 'melody' = 'melody'): void {
    const bass = voice === 'bass';
    const release = when + duration + (voice === 'chord' ? 0.55 : 0);
    const context = this.context!;
    const oscillator = context.createOscillator();
    if (!bass && this.pianoWave) oscillator.setPeriodicWave(this.pianoWave);
    oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(volume, when + (bass ? 0.025 : 0.012));
    gain.gain.exponentialRampToValueAtTime(volume * 0.35, when + 0.19);
    if (voice === 'chord') gain.gain.exponentialRampToValueAtTime(volume * 0.16, when + duration);
    gain.gain.exponentialRampToValueAtTime(0.0001, release);
    oscillator.connect(gain);
    gain.connect(this.musicInput!);
    oscillator.start(when);
    oscillator.stop(release + 0.02);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }

  private streetPass(when: number): void {
    const context = this.context!;
    const engine = this.recordings.get('car-idle')?.source.buffer;
    if (!engine) return;
    const source = context.createBufferSource();
    source.buffer = engine;
    source.loop = true;
    source.playbackRate.setValueAtTime(1.34, when);
    source.playbackRate.linearRampToValueAtTime(1.08, when + 5);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(0.035, when + 1.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 5);
    const position = context.createStereoPanner();
    position.pan.setValueAtTime(-0.65, when);
    position.pan.linearRampToValueAtTime(0.65, when + 5);
    source.connect(gain);
    gain.connect(position);
    position.connect(this.master!);
    source.start(when);
    source.stop(when + 5.1);
    source.onended = () => { source.disconnect(); gain.disconnect(); position.disconnect(); };
  }

  private tone(frequency: number, when: number, duration: number, volume: number, output: GainNode | null = this.master): void {
    const context = this.context!;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(volume, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    oscillator.connect(gain);
    gain.connect(output!);
    oscillator.start(when);
    oscillator.stop(when + duration + 0.02);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  }

}
