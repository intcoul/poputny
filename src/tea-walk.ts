import { Vector3, type TransformNode, type UniversalCamera } from '@babylonjs/core';
import { cabinCenter } from './cabin-passage.ts';

const fillingStart = 12.6;
const fillingEnd = fillingStart + 7;
const walkSeconds = 32.2;
export const teaPackingSeconds = 9;
export const brewSeconds = teaPackingSeconds + walkSeconds;

export type BrewPose = {
  lift: number;
  atBoiler: number;
  pourTime: number;
  packing: { time: number; bag: Vector3 } | null;
};

function ease(t: number, a: number, b: number) {
  const v = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return v * v * (3 - 2 * v);
}

// Accelerate at the ends but keep a steady walking speed down the aisle.
function walk(t: number, duration: number) {
  const ramp = Math.min(0.36, duration / 3);
  const s = Math.min(duration, Math.max(0, t));
  if (s < ramp) return s * s / (2 * ramp * (duration - ramp));
  if (s > duration - ramp) return 1 - (duration - s) ** 2 / (2 * ramp * (duration - ramp));
  return (s - ramp / 2) / (duration - ramp);
}

export function teaWalk(
  camera: UniversalCamera, luggage: TransformNode, openLuggage: (openness: number) => void,
  steps: () => void, pour: () => void
) {
  const start = camera.position.clone(), look = camera.rotation.clone();
  const elbow = new Vector3(-0.34, 1.57, start.z < cabinCenter ? cabinCenter - 0.28 : cabinCenter + 0.28);
  if (start.x > -0.34) elbow.set(Math.min(start.x, 0.42), 1.64, cabinCenter);
  const threshold = new Vector3(0.38, 1.64, cabinCenter);
  const aisle = new Vector3(1.17, 1.64, cabinCenter);
  const tap = new Vector3(1.35, 1.44, -8.94);
  const along = new Vector3(1.17, 1.64, -8.48);
  const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const shelf = luggage.position.clone();
  const overRail = shelf.add(new Vector3(0, 0.145, 0.76));
  const workPosition = new Vector3(-0.74, 0.91, cabinCenter - 0.17);
  const workView = new Vector3(0.10, 1.64, cabinCenter + 0.48);
  const lookAt = new Vector3();
  let last = 0, distance = 0;

  return (elapsed: number): BrewPose => {
    if (elapsed < teaPackingSeconds) {
      // Raise the bag over the shelf guard, then lower it into view above the table.
      const slide = ease(elapsed, 0.75, 1.60) * (1 - ease(elapsed, 8.0, 8.72));
      const lower = ease(elapsed, 1.60, 2.58) * (1 - ease(elapsed, 7.35, 8.0));
      Vector3.LerpToRef(shelf, overRail, slide, luggage.position);
      Vector3.LerpToRef(luggage.position, workPosition, lower, luggage.position);
      openLuggage(ease(elapsed, 2.58, 3.35) * (1 - ease(elapsed, 6.66, 7.30)));

      const turnToBag = ease(elapsed, 0, 0.88) * (1 - ease(elapsed, 8.28, teaPackingSeconds));
      Vector3.LerpToRef(start, workView, ease(elapsed, 0.75, 2.4) * (1 - ease(elapsed, 7.55, teaPackingSeconds)), camera.position);
      lookAt.copyFrom(luggage.position);
      lookAt.y += 0.21;
      const focus = lower * 0.68;
      lookAt.x += (-1.0 - lookAt.x) * focus;
      lookAt.y += (1.24 - lookAt.y) * focus;
      lookAt.z += (cabinCenter - lookAt.z) * focus;
      const dx = lookAt.x - camera.position.x, dz = lookAt.z - camera.position.z;
      const yaw = Math.atan2(dx, dz);
      const pitch = Math.atan2(camera.position.y - lookAt.y, Math.hypot(dx, dz));
      camera.rotation.set(
        look.x + (pitch - look.x) * turnToBag,
        look.y + turn(look.y, yaw) * turnToBag,
        look.z * (1 - turnToBag)
      );
      return { lift: 0, atBoiler: 0, pourTime: 0, packing: { time: elapsed, bag: luggage.position } };
    }

    luggage.position.copyFrom(shelf);
    openLuggage(0);
    const time = elapsed - teaPackingSeconds;
    const returning = time >= fillingEnd;
    const t = returning ? walkSeconds - time : time;
    const previous = camera.position.clone();
    const pos = camera.position;
    if (t < 2.8) Vector3.LerpToRef(start, elbow, walk(t - 1.25, 1.55), pos);
    else if (t < 3.55) Vector3.LerpToRef(elbow, threshold, walk(t - 2.8, 0.75), pos);
    else if (t < 4.45) Vector3.LerpToRef(threshold, aisle, walk(t - 3.55, 0.9), pos);
    else if (t < 10.35) Vector3.LerpToRef(aisle, along, walk(t - 4.45, 5.9), pos);
    else Vector3.LerpToRef(along, tap, ease(t, 10.35, 11.4), pos);
    const doorYaw = returning ? -Math.PI / 2 : Math.PI / 2;
    const aisleYaw = returning ? 0 : Math.PI;
    const atDoor = ease(t, 1.32, 3.45), inAisle = ease(t, 3.75, 4.95), atTap = ease(t, 10, 11.42);
    camera.rotation.y = look.y + turn(look.y, doorYaw) * atDoor +
      turn(doorYaw, aisleYaw) * inAisle + turn(aisleYaw, -1.32) * atTap;
    camera.rotation.x = look.x + (0.15 - look.x) * atDoor + 0.38 * atTap;
    camera.rotation.z = look.z * (1 - atDoor);
    distance += Math.hypot(pos.x - previous.x, pos.z - previous.z);
    if (distance >= 0.82) { steps(); distance %= 0.82; }
    pos.y += 0.013 * Math.sin(distance * 2 * Math.PI / 0.82) * atDoor * (1 - atTap);
    if (last < fillingStart + 2 && time >= fillingStart + 2) pour();
    last = time;
    if (time >= walkSeconds) { pos.copyFrom(start); camera.rotation.copyFrom(look); }
    return {
      lift: ease(t, 0, 1.25),
      atBoiler: ease(t, 11.4, fillingStart),
      pourTime: Math.max(0, Math.min(7, time - fillingStart)),
      packing: null
    };
  };
}
