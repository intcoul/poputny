import { Mesh, MeshBuilder, TransformNode, Vector3, VertexData, type Material, type Scene } from '@babylonjs/core';
import { trackX, yardLength } from './station-walk.ts';

type Track = keyof typeof trackX;
const parallelX = -4.5;
const gauge = 0.78;
export const sleeperPitch = 1.3;
export const firstSleeper = -430;
const outer = [111, 206] as const;
const middle = [206, 300] as const;
const crossover = [313, yardLength] as const;

// Give each turnout its own stretch of track. Ease into and out of a straight
// diagonal so the frog lies on a shallow approach, away from the next merge.
function remaining(d: number, [start, end]: readonly [number, number]) {
  const t = Math.max(0, Math.min(1, (d - start) / (end - start)));
  const ramp = 0.32;
  if (t <= ramp) return 1 - t * t / (2 * ramp * (1 - ramp));
  if (t >= 1 - ramp) return (1 - t) ** 2 / (2 * ramp * (1 - ramp));
  return (1 - t - ramp / 2) / (1 - ramp);
}

function centerX(track: Track, z: number) {
  if (track === 1) return 0;
  const d = Math.abs(z);
  return parallelX * remaining(d, crossover)
    + (trackX[2] - parallelX) * remaining(d, middle)
    + (track === 3 ? (trackX[3] - trackX[2]) * remaining(d, outer) : 0);
}

export function trackPose(track: Track, z: number) {
  return {
    x: centerX(track, z),
    yaw: Math.atan(centerX(track, z + 0.5) - centerX(track, z - 0.5))
  };
}

// A crossover has points at both ends. The other two branches each have one.
// 'side' is the side of the through line from which the branch approaches.
const junctions = [
  { track: 3, span: outer, through: trackX[2], side: -1 },
  { track: 2, span: middle, through: parallelX, side: -1 },
  { track: 2, span: crossover, through: parallelX, side: 1 },
  { track: 2, span: crossover, through: 0, side: -1 }
] as const;

export const switches = junctions.map(j => {
  // Locate the blades and crossing from the same centreline the train follows.
  function atGap(gap: number) {
    let a: number = j.span[0], b: number = j.span[1];
    for (let i = 0; i < 24; i++) {
      const m = (a + b) / 2;
      if (centerX(j.track, m) < j.through + j.side * gap) a = m;
      else b = m;
    }
    return (a + b) / 2;
  }
  return { ...j, tip: atGap(0.055), heel: atGap(0.41), frog: atGap(2 * gauge) };
});

// Batch ties, rail profiles and small fittings directly. Each end of a beam
// can have a different width, for the tapered blade and the nose of the frog.
function beams() {
  const cube = VertexData.CreateBox({ size: 1 });
  const positions: number[] = [], indices: number[] = [], uvs: number[] = [];
  function beam(x0: number, z0: number, x1: number, z1: number, y: number, height: number, width: number, endWidth = width) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (length < 0.00001) return;
    const c = (z1 - z0) / length, s = (x1 - x0) / length, base = positions.length / 3;
    for (const index of cube.indices!) indices.push(base + index);
    const p = cube.positions!;
    for (let i = 0; i < p.length; i += 3) {
      const end = p[i + 2] > 0, dx = p[i] * (end ? endWidth : width);
      positions.push((end ? x1 : x0) + dx * c, y + p[i + 1] * height, (end ? z1 : z0) - dx * s);
    }
    uvs.push(...cube.uvs!);
  }
  function box(x: number, y: number, z: number, w: number, h: number, depth: number) {
    beam(x, z - depth / 2, x, z + depth / 2, y, h, w);
  }
  function finish(name: string, parent: TransformNode, material: Material) {
    const mesh = new Mesh(name, parent.getScene());
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    const data = new VertexData();
    Object.assign(data, { positions, normals, indices, uvs });
    data.applyToMesh(mesh);
    mesh.parent = parent;
    mesh.material = material;
    mesh.isPickable = false;
    return mesh;
  }
  return { beam, box, finish };
}

export function buildTurnout(scene: Scene, station: TransformNode, steel: Material, wood: Material, wire: Material, gravel: Material) {
  const root = new TransformNode('Стрелочные горловины станции', scene);
  root.parent = station;
  const ties = beams(), extensions = beams(), heads = beams(), iron = beams();
  const blades: { mesh: Mesh; track: Track; diverted: boolean }[] = [];
  for (const direction of [-1, 1]) {
    for (const d of [130, 190, 250, 310, 370]) {
      const z = direction * d;
      const left = Math.min(parallelX, centerX(3, z)) - 4.5, right = 4;
      for (const x of [left, right]) iron.box(x, 2.9, z, 0.18, 8.2, 0.13);
      iron.box((left + right) / 2, 6.92, z, right - left, 0.16, 0.13);
      for (const x of new Set([0, parallelX, centerX(2, z), centerX(3, z)])) iron.box(x, 6.36, z, 0.035, 1.12, 0.035);
    }
    branch(3, direction, direction < 0 ? 70 : 110, outer[1]);
    branch(2, direction, direction < 0 ? 43 : 101, middle[1]);
    branch(2, direction, crossover[0], crossover[1]);
    for (const junction of switches) fittings(junction, direction);
  }

  function branch(track: Track, direction: number, start: number, end: number) {
    const points = switches.filter(j => j.track === track && j.tip > start && j.tip < end);
    const samples = [start, end, ...points.flatMap(j => [j.heel, j.frog])];
    for (let d = start + 1; d < end; d++) samples.push(d);
    samples.sort((a, b) => a - b);
    const path = samples.map(d => new Vector3(centerX(track, d), 5.8, direction * d));
    if (start !== crossover[0]) {
      const y = track === 2 ? -0.925 : -0.932;
      const bed = path.map(({ x, z }) => [new Vector3(x - 2, -1.3, z), new Vector3(x - 1.45, y, z), new Vector3(x + 1.45, y, z), new Vector3(x + 2, -1.3, z)]);
      const mesh = MeshBuilder.CreateRibbon('Щебень стрелочной горловины', { pathArray: bed, sideOrientation: Mesh.DOUBLESIDE }, scene);
      mesh.parent = root;
      mesh.material = gravel;
      mesh.isPickable = false;
    }
    for (const y of [5.8, 6.35]) {
      const cable = MeshBuilder.CreateTube('Контактная подвеска над стрелкой', { path: path.map(v => new Vector3(v.x, y, v.z)), radius: 0.011, tessellation: 5 }, scene);
      cable.parent = root;
      cable.material = wire;
      cable.isPickable = false;
    }
    for (let d = start + 6; d < end; d += 12) iron.box(centerX(track, d), 6.075, direction * d, 0.016, 0.55, 0.016);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], d = (samples[i - 1] + samples[i]) / 2;
      for (const side of [-1, 1]) {
        // The inside rail ends at the hinged blade. Let the stock rail blend
        // into the straight rail without laying another head on top of it.
        if (points.some(j => j.side * (d - j.heel) < 0 && (side !== j.side || j.side * (d - j.tip) < 0))) continue;
        const x0 = a.x + side * gauge, x1 = b.x + side * gauge;
        iron.beam(x0, a.z, x1, b.z, -0.825, 0.12, 0.045);
        iron.beam(x0, a.z, x1, b.z, -0.866, 0.024, 0.14);
        heads.beam(x0, a.z, x1, b.z, -0.763, 0.032, 0.072);
      }
    }
    for (let d = Math.ceil(start / sleeperPitch) * sleeperPitch; d < end; d += sleeperPitch) {
      const x = centerX(track, d), z = direction * d;
      // The outside branch supplies one long timber shared by both sidings.
      if (track === 2 && d < outer[1] && x - centerX(3, d) < 2.6) continue;
      if (track === 3 && centerX(2, d) - x < 2.6) {
        const right = centerX(2, d);
        ties.box((x + right) / 2, -0.898, z, 2.5 + right - x, 0.11, 0.23);
      } else if (start === crossover[0] || x > parallelX - 2.6) {
        // Extend the existing main-line sleepers without stacking a second
        // set on top. At the crossover the extension fits between both lines.
        const left = start === crossover[0] ? parallelX + 1.15 : x - 1.23;
        const right = start === crossover[0] ? -1.15 : parallelX - 1.15;
        if (right - left > 0.15) extensions.box((left + right) / 2, -0.92, z, right - left, 0.10, 0.19);
      } else {
        const yaw = trackPose(track, z).yaw, dx = 1.225 * Math.cos(yaw), dz = 1.225 * Math.sin(yaw);
        ties.beam(x - dx, z + dz, x + dx, z - dz, -0.899, 0.11, 0.23);
      }
    }
  }

  function fittings(j: typeof switches[number], direction: number) {
    const { through, side, track, tip, heel, frog } = j;
    const z = direction * tip, outward = direction * side;
    // Drive on the clear side of the sleeper ends, linked to both blades.
    const motor = through - side * 1.72;
    ties.box(motor, -1.035, z, 0.75, 0.25, 1.08);
    iron.box(motor, -0.78, z, 0.62, 0.31, 0.94);
    heads.box(motor, -0.615, z, 0.64, 0.055, 0.96);
    iron.box(motor, -0.579, z, 0.035, 0.02, 0.92);
    for (const dz of [-0.28, 0.28]) iron.box(through - side * 0.52, -0.834, z + dz, 2.48, 0.046, 0.054);
    for (const diverted of [false, true]) {
      const pair = beams();
      for (const rail of [-1, 1]) {
        const closed = diverted ? rail === -side : rail === side;
        const nose = through + rail * (gauge - (closed ? 0.048 : 0.166));
        const hinge = through + rail * gauge + (rail === -side ? side * 0.41 : -side * 0.045);
        pair.beam(nose, z, hinge, direction * heel, -0.776, 0.060, 0.012, 0.071);
      }
      blades.push({ mesh: pair.finish('Остряки стрелочного перевода', root, steel), track, diverted });
    }
    // Flared check rails beside the opposite wheels, wing rails and a
    // tapered crossing nose on a common cast base at the rail intersection.
    const f = direction * frog, cross = through + side * gauge;
    iron.box(cross, -0.83, f, 0.53, 0.055, 3.8);
    for (const branch of [false, true]) {
      const x = (t: number) => branch ? centerX(track, frog + t) : through;
      const sign = branch ? side : -side;
      const guard = (t: number) => x(t) + sign * (Math.abs(t) > 2.1 ? 0.54 : 0.65);
      for (const [a, b] of [[-2.7, -2], [-2, 2], [2, 2.7]]) {
        heads.beam(guard(a), f + direction * a, guard(b), f + direction * b, -0.779, 0.077, 0.055);
      }
      const wing = (t: number) => x(t) - sign * (gauge - 0.108);
      heads.beam(wing(-1.65), f - 1.65 * direction, wing(1.65), f + 1.65 * direction, -0.777, 0.062, 0.055);
    }
    heads.beam(cross, f, cross + side * 0.095, f + outward * 1.42, -0.756, 0.026, 0.01, 0.12);
  }

  ties.finish('Шпалы и переводные брусья', root, wood);
  heads.finish('Головки рельсов, крестовины и контррельсы', root, steel);
  iron.finish('Приводы стрелок, рельсовые основания и порталы', root, wire);
  const common = extensions.finish('Удлинение шпал сквозных путей', root, wood);
  let selected: Track | undefined;
  function select(track: Track, stationDistance: number) {
    // The main sleepers scroll in mirrored route coordinates, the extensions
    // are station-local. Align the two grids for this station in either direction.
    const phase = stationDistance - firstSleeper;
    common.position.z = phase - Math.round(phase / sleeperPitch) * sleeperPitch;
    if (selected === track) return;
    selected = track;
    for (const blade of blades) blade.mesh.setEnabled(blade.diverted === (track >= blade.track));
  }
  select(1, 0);
  return { select };
}
