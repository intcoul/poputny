// The pickup position leaves room behind the bag for the rubber strips to fall.
export const beltStart = -24.5;
export const beltEnd = -21.05;
export const stripLength = 0.76;
export const curtainPositions = [-23.97, -22.03];

// The bag pushes each hanging strip forward. Its bottom edge must clear the
// trailing side before it can swing down, even when restoring a scan mid-frame.
export function stripAngle(distance: number, strip: number) {
  const lane = Math.abs(strip - 3);
  if (lane > 2) return 0;
  // Only the three central strips touch the handles. Include the thickness
  // of the rubber and a small margin around the fittings on the bag.
  const halfDepth = 0.16;
  const drop = 0.78 - (lane < 2 ? 0.44 : 0.31);
  const reach = Math.sqrt(stripLength ** 2 - drop ** 2);
  const release = Math.max(0, Math.min(1, (distance - halfDepth - reach) / 0.13));
  const push = Math.max(0, Math.min(reach, distance + halfDepth));
  return -Math.atan2(push, drop) * (1 - release * release * (3 - 2 * release));
}
