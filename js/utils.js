export const POSE_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5], [5, 6], [6, 8],
  [9, 10], [11, 12], [11, 13], [13, 15], [15, 17], [15, 19], [15, 21],
  [17, 19], [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [27, 29], [29, 31],
  [27, 31], [24, 26], [26, 28], [28, 30], [30, 32], [28, 32]
];

export const LANDMARK_NAMES = [
  "nose", "left eye inner", "left eye", "left eye outer", "right eye inner", "right eye",
  "right eye outer", "left ear", "right ear", "mouth left", "mouth right",
  "left shoulder", "right shoulder", "left elbow", "right elbow", "left wrist",
  "right wrist", "left pinky", "right pinky", "left index", "right index",
  "left thumb", "right thumb", "left hip", "right hip", "left knee", "right knee",
  "left ankle", "right ankle", "left heel", "right heel", "left foot index", "right foot index"
];

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9],
  [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]
];

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function formatTime(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export function confidenceOf(landmark) {
  const visibility = Number.isFinite(landmark?.visibility) ? landmark.visibility : 1;
  const presence = Number.isFinite(landmark?.presence) ? landmark.presence : 1;
  return Math.min(visibility, presence);
}

export function triggerDownload(filename, contents, type = "text/csv;charset=utf-8") {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
