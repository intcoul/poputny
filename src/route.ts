import { STOPS } from './content.ts';

export const trainRouteCruiseSpeed = 1.35;
export const routeSceneryScale = trainRouteCruiseSpeed / 16.5;
const metresPerMinute = trainRouteCruiseSpeed * 60;

// Speeds are fractions of the nominal cruise speed. Brake before the platform,
// then cover the last few metres at walking pace. Integrating the same curve
// for every frame keeps skips, audio, scenery and restored games in sync.
const accelerationTime = 3;
const brakingTime = 4;
const coastingTime = 1.5;
const platformSpeed = 0.16;
const stations = [{ name: STOPS[0].name, distance: 0 }];
const legs = STOPS.slice(1).map((stop, index) => {
  const departure = STOPS[index].departure;
  const duration = stop.arrival - departure;
  const start = stations[index].distance;
  const length = duration - accelerationTime;
  const end = start + length * metresPerMinute;
  stations.push({ name: stop.name, distance: end });

  // Solve the trapezoid area for cruise speed. This keeps the station and
  // landmark positions, timetable and initial acceleration unchanged.
  const span = duration - (brakingTime + coastingTime) / 2;
  const area = length - platformSpeed * brakingTime / 2;
  const cruise = 2 * area / (span + Math.sqrt(span ** 2 - 2 * accelerationTime * area));
  const ramp = accelerationTime * cruise;
  const brakingRate = (cruise - platformSpeed) / (brakingTime - coastingTime);
  return { departure, arrival: stop.arrival, ramp, cruise, brakingRate, start, end };
});

export function nearestRouteStation(distance: number) {
  return stations.reduce((nearest, station) =>
    Math.abs(station.distance - distance) < Math.abs(nearest.distance - distance) ? station : nearest);
}

export function trainRouteSpeed(minute: number): number {
  const leg = legs.find(leg => minute > leg.departure && minute < leg.arrival);
  if (!leg) return 0;
  const remaining = leg.arrival - minute;
  if (remaining <= coastingTime) return trainRouteCruiseSpeed * platformSpeed * remaining / coastingTime;
  if (remaining <= brakingTime) return trainRouteCruiseSpeed * (platformSpeed + leg.brakingRate * (remaining - coastingTime));
  return trainRouteCruiseSpeed * Math.min(leg.cruise, (minute - leg.departure) / accelerationTime);
}

const coastDistance = platformSpeed * coastingTime / 2;

export function trainRouteDistance(minute: number): number {
  for (const { departure, arrival, ramp, cruise, brakingRate, start, end } of legs) {
    if (minute <= departure) return start;
    if (minute >= arrival) continue;
    const elapsed = minute - departure;
    const remaining = arrival - minute;
    if (elapsed < ramp) return start + metresPerMinute * elapsed ** 2 / (2 * accelerationTime);
    if (remaining <= coastingTime) return end - metresPerMinute * platformSpeed * remaining ** 2 / (2 * coastingTime);
    if (remaining <= brakingTime) {
      const t = remaining - coastingTime;
      return end - metresPerMinute * (coastDistance + platformSpeed * t + brakingRate * t ** 2 / 2);
    }
    return start + metresPerMinute * cruise * (elapsed - ramp / 2);
  }
  return stations.at(-1)!.distance;
}

export function trainRouteMinute(distance: number): number {
  distance = Math.max(0, distance);
  for (const { departure, arrival, ramp, cruise, brakingRate, start, end } of legs) {
    if (distance > end) continue;
    const travelled = (distance - start) / metresPerMinute;
    const remaining = (end - distance) / metresPerMinute;
    if (travelled < ramp * cruise / 2) return departure + Math.sqrt(2 * accelerationTime * travelled);
    if (remaining <= coastDistance) return arrival - Math.sqrt(2 * coastingTime * remaining / platformSpeed);
    if (remaining <= coastDistance + (platformSpeed + cruise) * (brakingTime - coastingTime) / 2) {
      const speed = Math.sqrt(platformSpeed ** 2 + 2 * brakingRate * (remaining - coastDistance));
      return arrival - coastingTime - (speed - platformSpeed) / brakingRate;
    }
    return departure + travelled / cruise + ramp / 2;
  }
  return STOPS.at(-1)!.arrival;
}

// Segment numbers are shared by the terrain, river banks and scenery meshes.
export const tunnelStart = 8500;
export const viaductSegment = 137;
export const riverVistas = new Map([
  [41, 'Речная пристань'], [45, 'Речной железный мост'],
  [69, 'Лодочные сараи'], [73, 'Насосная у воды'], [147, 'Маяк на водохранилище']
]);
export const routeVistas = new Map([
  ...riverVistas,
  [3, 'Локомотивное депо'], [5, 'Сортировочный парк'], [4, 'Спящий жилой квартал'],
  [10, 'Дачи и теплицы'], [14, 'Молочная ферма'], [17, 'Зерновой элеватор'], [20, 'Стога у просёлка'],
  [23, 'Дом обходчика'], [28, 'Лесопилка на просеке'], [32, 'Лесная пожарная вышка'], [36, 'Тихая лесная платформа'],
  [79, 'Степная высоковольтная линия'], [85, 'Старая ветряная мельница'], [91, 'Одинокий полустанок'],
  [97, 'Посёлок на склоне'], [115, 'Дорога на подпорной стене'], [120, 'Горная противообвальная галерея'],
  [125, 'Горная метеостанция'], [viaductSegment, 'Каменный виадук'], [157, 'Канатная дорога'],
  [167, 'Горная обсерватория'], [177, 'Товарный двор станции'], [181, 'Промышленная окраина']
]);

// Both sides of the railway and the skyline follow the same city boundary.
// The first 525 m take about 28 seconds including acceleration.
export function cityDistance(z: number) {
  return Math.min(Math.abs(z), Math.abs(stations.at(-1)!.distance - z));
}

export function cityDensity(z: number) {
  return Math.max(0, Math.min(1, (525 - cityDistance(z)) / 370));
}

export function trainRouteBiome(minute: number): string {
  if (minute < 128) return 'city';
  if (minute < 138) return 'fields';
  if (minute < 153) return 'forest';
  if (minute < 162) return 'river';
  if (minute < 213) return 'forest';
  if (minute < 218) return 'fields';
  if (minute < 248) return 'river';
  if (minute < 262) return 'steppe';
  if (minute < 270) return 'hills';
  if (minute < 304) return 'mountains';
  if (minute < 315) return 'hills';
  if (minute < 324) return 'mountains';
  if (minute < 334) return 'river';
  if (minute < 353) return 'mountains';
  return 'city';
}
