import type { ExteriorTaxi } from './world-contract';

// A small automatic sedan. Leave room between the upshift and downshift
// points so a rounded speed near a threshold cannot make the engine hunt.
export class TaxiMotor {
  private gear = 0;
  private distance: number | null = null;
  private speed = 0;
  private time = -1;
  private load = 0;
  private radialSpeed = 0;

  sample(now: number, cabinKmh: number | null, outside: ExteriorTaxi | null) {
    const cabin = cabinKmh !== null;
    const distance = !cabin && outside ? outside.distance : null;
    const speed = Math.max(0, cabinKmh ?? outside?.speedKmh ?? 0);
    const dt = now - this.time;
    const continuous = this.time >= 0 && dt > 0 && dt < 0.5 && (distance === null) === (this.distance === null);
    const smooth = continuous ? 1 - Math.exp(-dt / 0.35) : 1;
    const acceleration = continuous ? (speed - this.speed) / dt : 0;
    this.load += smooth * (acceleration - this.load);
    const radial = continuous && distance !== null ? (distance - this.distance!) / dt : 0;
    this.radialSpeed += smooth * (Math.max(-18, Math.min(18, radial)) - this.radialSpeed);
    this.time = now;
    this.speed = speed;
    this.distance = distance;

    if (!continuous) this.gear = 0;
    const shifts = [20, 38, 62];
    while (speed > shifts[this.gear]) this.gear++;
    while (this.gear && speed < shifts[this.gear - 1] - 6) this.gear--;
    const pull = Math.min(1, Math.max(0, this.load / 10));
    const coast = Math.min(1, Math.max(0, -this.load / 8));
    const rolling = Math.min(1, speed / 50);
    const revs = speed * [0.057, 0.033, 0.021, 0.015][this.gear];
    const rate = (1 + Math.min(1.75, revs) * (1 - 0.34 * coast) + 0.17 * pull)
      * 343 / (343 + this.radialSpeed);
    const proximity = distance === null ? 0 : 1 / (1 + (distance / 12) ** 1.65);
    const engine = (cabin ? 0.18 : 0.26 * proximity) * (1 + 0.16 * rolling + 0.26 * pull - 0.14 * coast);
    return {
      rate, engine,
      cutoff: cabin ? 570 + 140 * pull : 1200 + 6800 * proximity,
      pan: cabin ? 0 : (outside?.pan ?? 0) * 0.85,
      tyres: proximity * rolling * 0.23
    };
  }
}
