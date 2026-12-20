import { courtyardPickup, TAXI_ARRIVAL_SECONDS } from './taxi-parking.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { TaxiMotor } from './taxi-audio.ts';

test('taxi stays running when parked and sounds muffled inside', () => {
  const motor = new TaxiMotor();
  const idle = motor.sample(0, null, { distance: 3, pan: -1, speedKmh: 0 });
  assert.ok(idle.engine > 0 && idle.pan < 0);
  assert.equal(idle.tyres, 0);
  assert.equal(idle.rate, 1);
  const cabin = motor.sample(0.1, 0, null);
  assert.equal(cabin.rate, idle.rate);
  assert.ok(cabin.engine > 0 && cabin.cutoff < idle.cutoff);
  assert.equal(cabin.pan, 0);
  assert.equal(motor.sample(0.2, null, null).engine, 0);
});

test('passing taxi recedes, loses treble and shifts down in pitch', () => {
  const motor = new TaxiMotor();
  const sample = (t: number, distance: number) => motor.sample(t, null, {distance, pan: 0, speedKmh: 16});
  sample(0, 7);
  const near = sample(0.25, 5);
  let far = near;
  for (let i = 2; i <= 12; i++) far = sample(i / 4, 5 + i * 2);
  assert.ok(near.engine > far.engine && near.tyres > far.tyres && far.tyres > 0);
  assert.ok(near.cutoff > far.cutoff && near.rate > far.rate);
});

test('upshift lowers revs and holds the gear through small changes in speed', () => {
  const motor = new TaxiMotor();
  const before = motor.sample(0, 20, null);
  const after = motor.sample(0.1, 21, null);
  const steady = motor.sample(0.2, 20, null);
  assert.ok(after.rate < before.rate);
  assert.ok(Math.abs(steady.rate - after.rate) < 0.2);
});

test('скорость для звука совпадает с движением такси во дворе до полной остановки', () => {
  for (const t of [0.1, 0.24, 0.6, 0.8, 0.99]) {
    const dt = 0.0001;
    const a = courtyardPickup(t - dt), b = courtyardPickup(t + dt);
    const measured = Math.hypot(b.x - a.x, b.z - a.z) / (2 * dt * TAXI_ARRIVAL_SECONDS);
    assert.ok(Math.abs(courtyardPickup(t).speed - measured) < 0.001);
  }
  assert.equal(courtyardPickup(1).speed, 0);
});
