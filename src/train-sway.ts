function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function createTrainSway(jointHalf: number) {
  let phase = 0;
  let amplitude = 0;
  const offset = { x: 0, y: 0, pitch: 0, yaw: 0, roll: 0 };

  return {
    offset,
    update(seconds: number, speedRatio: number, distanceToJoint: number) {
      const rolling = smooth(speedRatio);
      const target = rolling * 2.55;
      amplitude += (target - amplitude) * (1 - Math.exp(-seconds / 0.44));
      if (amplitude < 0.0002) amplitude = 0;

      phase += (2.5 + 2.2 * rolling) * seconds;
      // Fade inside the bridge thresholds so the sway never spills into a car.
      const joint = smooth((jointHalf - distanceToJoint) / 0.22);
      const envelope = joint * amplitude * (0.82 + 0.18 * Math.sin(0.19 * phase + 1));
      const side = 0.73 * Math.sin(phase) + 0.27 * Math.sin(1.63 * phase + 0.4);
      const rise = 0.7 * Math.sin(1.19 * phase + 0.8) + 0.3 * Math.sin(2.07 * phase);
      offset.x = envelope * 0.009 * side;
      offset.y = envelope * 0.005 * rise;
      offset.pitch = envelope * 0.0019 * rise;
      offset.yaw = envelope * 0.0017 * Math.sin(0.86 * phase + 1);
      offset.roll = envelope * 0.0039 * side;
    }
  };
}
