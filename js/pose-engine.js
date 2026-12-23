import { FilesetResolver, HandLandmarker, PoseLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const MODEL_URLS = Object.freeze({
  lite: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  full: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
  heavy: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task"
});
const HAND_MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";

export class PoseEngine {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus;
    this.poseLandmarker = null;
    this.handLandmarker = null;
    this.vision = null;
    this.lastHandTimestamp = -1;
    this.latestHands = [];
    this.latestWorldHands = [];
    this.closed = false;
  }

  async initialize(settings) {
    this.close();
    this.closed = false;
    this.onStatus("loading", "Loading pose model…");
    try {
      this.vision = await FilesetResolver.forVisionTasks(WASM_URL);
      const poseOptions = {
        baseOptions: { modelAssetPath: MODEL_URLS[settings.modelQuality] || MODEL_URLS.full },
        runningMode: "VIDEO",
        numPoses: settings.peopleCount,
        minPoseDetectionConfidence: settings.detectionConfidence,
        minPosePresenceConfidence: settings.detectionConfidence,
        minTrackingConfidence: settings.trackingConfidence,
        outputSegmentationMasks: false
      };
      let execution = "GPU";
      try {
        this.poseLandmarker = await PoseLandmarker.createFromOptions(this.vision, {
          ...poseOptions,
          baseOptions: { ...poseOptions.baseOptions, delegate: "GPU" }
        });
      } catch (gpuError) {
        console.warn("GPU pose delegate unavailable; falling back to CPU.", gpuError);
        execution = "CPU fallback";
        this.poseLandmarker = await PoseLandmarker.createFromOptions(this.vision, {
          ...poseOptions,
          baseOptions: { ...poseOptions.baseOptions, delegate: "CPU" }
        });
      }
      try {
        this.handLandmarker = await HandLandmarker.createFromOptions(this.vision, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: execution === "GPU" ? "GPU" : "CPU" },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: settings.detectionConfidence,
          minHandPresenceConfidence: settings.detectionConfidence,
          minTrackingConfidence: settings.trackingConfidence
        });
      } catch (error) {
        if (execution === "GPU") {
          try {
            this.handLandmarker = await HandLandmarker.createFromOptions(this.vision, {
              baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: "CPU" },
              runningMode: "VIDEO",
              numHands: 2,
              minHandDetectionConfidence: settings.detectionConfidence,
              minHandPresenceConfidence: settings.detectionConfidence,
              minTrackingConfidence: settings.trackingConfidence
            });
          } catch (cpuError) {
            console.warn("Hand landmark model unavailable; body pose tracking remains enabled.", cpuError);
            this.handLandmarker = null;
          }
        } else {
          console.warn("Hand landmark model unavailable; body pose tracking remains enabled.", error);
          this.handLandmarker = null;
        }
      }
      if (this.closed) {
        this.poseLandmarker?.close();
        this.handLandmarker?.close();
        return false;
      }
      this.onStatus("ready", `${execution}${this.handLandmarker ? " · pose + hands ready" : " · pose ready, hands unavailable"}`);
      return true;
    } catch (error) {
      this.close();
      this.onStatus("error", error.message);
      throw new Error(`Could not load the pose model. Check your internet connection and browser WebGL support, then retry. Details: ${error.message}`);
    }
  }

  detect(video, timestamp) {
    if (!this.poseLandmarker || !video.videoWidth) return { poses: [], worldPoses: [], hands: [], worldHands: [], latency: 0 };
    const start = performance.now();
    const poseResult = this.poseLandmarker.detectForVideo(video, timestamp);
    if (this.handLandmarker && timestamp - this.lastHandTimestamp >= 65) {
      const handResult = this.handLandmarker.detectForVideo(video, timestamp);
      this.latestHands = handResult.landmarks || [];
      this.latestWorldHands = handResult.worldLandmarks || [];
      this.lastHandTimestamp = timestamp;
    }
    return {
      poses: poseResult.landmarks || [],
      worldPoses: poseResult.worldLandmarks || [],
      hands: this.latestHands,
      worldHands: this.latestWorldHands,
      latency: performance.now() - start
    };
  }

  close() {
    this.closed = true;
    this.poseLandmarker?.close();
    this.handLandmarker?.close();
    this.poseLandmarker = null;
    this.handLandmarker = null;
    this.vision = null;
    this.lastHandTimestamp = -1;
    this.latestHands = [];
    this.latestWorldHands = [];
  }
}
