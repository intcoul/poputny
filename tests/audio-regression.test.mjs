import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { PassingAudio } from '../src/passing-audio.ts';
import { TaxiMotor } from '../src/taxi-audio.ts';
import ts from 'typescript';

class Parameter {
  constructor() { this.value = 0; this.events = []; }
  setValueAtTime(value, time) { this.value = value; this.events.push(['set', value, time]); }
  setTargetAtTime(value, time, duration) { this.value = value; this.events.push(['target', value, time, duration]); }
  linearRampToValueAtTime(value, time) { this.value = value; this.events.push(['linear', value, time]); }
  exponentialRampToValueAtTime(value, time) { assert.ok(value > 0); this.value = value; this.events.push(['exp', value, time]); }
}
class Node {
  constructor(kind) {
    this.kind = kind; this.connections = [];
    for (const key of ['gain', 'frequency', 'pan', 'Q', 'threshold', 'knee', 'ratio', 'attack', 'release', 'delayTime', 'playbackRate']) this[key] = new Parameter();
  }
  connect(target) { this.connections.push(target); return target; }
  disconnect() { this.disconnected = true; }
  start(time = 0) { this.started = time; }
  stop(time = 0) { this.stopped = time; }
  setPeriodicWave() {}
}
let decodeGate = null;
class Context {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.nodes = []; this.destination = new Node('destination'); }
  node(kind) { const node = new Node(kind); this.nodes.push(node); return node; }
  createGain() { return this.node('gain'); }
  createOscillator() { return this.node('oscillator'); }
  createBiquadFilter() { return this.node('filter'); }
  createStereoPanner() { return this.node('pan'); }
  createBufferSource() { return this.node('source'); }
  createDelay() { return this.node('delay'); }
  createDynamicsCompressor() { return this.node('compressor'); }
  createPeriodicWave() { return {}; }
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  async decodeAudioData(bytes) { if (decodeGate) await decodeGate; return { path: bytes.path, duration: 8 }; }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  async close() { this.closed = true; }
}
let failAssets = false;
const source = ts.transpileModule(readFileSync('src/audio.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const scope = {
  exports: {}, AudioContext: Context,
  require(id) {
    if (id === './taxi-audio') return { TaxiMotor };
    if (id === './passing-audio') return { PassingAudio };
    if (id === './announcement-audio') return { ANNOUNCEMENT_AUDIO: { test: '/audio/travel/car-road.mp3' } };
    throw new Error(`Unexpected audio dependency: ${id}`);
  },
  window: { setTimeout, clearTimeout }, Float32Array, Math, performance,
  fetch: async path => {
    assert(existsSync(`public${path}`), `Missing bundled audio: ${path}`);
    if (failAssets) throw new Error('offline');
    return { ok: true, arrayBuffer: async () => ({ path }) };
  }
};
vm.runInNewContext(source, scope);
const audio = new scope.exports.TrainAudio();
await audio.start();
await audio.recordingsReady;
assert.equal(audio.recordings.size, 6);
for (const material of ['wood', 'concrete', 'carpet']) assert.equal(audio.footsteps.get(material).length, 5);
const tracks = [...audio.recordings.values()];
for (const track of tracks) assert.equal(track.source.loop, true);
audio.setEnvironment('train');
audio.update(true, true, false, 1);
assert.equal(audio.recordings.get('train-wheels').level, 0.62 * 0.8);
assert.equal(audio.recordings.get('train-room').level, 0.20 * 0.8);
const rollingMusic = audio.music.gain.value;
const passing = { level: 0.42, rate: 1, pan: 0.3, cutoff: 1000 };
audio.update(true, true, false, 1, null, { wheels: passing, motor: passing });
assert.equal(audio.passingWheels.gain.gain.value, passing.level);
assert.equal(audio.passingMotor.gain.gain.value, passing.level);
assert.equal(audio.recordings.get('car-road').level, 0);
const transportOscillators = audio.context.nodes.filter(node => node.kind === 'oscillator' && node.stopped === undefined);
assert.equal(transportOscillators.length, 0, 'Transport must not use continuously running synthetic tones');
audio.update(false, true, false, 1);
assert.equal(audio.recordings.get('train-wheels').level, 0);
assert.equal(audio.recordings.get('train-room').level, 0);
const stoppedMusic = audio.music.gain.value;
assert(stoppedMusic > 0 && rollingMusic > stoppedMusic);
audio.setEnvironment('station');
audio.update(false, false, false, 0);
assert.equal(audio.music.gain.value, stoppedMusic);
for (const [location, area] of [['station'], ['train'], ['home', 'stairwell'], ['home', 'courtyard']]) {
  audio.setEnvironment(location, area);
  const before = audio.context.nodes.length;
  audio.playStep('wood');
  assert(!audio.context.nodes.slice(before).some(node => node.type === 'lowshelf'));
}
audio.setEnvironment('home', 'courtyard');
audio.update(false, false, false, 0, { distance: 4, pan: -0.8, speedKmh: 16 });
assert(audio.recordings.get('tyres').level > 0);
assert(audio.exteriorPan.pan.value < 0);
const outsideCutoff = audio.motorFilter.frequency.value;
audio.setEnvironment('taxi');
audio.update(true, true, false, 0);
assert.equal(audio.recordings.get('car-road').level, 0);
const idleLevel = audio.recordings.get('car-exterior').level;
assert(idleLevel > 0);
assert(audio.motorFilter.frequency.value < outsideCutoff);
assert.equal(audio.recordings.get('tyres').level, 0);
audio.context.currentTime += 0.2;
audio.update(true, true, false, 30);
assert(audio.recordings.get('car-road').level > 0);
assert(audio.recordings.get('car-exterior').level > idleLevel);
assert(audio.recordings.get('car-road').source.playbackRate.value > 0.89);
audio.context.currentTime += 0.2;
audio.update(true, true, false, 0);
assert.equal(audio.recordings.get('car-road').level, 0);
audio.setEnvironment('home');
audio.update(false, true, false, 0);
for (const track of tracks) assert.equal(track.level, 0);
for (const material of ['wood', 'tile', 'pavement', 'carpet']) {
  let previous = null;
  for (let step = 0; step < 40; step++) {
    const before = audio.context.nodes.length;
    audio.playStep(material);
    const additions = audio.context.nodes.slice(before);
    const samples = additions.filter(node => node.kind === 'source');
    assert.equal(samples.length, 1, 'One physical footfall produces one recording');
    const shelf = samples[0].connections[0];
    assert.equal(shelf.type, 'lowshelf');
    assert(shelf.gain.value < 0 && shelf.frequency.value < 250);
    assert.notEqual(samples[0].buffer.path, previous, 'Consecutive recorded steps differ');
    previous = samples[0].buffer.path;
    assert(samples[0].playbackRate.value >= 0.96 && samples[0].playbackRate.value <= 1.04);
    samples[0].onended();
    assert(additions.every(node => node.disconnected));
  }
}
audio.footsteps.set('wood', audio.footsteps.get('wood').slice(0, 1));
audio.playStep('wood');
audio.playStep('wood');
assert(audio.context.nodes.filter(node => node.kind === 'source').at(-1).buffer);
// A recording that finishes decoding in the pause menu must not wake the
// audio clock. Returning to the game keeps the exact same source.
let finishVoice;
decodeGate = new Promise(resolve => { finishVoice = resolve; });
audio.announce('test', false);
assert(Math.abs(audio.speechGain.gain.value - 0.259 * 0.7) < 1e-8);
audio.announce('test', true);
assert(Math.abs(audio.speechGain.gain.value - 0.259 * 0.7 * 0.8) < 1e-8);
audio.setPaused(true);
finishVoice();
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(audio.context.state, 'suspended');
assert.equal(audio.getSpeechStatus().playing, false);
const voice = audio.speechSource;
assert(voice);
const nodeCount = audio.context.nodes.length;
audio.play('click');
audio.playStep('wood');
audio.setPaused(true);
assert.equal(audio.context.nodes.length, nodeCount);
audio.setPaused(false);
assert.equal(audio.context.state, 'running');
assert.equal(audio.getSpeechStatus().playing, true);
assert.equal(audio.speechSource, voice);
decodeGate = null;
// When an announcement cannot be decoded, the browser voice has a
// separate pause mechanism. Waiting for voices must also survive pause.
const speechEvents = [];
scope.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
scope.window.speechSynthesis = {
  getVoices: () => [{ lang: 'ru-RU', name: 'Test' }],
  speak: voice => speechEvents.push(voice.text),
  pause: () => speechEvents.push('pause'),
  resume: () => speechEvents.push('resume'),
  cancel() {}, removeEventListener() {}
};
audio.stopSpeech();
audio.setPaused(true);
audio.speakWithBrowser('voice');
assert(Math.abs(audio.speech.volume - audio.volume * 0.245 * 0.7 * 0.8) < 1e-8);
assert.deepEqual(speechEvents, []);
audio.setPaused(false);
audio.setPaused(true);
audio.setPaused(false);
assert.deepEqual(speechEvents, ['voice', 'pause', 'resume']);
delete scope.window.speechSynthesis;
// Over the complete score, successive envelopes must overlap at an audible
// level, including the quiet two-bar phrases and the wrap to the first chord.
audio.setEnvironment('station');
for (let time = 0.5; time < 216; time += 0.25) {
  audio.context.currentTime = time;
  audio.update(false, false, false, 0);
}
let coveredUntil = 0.05;
for (const note of audio.context.nodes.filter(node => node.kind === 'oscillator').sort((a, b) => a.started - b.started)) {
  const events = note.connections[0].gain.events.filter(([, value]) => value >= 0.002);
  if (!events.length) continue;
  assert(note.started < coveredUntil + 0.1, `Gap in music before ${note.started}s`);
  coveredUntil = Math.max(coveredUntil, events.at(-1)[2]);
}
assert(coveredUntil > 216);
audio.dispose();
assert(tracks.every(track => track.source.stopped !== undefined && track.source.disconnected));
assert.equal(audio.recordings.size, 0);
failAssets = true;
const unavailable = new scope.exports.TrainAudio();
await unavailable.start();
await unavailable.recordingsReady;
assert.equal(unavailable.recordings.size, 0);
assert.doesNotThrow(() => { unavailable.playStep('wood'); unavailable.update(true, true, false, 1); });
unavailable.dispose();
failAssets = false;
let releaseDecode;
decodeGate = new Promise(resolve => { releaseDecode = resolve; });
const interrupted = new scope.exports.TrainAudio();
await interrupted.start();
interrupted.dispose();
releaseDecode();
await interrupted.recordingsReady;
assert.equal(interrupted.recordings.size, 0, 'Late loading must not recreate disposed audio');
assert.equal(interrupted.footsteps.size, 0);
console.log('Recorded audio regression passed: local assets, transport layers, silent stops/scene changes, speed response, single nonrepeating footfalls, resource cleanup and quiet missing-asset fallback. This is not a listening test.');
