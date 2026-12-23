import { confidenceOf } from "./utils.js";

export class ExerciseTracker {
  constructor() {
    this.exercise = "squat";
    this.phase = "Waiting";
    this.reps = 0;
    this.holdingSince = null;
    this.holdSeconds = 0;
    this.lastRepAt = 0;
  }

  setExercise(exercise) {
    this.exercise = exercise;
    this.phase = "Waiting";
    this.reps = 0;
    this.holdingSince = null;
    this.holdSeconds = 0;
    this.lastRepAt = 0;
    return this.snapshot();
  }

  update(angles, landmarks, threshold = 0.5, now = performance.now()) {
    if (!landmarks?.length) {
      this.phase = "Waiting";
      this.holdingSince = null;
      return this.snapshot("Step into camera view to begin");
    }

    const average = (...keys) => {
      const values = keys.map((key) => angles[key]).filter(Number.isFinite);
      return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    };
    const knees = average("leftKnee", "rightKnee");
    const elbows = average("leftElbow", "rightElbow");
    let activeAngle = null;
    let downAt = null;
    let upAt = null;
    let label = "Move into position";
    let feedback = "Stand where your full body is visible to the camera.";
    let progress = 0;

    if (this.exercise === "squat") {
      activeAngle = knees; downAt = 100; upAt = 160;
      label = "Squat"; feedback = "Keep your chest lifted and knees tracking over your toes.";
      progress = activeAngle === null ? 0 : Math.max(0, Math.min(100, (180 - activeAngle) / 80 * 100));
    } else if (this.exercise === "pushup") {
      activeAngle = elbows; downAt = 95; upAt = 155;
      label = "Push-up"; feedback = "Keep your body in one straight line as you lower and press.";
      progress = activeAngle === null ? 0 : Math.max(0, Math.min(100, (180 - activeAngle) / 100 * 100));
    } else if (this.exercise === "curl") {
      activeAngle = elbows; downAt = 65; upAt = 145;
      label = "Bicep curl"; feedback = "Keep your upper arm close to your side; curl with control.";
      progress = activeAngle === null ? 0 : Math.max(0, Math.min(100, (180 - activeAngle) / 125 * 100));
    } else {
      const shoulder = landmarks[11];
      const hip = landmarks[23];
      const ankle = landmarks[27];
      if (shoulder && hip && ankle) {
        const torsoAngle = angleBetween2D(shoulder, hip, ankle);
        const alignmentError = Math.abs(180 - torsoAngle);
        const aligned = alignmentError < 25 && confidenceOf(landmarks[11]) >= threshold && confidenceOf(landmarks[23]) >= threshold;
        if (aligned) {
          this.phase = "Holding";
          this.holdingSince ??= now;
          this.holdSeconds = (now - this.holdingSince) / 1000;
          feedback = "Strong plank — keep shoulders, hips, and ankles aligned.";
        } else {
          this.phase = this.holdingSince ? "Reset" : "Position";
          this.holdingSince = null;
          this.holdSeconds = 0;
          feedback = "Align your shoulders, hips, and ankles in a straight line.";
        }
        return this.snapshot(feedback, this.holdingSince ? Math.min(100, this.holdSeconds / 30 * 100) : 0, this.holdSeconds);
      }
      this.phase = "Position";
      return this.snapshot("Turn sideways so your shoulder, hip, and ankle are visible.", 0);
    }

    if (activeAngle === null) {
      this.phase = "Position";
      feedback = "Move closer or turn slightly so your joints are visible.";
    } else if (activeAngle <= downAt) {
      if (this.phase === "Up" && now - this.lastRepAt > 450) {
        this.reps += 1;
        this.lastRepAt = now;
      }
      this.phase = "Down";
    } else if (activeAngle >= upAt) {
      this.phase = "Up";
    } else if (this.phase === "Waiting" || this.phase === "Position") {
      this.phase = activeAngle > (downAt + upAt) / 2 ? "Up" : "Down";
    }

    return this.snapshot(feedback, progress);
  }

  snapshot(feedback = "Ready when you are.", progress = 0, durationSeconds = 0) {
    return { phase: this.phase, reps: this.reps, feedback, progress, exercise: this.exercise, durationSeconds };
  }
}

function angleBetween2D(a, vertex, c) {
  const first = Math.atan2(a.y - vertex.y, a.x - vertex.x);
  const second = Math.atan2(c.y - vertex.y, c.x - vertex.x);
  let difference = Math.abs(first - second) * 180 / Math.PI;
  if (difference > 180) difference = 360 - difference;
  return difference;
}
