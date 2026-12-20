import { Matrix, Mesh, type TransformNode } from '@babylonjs/core';

export function mergeStaticParts(group: TransformNode) {
  const batches = new Map<number, Mesh[]>();
  for (const mesh of group.getChildren()) {
    if (!(mesh instanceof Mesh) || !mesh.material || mesh.metadata?.interaction) continue;
    const parts = batches.get(mesh.material.uniqueId) ?? [];
    parts.push(mesh);
    batches.set(mesh.material.uniqueId, parts);
  }

  // Babylon merges in world space, including the courtyard's floor offset.
  // Undo the entire parent transform before attaching the body to the moving car.
  const toLocal = Matrix.Invert(group.computeWorldMatrix(true));
  for (const parts of batches.values()) {
    if (parts.length < 2) continue;
    for (const mesh of parts) mesh.computeWorldMatrix(true);
    const merged = Mesh.MergeMeshes(parts, true, true);
    if (!merged) continue;
    merged.bakeTransformIntoVertices(toLocal);
    merged.parent = group;
    merged.receiveShadows = true;
  }
}
