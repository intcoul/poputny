export const cabinCenter = 0.7;
export const tableDepth = 0.68;
export const berthOffset = 0.86;
export const berthDepth = 0.74;

// In the narrow gap the passenger turns sideways. Keep the normal clearance
// in front of the table, but allow the camera between the actual edges.
const tableEdge = tableDepth / 2 + 0.025;
const berthEdge = berthOffset - berthDepth / 2 - 0.025;
const front = -0.81 + 0.17;

export function cabinFurnitureBlocks(x: number, z: number) {
  const offset = Math.abs(z - cabinCenter);
  return (x < front && offset < tableEdge) ||
    (x < 0.625 && offset > berthEdge && offset < 1.42);
}

// Guide a glancing approach around the corner over several steps. Walking
// straight into the middle still stops the player in front of the table.
export function cabinStepZ(x: number, z: number, dx: number) {
  const offset = z - cabinCenter;
  const d = Math.abs(offset);
  if (dx >= 0 || x + dx >= front || d < 0.23 || d >= tableEdge || x < front) return z;
  return z + Math.sign(offset) * Math.min(-dx, (tableEdge + berthEdge) / 2 - d);
}
