import { confidenceOf } from "./utils.js";

const ANGLES = [
  { key: "leftElbow", label: "L. elbow", points: [11, 13, 15] },
  { key: "rightElbow", label: "R. elbow", points: [12, 14, 16] },
  { key: "leftShoulder", label: "L. shoulder", points: [13, 11, 23] },
  { key: "rightShoulder", label: "R. shoulder", points: [14, 12, 24] },
  { key: "leftKnee", label: "L. knee", points: [23, 25, 27] },
  { key: "rightKnee", label: "R. knee", points: [24, 26, 28] },
  { key: "leftHip", label: "L. hip", points: [11, 23, 25] },
  { key: "rightHip", label: "R. hip", points: [12, 24, 26] }
];
const SIDE_PAIRS = [["leftElbow", "rightElbow"], ["leftShoulder", "rightShoulder"], ["leftKnee", "rightKnee"], ["leftHip", "rightHip"]];

export function calculateAngle(a, vertex, c) {
  const first = { x: a.x - vertex.x, y: a.y - vertex.y, z: (a.z || 0) - (vertex.z || 0) };
  const second = { x: c.x - vertex.x, y: c.y - vertex.y, z: (c.z || 0) - (vertex.z || 0) };
  const firstLength = Math.hypot(first.x, first.y, first.z);
  const secondLength = Math.hypot(second.x, second.y, second.z);
  if (!firstLength || !secondLength) return null;
  const dot = first.x * second.x + first.y * second.y + first.z * second.z;
  return Math.acos(Math.max(-1, Math.min(1, dot / (firstLength * secondLength)))) * 180 / Math.PI;
}

export function analyzePose(landmarks, threshold = 0.5) {
  if (!landmarks?.length) return { angles: {}, symmetry: null, posture: "Stand in view to begin posture analysis" };
  const angles = {};
  for (const item of ANGLES) {
    const points = item.points.map((index) => landmarks[index]);
    if (points.every((point) => point && confidenceOf(point) >= threshold)) {
      const angle = calculateAngle(points[0], points[1], points[2]);
      if (angle !== null) angles[item.key] = angle;
    }
  }
  const differences = SIDE_PAIRS.map(([left, right]) => angles[left] !== undefined && angles[right] !== undefined ? Math.abs(angles[left] - angles[right]) : null).filter((value) => value !== null);
  const symmetry = differences.length ? Math.max(0, Math.round(100 - differences.reduce((sum, value) => sum + value, 0) / differences.length * 1.5)) : null;
  const posture = postureFeedback(landmarks, threshold);
  return { angles, symmetry, posture };
}

function postureFeedback(points, threshold) {
  const required = [11, 12, 23, 24].map((index) => points[index]);
  if (required.some((point) => !point || confidenceOf(point) < threshold)) return "Turn toward the camera for posture alignment";
  const shoulderTilt = Math.abs(required[0].y - required[1].y);
  const hipTilt = Math.abs(required[2].y - required[3].y);
  if (shoulderTilt > 0.1) return "Level your shoulders for a balanced posture";
  if (hipTilt > 0.12) return "Check hip alignment — keep your pelvis level";
  return "Good alignment · shoulders and hips are level";
}

export function angleDefinitions() {
  return ANGLES;
}
