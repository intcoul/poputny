import { type Mesh, Quaternion, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';

function blend(y: number, a: number, b: number) {
  const t = Math.max(0, Math.min(1, (y - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Harper is unrigged. Pose each copy in its own geometry before batching.
export function poseConductor(mesh: Mesh, seated: boolean) {
  const source = mesh.getVerticesData(VertexBuffer.PositionKind);
  const indices = mesh.getIndices();
  if (!source || !indices) return;
  mesh.makeGeometryUnique();
  const points = Float32Array.from(source);
  // Separate the sleeves, cuffs and hands from the jacket below the shoulders.
  // The model has one hanging arm and one bent across the front of the suit.
  const neighbours = Array.from({ length: points.length / 3 }, () => [] as number[]);
  for (let i = 0; i < indices.length; i++) {
    neighbours[indices[i]].push(indices[i % 3 === 2 ? i - 2 : i + 1]);
  }
  const seen = new Set<number>(), bent = new Set<number>(), hanging = new Set<number>();
  for (let i = 0; i < neighbours.length; i++) {
    if (seen.has(i) || source[3*i+1] >= 1.19) continue;
    const part = new Set([i]);
    let minX = Infinity, minY = Infinity, maxX = -Infinity;
    for (const v of part) {
      seen.add(v);
      minX = Math.min(minX, source[3*v]);
      maxX = Math.max(maxX, source[3*v]);
      minY = Math.min(minY, source[3*v+1]);
      for (const next of neighbours[v]) if (source[3*next+1] < 1.19) part.add(next);
    }
    if (minX > 0 && minY > 0.86) for (const v of part) bent.add(v);
    if (minX < -0.28 && maxX < 0) for (const v of part) hanging.add(v);
  }
  // Match the chair pads and leave the hanging fingers clear of the thighs.
  // Rotate each forearm from its own authored pose, easing the elbow into the
  // upper sleeve. Let the fingers curl down beyond the front of the pad.
  const left = Quaternion.Identity(), right = Quaternion.Identity();
  Quaternion.FromUnitVectorsToRef(new Vector3(-0.14, -0.18, 0.20).normalize(),
    new Vector3(-0.015, -0.02, 0.30).normalize(), left);
  Quaternion.FromUnitVectorsToRef(new Vector3(-0.02, -0.36, 0.035).normalize(),
    new Vector3(0.015, -0.025, 0.36).normalize(), right);
  const local = new Vector3();
  const sleeveAxis = new Vector3(-0.15, -0.17, 0.14).normalize();
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i], y = points[i + 1], z = points[i + 2];
    const isLeft = bent.has(i / 3);
    if (!seated) {
      // Rotate the sleeve from the shoulder, then hinge the whole forearm
      // around the moved elbow. Translating just the elbow pinched the sleeve.
      const shoulder = y >= 1.19 ? blend(x, 0.122, 0.175) * (1 - blend(y, 1.25, 1.34)) : Number(isLeft);
      if (!shoulder) continue;
      const angle = 0.42 * shoulder;
      const c = Math.cos(angle), s = Math.sin(angle);
      const elbowX = 0.164 + 0.073 * c + 0.181 * s;
      const elbowY = 1.286 + 0.073 * s - 0.181 * c;
      const dx = x - 0.237, dy = y - 1.105, dz = z + 0.03;
      const forearm = blend(dz - dy, -0.05, 0.12);
      const turn = -0.32 * forearm;
      const flex = angle * (1 - forearm);
      const across = dx * Math.cos(turn) + dz * Math.sin(turn);
      points[i] = elbowX + across * Math.cos(flex) - dy * Math.sin(flex);
      points[i + 1] = elbowY + across * Math.sin(flex) + dy * Math.cos(flex);
      points[i + 2] = -0.03 + dz * Math.cos(turn) - dx * Math.sin(turn);
      // Turn the palm in gradually through the forearm, keeping the wrist straight.
      const reach = blend(dz - dy, 0.04, 0.33);
      const roll = 1.38 * reach;
      if (roll) {
        local.set(points[i] - elbowX, points[i + 1] - elbowY, points[i + 2] + 0.03)
          .rotateByQuaternionToRef(Quaternion.RotationAxis(sleeveAxis, roll), local);
        points[i] = elbowX + local.x - 0.031 * reach;
        points[i + 1] = elbowY + local.y;
        points[i + 2] = local.z - 0.03 - 0.021 * reach;
      }
      continue;
    }
    if (isLeft || hanging.has(i / 3)) {
      const weight = blend(1.19 - y, 0, isLeft ? 0.115 : 0.145);
      if (isLeft) local.set(x - 0.24, y - 1.10, z + 0.04).rotateByQuaternionToRef(left, local);
      else local.set(x + 0.286, y - 1.08, z).rotateByQuaternionToRef(right, local);
      const depth = local.z - (isLeft ? 0.035 : 0.075);
      // Slide the wrists just past the padding, then rotate the hands as a
      // unit. Blend through the cuffs so the fingers retain their shape.
      // Pronate the left forearm gradually through the sleeve. The palm
      // faces the pad before the fingers drape over its front edge.
      const roll = isLeft ? 1.48 * blend(depth, -0.06, 0.16) : 0;
      const across = local.x * Math.cos(roll) - (local.y + 0.021) * Math.sin(roll);
      const dy = local.x * Math.sin(roll) + (local.y + 0.021) * Math.cos(roll);
      const bend = isLeft ? blend(depth, 0.17, 0.26) : blend(depth, 0.115, 0.205);
      const drop = (isLeft ? 1.12 : 1.52) * bend;
      const dz = depth - (isLeft ? 0.215 : 0.18);
      const down = dy * Math.cos(drop) - dz * Math.sin(drop);
      const forward = dy * Math.sin(drop) + dz * Math.cos(drop);
      // Curl the fingertips towards the palm, clear of the knees.
      const tip = Math.max(0, -down - 0.064);
      const curl = 1.12 * blend(tip, 0, 0.069);
      const curlOffset = tip * (1 - Math.cos(curl));
      const lateral = isLeft ? across : across + curlOffset * 0.62;
      const height = 0.773 + down + curlOffset * 0.45;
      const reach = isLeft ? 0.245 + forward - curlOffset * 0.62
        : 0.18 + forward + 0.077 * blend(depth, -0.09, 0.18);
      points[i] = x + weight * ((isLeft ? 0.24 : -0.26) + lateral - x);
      points[i + 1] = y - 0.20 + weight * (height - (y - 0.20));
      points[i + 2] = z + weight * (reach - z);
      continue;
    }
    // Blend the upright shins into horizontal thighs and then back into
    // the jacket at the waist. Bring the foot from the standing stride inward.
    const knee = blend(y, 0.36, 0.51);
    const hip = blend(y, 0.68, 0.87);
    const spread = blend(x, -0.02, 0.06) * (1 - blend(y, 0.48, 0.81));
    const depth = z - 0.065 * spread;
    const thighY = 0.596 + depth * 0.82;
    const legY = y * 1.23 * (1 - knee) + thighY * knee;
    const legZ = (depth + 0.395) * (1 - knee) + (0.82 - y) * knee;
    points[i] = x - spread * 0.13 + 0.038 * (1 - hip);
    points[i + 1] = legY * (1 - hip) + (y - 0.20) * hip;
    points[i + 2] = legZ * (1 - hip) + z * hip;
  }
  const normals = new Float32Array(points.length);
  VertexData.ComputeNormals(points, indices, normals, { useRightHandedSystem: true });
  // Preserve the authored face and hair shading above the pose.
  const originalNormals = mesh.getVerticesData(VertexBuffer.NormalKind);
  if (originalNormals) for (let i = 0; i < points.length; i += 3) {
    if (seated ? source[i + 1] > 1.20 : points[i] === source[i] && points[i+1] === source[i+1]) normals.set(originalNormals.slice(i, i + 3), i);
  }
  mesh.setVerticesData(VertexBuffer.PositionKind, points);
  mesh.setVerticesData(VertexBuffer.NormalKind, normals);
  mesh.refreshBoundingInfo();
}
