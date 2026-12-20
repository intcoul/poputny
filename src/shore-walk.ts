import { shoreBay, shoreSeat } from './taxi-parking.ts';

type Point = { x: number; y: number; z: number };

const clamp = (t: number) => Math.max(0, Math.min(1, t));
function ease(time: number) {
  const t = clamp(time);
  return t * t * (3 - 2 * t);
}
const nearestAngle = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function shoreWalk(start: Point, look: Point, elapsed: number) {
  const watchUntil = 3.6, turnDuration = 1.3, walkStart = watchUntil + turnDuration;
  const walkDuration = 4.5, sitDuration = 2.7;
  const walkTime = Math.max(0, elapsed - walkStart);
  const progress = clamp(walkTime / walkDuration);
  // A short ease at each end, with a steady, unhurried stride between them.
  const ramp = 0.35;
  const walking = walkTime < ramp ? walkTime ** 2 / (2 * ramp * (walkDuration - ramp))
    : walkTime > walkDuration - ramp ? 1 - Math.max(0, walkDuration - walkTime) ** 2 / (2 * ramp * (walkDuration - ramp))
    : (walkTime - ramp / 2) / (walkDuration - ramp);
  const sitting = ease((elapsed - walkStart - walkDuration) / sitDuration);
  const watchYaw = nearestAngle(look.y, Math.atan2(shoreBay.x - start.x, shoreBay.z - start.z));
  const seaYaw = nearestAngle(watchYaw, Math.atan2(shoreSeat.x - start.x, shoreSeat.z - start.z));
  const finalYaw = nearestAngle(seaYaw, -0.025);
  const turn = ease((elapsed - watchUntil) / turnDuration);
  const steps = progress * 5;
  return {
    // Hold the standing beach shot until the look back at the taxi is over.
    x: start.x + (shoreSeat.x - start.x) * walking,
    y: start.y + (1.65 - start.y) * ease(elapsed / 1.5) - 0.77 * sitting
      + Math.sin(steps * Math.PI * 2) * 0.008 * Math.sin(progress * Math.PI),
    z: start.z + (shoreSeat.z - start.z) * walking,
    yaw: look.y + (watchYaw - look.y) * ease(elapsed / 0.85)
      + (seaYaw - watchYaw) * turn + (finalYaw - seaYaw) * ease(progress),
    pitch: look.x * (1 - ease(elapsed / 1.2)) + 0.055 * sitting,
    step: elapsed >= walkStart && progress < 1 ? Math.floor(steps) : -1,
    done: sitting === 1,
  };
}
