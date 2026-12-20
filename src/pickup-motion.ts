import { Quaternion, TransformNode, Vector3 } from '@babylonjs/core';

export function liftFrom(node: TransformNode, source: TransformNode, scale: Vector3, flat = false) {
  const inverse = (node.parent as TransformNode).computeWorldMatrix(true).clone().invert();
  const start = source.computeWorldMatrix(true).multiply(inverse);
  const from = start.getTranslation();
  const rotation = Quaternion.Identity();
  start.decompose(undefined, rotation);
  if (flat) rotation.multiplyInPlace(Quaternion.RotationAxis(Vector3.Right(), Math.PI / 2));
  const arc = Vector3.TransformNormal(new Vector3(0, 0.19, 0), inverse);
  const to = node.position.clone(), size = node.scaling.clone();
  const angles = node.rotation.clone(), end = Quaternion.FromEulerVector(angles);
  const orientation = rotation.clone();
  node.rotationQuaternion = orientation;
  const lift = (progress: number) => {
    // Easing can round to 1 a frame before the action clock reaches the end.
    if (progress >= 1) {
      node.position.copyFrom(to);
      node.scaling.copyFrom(size);
      node.rotationQuaternion = null;
      node.rotation.copyFrom(angles);
      return;
    }
    const t = progress * progress * (3 - 2 * progress);
    Vector3.LerpToRef(from, to, t, node.position);
    arc.scaleAndAddToRef(4 * t * (1 - t), node.position);
    Vector3.LerpToRef(scale, size, t, node.scaling);
    Quaternion.SlerpToRef(rotation, end, t, orientation);
  };
  lift(0);
  return lift;
}
