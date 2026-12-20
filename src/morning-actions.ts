import { UniversalCamera, Vector3 } from '@babylonjs/core';

export type MorningAction = 'wash' | 'dress' | 'wake' | 'rise';
export const bedsideShade = new Vector3(-0.79, 1, -1.58);

// The eyelids take 1.2 seconds to open in style.css.
const windowHoldEnd = 1.2 + 1;
const lampTurnEnd = windowHoldEnd + 3;
const lampSwitchTime = lampTurnEnd + 0.5;

export function ease(t: number, a: number, b: number) {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

export function morningActions(camera: UniversalCamera) {
  const origin = new Vector3(), rotation = new Vector3();
  const sink = new Vector3(5.61, 1.64, -2.10);
  const standing = new Vector3(5.69, 1.55, -2.10);
  const leaning = new Vector3(6.04, 1.14, -2.10);
  const towel = new Vector3(4.85, 1.64, -1.49);
  let seconds = 0, approach = 0, length = 0, walked = 0;
  let path: Vector3[] = [];
  const drying = () => Math.max(0, Math.min(1, (seconds - approach - 6.05) / 3.65));
  function begin(action: MorningAction) {
    seconds = walked = length = 0;
    origin.copyFrom(camera.position);
    rotation.copyFrom(camera.rotation);
    if (action !== 'wash') return;
    path = [origin];
    if (origin.x < 3.8) path.push(new Vector3(3.85, 1.64, -1.85));
    if (origin.x < 4.45) path.push(new Vector3(4.55, 1.64, -1.90));
    path.push(sink);
    for (let i = 1; i < path.length; i++) length += Vector3.Distance(path[i - 1], path[i]);
    approach = Math.max(0.65, length / 1.15);
  }
  function update(action: MorningAction, dt: number) {
    seconds += dt;
    if (action === 'wake' || action === 'rise') {
      // The first press only turns the head. The second starts the rise from rest.
      const rising = action === 'rise';
      const turn = rising ? ease(seconds, 0, 1.4) : ease(seconds, windowHoldEnd, lampTurnEnd);
      const sit = rising ? ease(seconds, 0, 1.05) : 0;
      const edge = rising ? ease(seconds, 0.75, 2.05) : 0;
      const stand = rising ? ease(seconds, 1.75, 2.65) : 0;
      camera.position.set(
        origin.x + (-0.8 - origin.x) * edge,
        origin.y + (1.24 - origin.y) * sit + 0.4 * stand,
        origin.z + (-0.65 - origin.z) * sit
      );

      const dx = bedsideShade.x - camera.position.x, dz = bedsideShade.z - camera.position.z;
      const lampYaw = Math.atan2(dx, dz) - rotation.y;
      const lampPitch = Math.atan2(camera.position.y - bedsideShade.y + 0.14, Math.hypot(dx, dz));
      camera.rotation.set(rotation.x + (lampPitch - rotation.x) * turn,
        rotation.y + Math.atan2(Math.sin(lampYaw), Math.cos(lampYaw)) * turn,
        rotation.z * (1 - turn));
      return seconds >= (rising ? 2.65 : lampSwitchTime);
    }
    if (action === 'dress') return seconds >= 1.8;
    const t = seconds - approach;
    if (t < 0) {
      const u = ease(seconds, 0, approach);
      walked = length * u;
      let remaining = walked;
      for (let i = 1; i < path.length; i++) {
        const span = Vector3.Distance(path[i - 1], path[i]);
        if (remaining > span) { remaining -= span; continue; }
        Vector3.LerpToRef(path[i - 1], path[i], remaining / Math.max(span, 0.001), camera.position);
        break;
      }
      camera.position.y += 0.022 * Math.sin(walked * 10) * Math.sin(Math.PI * u);
      const yaw = Math.PI / 2 - rotation.y;
      camera.rotation.set(rotation.x + (0.72 - rotation.x) * u,
        rotation.y + Math.atan2(Math.sin(yaw), Math.cos(yaw)) * u, rotation.z * (1 - u));
      return false;
    }
    const align = ease(t, 0, 1.1) * (1 - ease(t, 3.8, 4.9));
    const lean = ease(t, 1.05, 2.45) * (1 - ease(t, 2.8, 3.98));
    Vector3.LerpToRef(sink, standing, align, camera.position);
    Vector3.LerpToRef(camera.position, leaning, lean, camera.position);
    const turn = ease(t, 4.4, 5.85);
    const walk = ease(t, 4.85, 6.05);
    walked = length + walk * Vector3.Distance(sink, towel);
    Vector3.LerpToRef(camera.position, towel, walk, camera.position);
    camera.position.y += 0.021 * Math.sin(10 * walk) * Math.sin(Math.PI * walk);
    const wipe = ease(t, 6.05, 7.12) * (1 - ease(t, 8.09, 9.12));
    const straighten = ease(t, 9.10, 9.70);
    camera.rotation.set(0.72 + 0.14 * align + 0.12 * lean - 0.13 * turn - 0.27 * wipe - 0.51 * straighten,
      Math.PI / 2 - 1.92 * turn, 0);
    return drying() >= 1;
  }
  return {
    begin, update,
    get steps() { return Math.floor((walked + 0.27) / 0.63); },
    get water() { return seconds - approach >= 0.55 && seconds - approach < 4.1; },
    get eyesClosed() { return seconds - approach >= 1.16 && seconds - approach < 2.85; },
    get drying() { return drying(); },
    get squint() { return ease(drying(), 0.19, 0.31) * (1 - ease(drying(), 0.55, 0.68)); },
    get dressing() { return Math.min(1, seconds / 1.8); }
  };
}
