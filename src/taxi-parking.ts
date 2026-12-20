// Coordinates relative to the station entrance. Both taxis use the same bay.
export const taxiBay = { x: 11.4, z: -43 };
export const stationOrigin = { x: -265.5, z: 592 };
export const cityJoin = { x: 53, z: -285 };
export const taxiRideSeconds = 120;
export const TAXI_ARRIVAL_SECONDS = 15;
export const stationPickupLength = 220 + taxiBay.z;
// City asphalt ends at z=510. Keep 175 m of open road between town and the shore.
export const shoreOriginZ = 685;

// Cruise until the last quarter of the approach, then brake to rest.
export function pickupProgress(progress: number) {
  const t = Math.min(1, Math.max(0, progress));
  return t < 0.75 ? t / 0.875 : 1 - (1 - t) ** 2 / 0.4375;
}

// Derivative of pickupProgress, in metres per second along the approach.
export function pickupSpeed(progress: number, length: number) {
  return length / (0.875 * TAXI_ARRIVAL_SECONDS) * Math.max(0, Math.min(1, 4 * (1 - progress)));
}

export function bayApproach(z: number) {
  const t = Math.max(0, Math.min(1, (z + 61) / 14));
  const offset = taxiBay.x - 7.5;
  return {
    x: 7.5 + offset * t * t * (3 - 2 * t),
    z,
    yaw: Math.atan(offset * 6 * t * (1 - t) / 14)
  };
}

// A slow U-turn out of the bay, followed by acceleration down the outbound lane.
const outboundLane = 4.5;
const radius = (taxiBay.x - outboundLane) / 2;

// Keep the city clear of the railway. The road mesh and the driver share this bend.
export function cityApproachLane(z: number) {
  const t = Math.max(0, Math.min(1, (-140 - z) / 80));
  const delta = cityJoin.x - outboundLane;
  return {
    x: outboundLane + delta * t * t * (3 - 2 * t),
    yaw: -Math.PI - Math.atan(delta * 6 * t * (1 - t) / 80)
  };
}

export function courtyardPickup(progress: number) {
  const radius = 7;
  const first = 24;
  const bend = Math.PI * radius / 2;
  const length = first + bend + 89;
  const distance = pickupProgress(progress) * length;
  const angle = Math.min(Math.PI / 2, Math.max(0, (distance - first) / radius));
  return {
    x: -27.6 + Math.min(0, distance - first) + radius * Math.sin(angle),
    z: -94 + radius * (1 - Math.cos(angle)) + Math.max(0, distance - first - bend),
    yaw: Math.PI / 2 - angle,
    speed: pickupSpeed(progress, length),
    distance
  };
}

// Include a small walking clearance around the body, even while it turns.
export function insideTaxi(x: number, z: number, car: { x: number; z: number }, yaw: number) {
  const dx = x - car.x, dz = z - car.z;
  const across = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return Math.abs(across) < 1.18 && along > -2.56 && along < 3.17;
}
const turnZ = -39;
const straight = turnZ - taxiBay.z;
const turnEnd = straight + Math.PI * radius;
const turnSeconds = 6;
const turnSpeed = turnEnd / (turnSeconds - 1);
const accelerationSeconds = 5;
const cruise = 15;
const acceleration = (cruise - turnSpeed) / accelerationSeconds;
const accelerationDistance = (cruise + turnSpeed) * accelerationSeconds / 2;
export const joinSeconds = turnSeconds + accelerationSeconds
  + (turnZ - cityJoin.z - accelerationDistance) / cruise;

export function leavingBay(seconds: number) {
  const time = Math.max(0, seconds);
  // Ease away from rest over two seconds, then keep a steady speed through the turn.
  const afterTurn = Math.max(0, time - turnSeconds);
  const accelerating = Math.min(accelerationSeconds, afterTurn);
  const distance = time < 2 ? turnSpeed * time * time / 4
    : time < turnSeconds ? turnSpeed * (time - 1)
    : turnEnd + turnSpeed * accelerating + acceleration * accelerating ** 2 / 2
      + cruise * (afterTurn - accelerating);
  const speed = time < turnSeconds ? turnSpeed * Math.min(1, time / 2) : turnSpeed + acceleration * accelerating;
  if (distance < straight) return { x: taxiBay.x, z: taxiBay.z + distance, yaw: 0, distance, speed };
  if (distance >= turnEnd) {
    const z = turnZ - (distance - turnEnd);
    return { ...cityApproachLane(z), z, distance, speed };
  }
  const angle = (distance - straight) / radius;
  return {
    x: taxiBay.x - radius * (1 - Math.cos(angle)),
    z: turnZ + radius * Math.sin(angle),
    yaw: -angle, distance, speed
  };
}

// Match the reference shot: taxi on the apron to the right, passenger on
// the seaward sand. The exit cuts straight to this standing composition.
export const shoreBay = { x: 3.5, z: -8 };
export const shoreExit = { x: 0, y: 1.65, z: 0 };
export const shoreSeat = { x: 0, z: 3.65 };

export function shoreApproach(z: number) {
  const t = Math.max(0, Math.min(1, (z + 34) / (shoreBay.z + 34)));
  const slope = shoreBay.x * 6 * t * (1 - t) / (shoreBay.z + 34);
  return { x: shoreBay.x * t * t * (3 - 2 * t), yaw: Math.atan(slope) };
}

export function shoreDeparture(seconds: number) {
  // Slip into the road lane while still on the wide apron. Staying at the
  // bay's x=3.5 would put half the car beyond the narrower road's right edge.
  const t = Math.max(0, seconds - 1.2);
  const distance = Math.min(78, t * 12);
  const laneX = 0.75, mergeLength = 14;
  const merge = Math.min(1, distance / mergeLength);
  const lateralSlope = (shoreBay.x - laneX) * 6 * merge * (1 - merge) / mergeLength;
  return {
    x: shoreBay.x + (laneX - shoreBay.x) * merge * merge * (3 - 2 * merge),
    z: shoreBay.z - distance,
    yaw: Math.PI + Math.atan(lateralSlope), distance,
    speed: t > 0 && distance < 78 ? 12 * Math.hypot(1, lateralSlope) : 0,
    done: seconds >= 8,
  };
}
