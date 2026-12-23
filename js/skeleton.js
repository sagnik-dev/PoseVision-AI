import { confidenceOf, HAND_CONNECTIONS, LANDMARK_NAMES, POSE_CONNECTIONS } from "./utils.js";

const REGIONS = {
  head: new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
  arms: new Set([11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]),
  core: new Set([23, 24]),
  legs: new Set([25, 26, 27, 28, 29, 30, 31, 32])
};
const REGION_COLORS = { head: "#b99cff", arms: "#55b6ff", core: "#47e9e3", legs: "#70e0a6" };

export class SkeletonRenderer {
  constructor(canvas, stage) {
    this.canvas = canvas;
    this.stage = stage;
    this.context = canvas.getContext("2d");
    this.customColor = false;
  }

  draw(poses, hands, options) {
    const width = Math.max(1, this.stage.clientWidth);
    const height = Math.max(1, this.stage.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(width * dpr) || this.canvas.height !== Math.round(height * dpr)) {
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
    }
    const context = this.context;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    if (!options.videoWidth || !options.videoHeight) return;
    const scale = Math.max(width / options.videoWidth, height / options.videoHeight);
    const offsetX = (width - options.videoWidth * scale) / 2;
    const offsetY = (height - options.videoHeight * scale) / 2;
    const project = (point) => ({ x: point.x * options.videoWidth * scale + offsetX, y: point.y * options.videoHeight * scale + offsetY });
    for (const pose of poses || []) this.#drawPose(pose, project, options);
    for (const hand of hands || []) this.#drawHand(hand, project, options);
  }

  #drawPose(points, project, options) {
    const context = this.context;
    const valid = (index) => points[index] && confidenceOf(points[index]) >= options.threshold;
    context.globalAlpha = options.opacity;
    if (options.connections) {
      context.lineWidth = options.lineWidth;
      context.lineCap = "round";
      context.shadowBlur = 7;
      for (const [a, b] of POSE_CONNECTIONS) {
        if (!valid(a) || !valid(b)) continue;
        const region = Object.entries(REGIONS).find(([, set]) => set.has(a) && set.has(b))?.[0] || "core";
        context.strokeStyle = this.customColor ? options.color : REGION_COLORS[region];
        context.shadowColor = context.strokeStyle;
        const start = project(points[a]);
        const end = project(points[b]);
        context.beginPath();
        context.moveTo(start.x, start.y);
        context.lineTo(end.x, end.y);
        context.stroke();
      }
      context.shadowBlur = 0;
    }
    if (options.landmarks) {
      for (let index = 0; index < points.length; index += 1) {
        if (!valid(index)) continue;
        const point = project(points[index]);
        context.beginPath();
        context.fillStyle = options.color;
        context.arc(point.x, point.y, options.jointSize, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = "rgba(7,12,20,.85)";
        context.lineWidth = 1.5;
        context.stroke();
        if (options.labels) {
          context.font = "9px monospace";
          context.fillStyle = "#eefbff";
          context.shadowColor = "#070c14";
          context.shadowBlur = 4;
          context.fillText(`${index} ${LANDMARK_NAMES[index] || ""}`, point.x + 6, point.y - 5);
          context.shadowBlur = 0;
        }
      }
    }
    context.globalAlpha = 1;
  }

  #drawHand(points, project, options) {
    const context = this.context;
    context.globalAlpha = options.opacity;
    context.lineWidth = Math.max(1, options.lineWidth * 0.8);
    context.strokeStyle = "#f5b5ff";
    context.fillStyle = "#f5b5ff";
    if (options.connections) {
      for (const [a, b] of HAND_CONNECTIONS) {
        if (!points[a] || !points[b]) continue;
        const start = project(points[a]);
        const end = project(points[b]);
        context.beginPath();
        context.moveTo(start.x, start.y);
        context.lineTo(end.x, end.y);
        context.stroke();
      }
    }
    if (options.landmarks) {
      for (const item of points) {
        if (!item) continue;
        const point = project(item);
        context.beginPath();
        context.arc(point.x, point.y, Math.max(2, options.jointSize * 0.7), 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  }

  clear() {
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.canvas.style.width = "100%";
    this.canvas.style.height = "100%";
  }
}
