// Station coordinates. The same x,z can be on a platform or in the passage below.
const stairs = [5.6, -10.5, -22.5];
export function stationTrack(name: string): 1 | 2 | 3 {
  if (name === 'Речная' || name === 'Белогорье') return 2;
  if (name === 'Тихий Бор') return 3;
  return 1;
}

export const yardLength = 390;
export const trackX = { 1: 0, 2: -16.5, 3: -28.5 } as const;
const track = trackX[2];

export function mainPlatformSections(left: number, right: number, near: number, far: number) {
  return [[left, right, near, 13], [left, 4, 13, 24], [7.2, right, 13, 24], [left, right, 24, far]];
}

export function stationFloor(x: number, z: number, previous: number, occupiedTrack = 1): number | null {
  const reachable = (height: number) => Math.abs(previous - height) <= 0.22 ? height : null;
  let stairDistance = Infinity;
  for (const center of stairs) stairDistance = Math.min(stairDistance, Math.abs(x - center));

  // Below the platforms only the transverse hall and the three flights connect.
  if (previous < -4.25 && x >= -23.84 && x <= 6.94 && z >= 24.22 && z <= 27.14) return -4.5;
  if (stairDistance <= 1.17 && z >= 12.78 && z <= 24.23 && (z < 24 || previous < -4.25)) {
    return reachable(-4.5 * Math.max(0, Math.min(1, (z - 13) / 11)));
  }
  if (stairDistance < 1.84 && z >= 12.78 && z <= 24.22) return null;

  if (x >= (z < -30 ? 2.95 : 2.7) && x <= (z < -30 ? 15.4 : 13.4) && z >= -59 && z <= 65) {
    return reachable(0);
  }
  if (z < -11.6 || z > 69.6) {
    return z >= -19.6 && z < -11.6 && Math.abs(x + 22.5) <= 3.55 ? reachable(0) : null;
  }

  // Both island platforms have steps down to the empty siding at the far end.
  const offset = Math.abs(x - track);
  if (occupiedTrack === 2 && (offset < 2.45 || (offset < 4 && z >= 59.8 && z <= 65.2))) return null;
  if (offset <= 1.98) return reachable(-0.9);
  if (z >= 63.22 && z <= 64.78 && offset <= 3.55) return reachable(-0.9);
  if (z >= 59.8 && z <= 63.23 && offset >= 2.43 && offset <= 3.55) {
    return reachable(-0.9 * Math.max(0, Math.min(1, (z - 60) / 3)));
  }
  if (offset < 4 && z >= 59.8 && z <= 65.2) return null;
  return offset >= 2.45 && offset <= 9.55 ? reachable(0) : null;
}

export function platformPlace(x: number, height: number) {
  if (height < -1 || (height < 0 && Math.abs(x - track) > 4)) return 'Подземный переход';
  if (height < 0) return 'Запасной путь';
  if (x < track) return 'Платформа 3';
  if (x < 0) return 'Платформа 2';
  return 'Перрон';
}

export function restoredPlatformX(x: number, z: number, doorOpen: boolean) {
  if (Math.abs(z + 10.7) >= 0.4) return x;
  // Old saves can be in the air between the third platform and the former train.
  // Keep visitors on that island unless they were actually crossing the gap.
  if (x >= -27.5 && x < -26.05) return 3.1;
  if (!doorOpen && x >= 1 && x < 2.7) return 3.1;
  return x;
}
