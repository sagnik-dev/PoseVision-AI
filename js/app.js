import { CameraController } from "./camera.js";
import { analyzePose, angleDefinitions } from "./biomechanics.js";
import { PerformanceAnalytics } from "./analytics.js";
import { ExerciseTracker } from "./exercise-tracker.js";
import { PoseEngine } from "./pose-engine.js";
import { SkeletonRenderer } from "./skeleton.js";
import { connectSettings, loadSettings, saveSettings } from "./settings.js";
import { formatTime, triggerDownload } from "./utils.js";

const $ = (selector) => document.querySelector(selector);
const video = $("#cameraVideo");
const stage = $("#cameraStage");
const settings = loadSettings();
const renderer = new SkeletonRenderer($("#poseCanvas"), stage);
const analytics = new PerformanceAnalytics($("#performanceChart"));
const exerciseTracker = new ExerciseTracker();
let camera;
let engine = new PoseEngine(updateModelStatus);
let visualization3d = null;
let animationFrame = 0;
let lastVideoTime = -1;
let lastFrameAt = 0;
let fpsFrames = 0;
let currentFps = 0;
let inferenceLatency = 0;
let averageConfidence = 0;
let visibleLandmarks = 0;
let detectedPeople = 0;
let lastPoses = [];
let lastHands = [];
let lastWorldPoses = [];
let sessionActive = false;
let sessionStartedAt = 0;
let sessionTimer = 0;
let graphTimer = 0;
let previousRepCount = 0;
let sessionReps = 0;
let repHistory = [];
let angleHistory = [];
let sessionFrames = 0;
let sessionConfidenceTotal = 0;
let sessionFpsTotal = 0;
let maxSessionFps = 0;
let isStarting = false;
let in3dMode = false;
let threeLoading = false;
let modelConfig = "";
let modelRefreshTimer = 0;

const poseCanvas = $("#poseCanvas");

function updateModelStatus(state, message = "") {
  const badge = $(".model-badge");
  const label = $("#modelBadgeText");
  badge.classList.remove("ready", "loading");
  if (state === "loading") {
    badge.classList.add("loading");
    label.textContent = "LOADING MODEL";
    $("#systemStatus").textContent = "MODEL LOADING";
  } else if (state === "ready") {
    badge.classList.add("ready");
    label.textContent = message.includes("hands unavailable") ? "POSE READY · NO HANDS" : message.startsWith("CPU") ? "POSE + HAND · CPU" : "POSE + HAND READY";
    $("#systemStatus").textContent = "SYSTEM ACTIVE";
    $("#systemDot").style.background = "var(--green)";
  } else if (state === "error") {
    label.textContent = "MODEL ERROR";
    $("#systemStatus").textContent = "MODEL ERROR";
    $("#systemDot").style.background = "#ff9299";
    showCameraError(message);
  } else {
    label.textContent = "MODEL STANDBY";
    $("#systemStatus").textContent = "SYSTEM READY";
    $("#systemDot").style.background = "var(--green)";
  }
}

function restartInference() {
  lastFrameAt = 0;
  lastVideoTime = -1;
  if (engine.poseLandmarker) {
    cancelAnimationFrame(animationFrame);
    animationFrame = requestAnimationFrame(frameLoop);
  }
}

function updateCameraStatus(state, trackSettings = {}) {
  const pill = $("#cameraPill");
  if (state === "active") {
    stage.classList.add("video-active");
    pill.classList.add("active");
    pill.innerHTML = "<i></i> CAMERA ON";
    $("#cameraCaption").textContent = "Live camera feed · processing locally";
    $("#resolutionChip").textContent = `${trackSettings.width || video.videoWidth} × ${trackSettings.height || video.videoHeight}`;
    $("#cameraError").hidden = true;
    $("#startButton").hidden = true;
    $("#stopButton").hidden = false;
  } else if (state === "stopped") {
    stage.classList.remove("video-active");
    pill.classList.remove("active");
    pill.innerHTML = "<i></i> STANDBY";
    $("#cameraCaption").textContent = "Camera is off — start a session to begin";
    $("#resolutionChip").textContent = "NO CAMERA";
    $("#startButton").hidden = false;
    $("#stopButton").hidden = true;
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    lastVideoTime = -1;
    lastPoses = [];
    lastHands = [];
    lastWorldPoses = [];
    renderer.clear();
    visualization3d?.update([]);
    resetLiveReadouts();
  } else if (state === "error") {
    showCameraError(trackSettings);
  }
}

function showCameraError(message) {
  const error = $("#cameraError");
  error.textContent = message;
  error.hidden = false;
}

function resetLiveReadouts() {
  $("#fpsValue").innerHTML = "—<small> fps</small>";
  $("#latencyValue").innerHTML = "—<small> ms</small>";
  $("#landmarkValue").innerHTML = "0<small> / 33</small>";
  $("#confidenceValue").innerHTML = "—<small> %</small>";
  $("#peopleFoot").textContent = "No person detected";
  updateAngles({});
  $("#postureFeedback").textContent = "Stand in view to begin posture analysis";
  $("#exercisePhase").textContent = "Waiting";
}

function renderAngleList() {
  $("#angleList").innerHTML = angleDefinitions().map((angle) => `
    <div class="angle-item">
      <div class="angle-label"><span>${angle.label}</span><strong id="angle-${angle.key}">—<i class="angle-unit">°</i></strong></div>
      <div class="angle-track"><span id="bar-${angle.key}"></span></div>
    </div>`).join("");
}

function updateAngles(angles) {
  for (const definition of angleDefinitions()) {
    const value = angles[definition.key];
    const text = $(`#angle-${definition.key}`);
    const bar = $(`#bar-${definition.key}`);
    if (!text || !bar) continue;
    text.innerHTML = Number.isFinite(value) ? `${Math.round(value)}<i class="angle-unit">°</i>` : `—<i class="angle-unit">°</i>`;
    bar.style.width = Number.isFinite(value) ? `${Math.min(100, value / 180 * 100)}%` : "0";
  }
}

function getRenderOptions() {
  return {
    threshold: settings.confidenceThreshold,
    landmarks: settings.showLandmarks,
    connections: settings.showConnections,
    labels: settings.showLabels,
    color: settings.skeletonColor,
    jointSize: settings.jointSize,
    lineWidth: settings.lineWidth,
    opacity: settings.skeletonOpacity,
    videoWidth: video.videoWidth,
    videoHeight: video.videoHeight
  };
}

function frameLoop() {
  animationFrame = requestAnimationFrame(frameLoop);
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !engine.poseLandmarker) return;
  const currentTime = video.currentTime;
  if (!Number.isFinite(currentTime) || currentTime === lastVideoTime) return;
  lastVideoTime = currentTime;
  const timestamp = Math.max(Math.round(performance.now()), lastFrameAt + 1);
  const now = timestamp;
  if (timestamp <= lastFrameAt) return;
  lastFrameAt = timestamp;

  try {
    const result = engine.detect(video, timestamp);
    inferenceLatency = result.latency;
    lastPoses = result.poses;
    lastHands = result.hands;
    lastWorldPoses = result.worldPoses;
    detectedPeople = result.poses.length;
    visibleLandmarks = 0;
    let confidenceSum = 0;
    let confidenceCount = 0;
    result.poses.forEach((pose) => pose.forEach((point) => {
      const score = Math.min(point.visibility ?? 1, point.presence ?? 1);
      if (score >= settings.confidenceThreshold) {
        visibleLandmarks += 1;
        confidenceSum += score;
        confidenceCount += 1;
      }
    }));
    result.hands.forEach((hand) => hand.forEach((point) => {
      const score = point.visibility ?? 1;
      if (score >= settings.confidenceThreshold) {
        visibleLandmarks += 1;
        confidenceSum += score;
        confidenceCount += 1;
      }
    }));
    averageConfidence = confidenceCount ? confidenceSum / confidenceCount : 0;
    if (!in3dMode) renderer.draw(result.poses, result.hands, getRenderOptions());
    visualization3d?.update(result.worldPoses);
    updateLiveMetrics();
    const primaryPose = result.poses[0] || [];
    const analysis = analyzePose(primaryPose, settings.confidenceThreshold);
    updateAngles(analysis.angles);
    $("#postureFeedback").textContent = analysis.posture;
    $("#symmetryValue").textContent = analysis.symmetry === null ? "—" : `${analysis.symmetry}%`;
    $("#symmetryMeter").style.width = analysis.symmetry === null ? "0" : `${analysis.symmetry}%`;
    $("#symmetryState").textContent = analysis.symmetry === null ? "WAITING" : analysis.symmetry >= 85 ? "BALANCED" : "CHECK";
    const exercise = exerciseTracker.update(analysis.angles, primaryPose, settings.confidenceThreshold, now);
    renderExercise(exercise);
    if (exercise.reps > previousRepCount) {
      const difference = exercise.reps - previousRepCount;
      sessionReps += sessionActive ? difference : 0;
      for (let rep = 0; rep < difference; rep += 1) repHistory.push({ time: new Date().toISOString(), exercise: exercise.exercise, rep: exercise.reps - difference + rep + 1 });
      $("#sessionReps").textContent = String(sessionReps);
    }
    previousRepCount = exercise.reps;
    if (sessionActive) {
      sessionFrames += 1;
      sessionConfidenceTotal += averageConfidence;
      sessionFpsTotal += currentFps;
      maxSessionFps = Math.max(maxSessionFps, currentFps);
      if (sessionFrames % 15 === 0) angleHistory.push({ time: new Date().toISOString(), ...analysis.angles });
    }
    fpsFrames += 1;
  } catch (error) {
    console.error("Pose inference failed.", error);
    showCameraError(`Pose tracking stopped: ${error.message}`);
    stopTracking(true);
  }
}

function updateLiveMetrics() {
  $("#latencyValue").innerHTML = `${inferenceLatency.toFixed(1)}<small> ms</small>`;
  $("#landmarkValue").innerHTML = `${visibleLandmarks}<small> / ${33 * Math.max(detectedPeople, 1)}${lastHands.length ? ` + ${lastHands.length * 21}` : ""}</small>`;
  $("#confidenceValue").innerHTML = `${(averageConfidence * 100).toFixed(0)}<small> %</small>`;
  $("#peopleFoot").textContent = detectedPeople ? `${detectedPeople} person${detectedPeople === 1 ? "" : "s"} detected` : "No person detected";
  $("#fpsValue").innerHTML = `${currentFps || "—"}<small> fps</small>`;
}

function renderExercise(result) {
  const isPlank = result.exercise === "plank";
  $("#repCount").textContent = isPlank ? String(Math.floor(result.durationSeconds || 0)) : String(result.reps);
  $("#repUnit").textContent = isPlank ? "sec held" : "completed";
  $("#exercisePhase").textContent = result.phase;
  $("#exerciseProgress").style.width = `${result.progress}%`;
  $("#exerciseFeedback").innerHTML = `<span>✦</span><span>${result.feedback}</span>`;
}

async function startTracking() {
  if (isStarting) return;
  isStarting = true;
  $("#startButton").disabled = true;
  $("#startButton").innerHTML = "<span>◌</span> Starting…";
  $("#cameraError").hidden = true;
  try {
    if (!camera.stream) {
      const resolution = $("#resolutionSelect").value;
      const [width, height] = resolution.split("x").map(Number);
      camera.constraints = { width, height };
      await camera.start(camera.select.value ? { deviceId: camera.select.value } : {});
    }
    lastVideoTime = -1;
    const nextConfig = `${settings.modelQuality}:${settings.peopleCount}:${settings.detectionConfidence}:${settings.trackingConfidence}`;
    if (!engine.poseLandmarker || modelConfig !== nextConfig) {
      const initialized = await engine.initialize(settings);
      if (!initialized || !camera.stream || !engine.poseLandmarker) return;
      modelConfig = nextConfig;
    }
    lastFrameAt = 0;
    if (!animationFrame) animationFrame = requestAnimationFrame(frameLoop);
  } catch (error) {
    showCameraError(error.message);
    if (!camera.stream) updateCameraStatus("stopped");
  } finally {
    isStarting = false;
    $("#startButton").disabled = false;
    $("#startButton").innerHTML = "<span>▶</span> Start tracking";
  }
}

function stopTracking(stopCamera = true) {
  cancelAnimationFrame(animationFrame);
  animationFrame = 0;
  if (stopCamera) camera.stop();
  engine.close();
  modelConfig = "";
  updateModelStatus("standby");
}

function updateSessionUI() {
  if (!sessionActive) return;
  const elapsed = Math.floor((Date.now() - sessionStartedAt) / 1000);
  $("#sessionTimer").textContent = formatTime(elapsed);
  $("#clockDisplay").textContent = formatTime(elapsed);
  $("#averageFps").textContent = sessionFrames ? (sessionFpsTotal / sessionFrames).toFixed(1) : "—";
  $("#maximumFps").textContent = maxSessionFps ? String(maxSessionFps) : "—";
}

function startSession() {
  if (sessionActive) return stopSession();
  sessionActive = true;
  sessionStartedAt = Date.now();
  sessionFrames = 0;
  sessionConfidenceTotal = 0;
  sessionFpsTotal = 0;
  maxSessionFps = 0;
  sessionReps = 0;
  repHistory = [];
  angleHistory = [];
  $("#sessionReps").textContent = "0";
  $("#sessionTimer").textContent = "00:00";
  $("#averageFps").textContent = "—";
  $("#maximumFps").textContent = "—";
  $("#sessionButton").textContent = "Stop session";
  $("#sessionStatus").textContent = "Session in progress";
  $(".session-status").classList.add("active");
  $("#sessionDot").style.background = "var(--green)";
  sessionTimer = window.setInterval(updateSessionUI, 1000);
  updateSessionUI();
}

function stopSession() {
  if (!sessionActive) return;
  sessionActive = false;
  clearInterval(sessionTimer);
  $("#sessionButton").textContent = "Start session";
  $("#sessionStatus").textContent = "Session complete";
  $(".session-status").classList.remove("active");
  $("#sessionDot").style.background = "#687587";
}

function csvEscape(value) {
  const text = value === undefined || value === null ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function exportSession() {
  const summary = analytics.sessionSummary();
  const rows = [
    ["PoseVision AI session export"],
    ["Exported at", new Date().toISOString()],
    ["Duration seconds", sessionActive ? Math.floor((Date.now() - sessionStartedAt) / 1000) : Math.floor(Number($("#sessionTimer").textContent.split(":")[0]) * 60 + Number($("#sessionTimer").textContent.split(":")[1]))],
    ["Exercise", exerciseTracker.exercise],
    ["Session repetitions", sessionReps],
    ["Average FPS", sessionActive && sessionFrames ? sessionFpsTotal / sessionFrames : summary.averageFps],
    ["Maximum FPS", sessionActive ? maxSessionFps : summary.maxFps],
    ["Average confidence", sessionActive && sessionFrames ? sessionConfidenceTotal / sessionFrames : summary.averageConfidence],
    [],
    ["Performance samples"],
    ["timestamp", "fps", "inference_ms", "confidence_percent", "people", "visible_landmarks"],
    ...analytics.samples.map((item) => [item.time, item.fps.toFixed(2), item.latency.toFixed(2), (item.confidence * 100).toFixed(1), item.people, item.landmarks]),
    [],
    ["Repetition history"],
    ["timestamp", "exercise", "rep"],
    ...repHistory.map((item) => [item.time, item.exercise, item.rep]),
    [],
    ["Joint angle history (degrees)"],
    ["timestamp", ...angleDefinitions().map((item) => item.key)],
    ...angleHistory.map((item) => [item.time, ...angleDefinitions().map((definition) => item[definition.key] ?? "")])
  ];
  triggerDownload(`posevision-session-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((row) => row.map(csvEscape).join(",")).join("\r\n"));
}

async function refreshModel() {
  if (!camera?.stream || isStarting) return;
  cancelAnimationFrame(animationFrame);
  animationFrame = 0;
  isStarting = true;
  try {
    await engine.initialize(settings);
    if (!camera.stream || !engine.poseLandmarker) return;
    modelConfig = `${settings.modelQuality}:${settings.peopleCount}:${settings.detectionConfidence}:${settings.trackingConfidence}`;
    lastFrameAt = 0;
    animationFrame = requestAnimationFrame(frameLoop);
  } catch (error) {
    showCameraError(error.message);
  } finally {
    isStarting = false;
  }
}

function scheduleModelRefresh() {
  window.clearTimeout(modelRefreshTimer);
  modelRefreshTimer = window.setTimeout(refreshModel, 450);
}

function onSettingChange(key) {
  if (key === "resolution") {
    camera.setResolution(settings.resolution).catch((error) => showCameraError(error.message));
    return;
  }
  if (key === "reset") {
    camera.constraints = resolutionConstraints(settings.resolution);
    $("#resolutionSelect").value = settings.resolution;
    stage.classList.toggle("mirrored", settings.mirror);
    if (camera.stream) camera.setResolution(settings.resolution).then(restartInference).catch((error) => showCameraError(error.message));
    renderer.customColor = false;
    scheduleModelRefresh();
    return;
  }
  if (key === "visual-reset") {
    renderer.customColor = false;
    if (lastPoses.length && !in3dMode) renderer.draw(lastPoses, lastHands, getRenderOptions());
    return;
  }
  if (key === "skeletonColor") renderer.customColor = true;
  if (["modelQuality", "peopleCount", "detectionConfidence", "trackingConfidence"].includes(key)) scheduleModelRefresh();
  if (lastPoses.length && !in3dMode) renderer.draw(lastPoses, lastHands, getRenderOptions());
}

function resolutionConstraints(value) {
  const [width, height] = value.split("x").map(Number);
  return { width, height };
}

async function set3dMode(enabled) {
  in3dMode = enabled;
  $("#threeStage").hidden = !enabled;
  poseCanvas.hidden = enabled;
  $("#view3dButton").textContent = enabled ? "2D" : "3D";
  $("#view3dButton").title = enabled ? "Switch to 2D camera" : "Switch to 3D skeleton";
  visualization3d?.setActive(enabled);
  if (!enabled) {
    if (lastPoses.length) renderer.draw(lastPoses, lastHands, getRenderOptions());
    return;
  }
  if (!visualization3d && !threeLoading) {
    threeLoading = true;
    try {
      const { Skeleton3D } = await import("./visualization-3d.js");
      if (!in3dMode) return;
      visualization3d = new Skeleton3D($("#threeStage"));
      visualization3d.update(lastWorldPoses);
      visualization3d.setActive(true);
    } catch (error) {
      console.error("Could not initialize 3D visualization.", error);
      showCameraError(`3D visualization is unavailable: ${error.message}`);
      in3dMode = false;
      $("#threeStage").hidden = true;
      poseCanvas.hidden = false;
    } finally {
      threeLoading = false;
    }
  }
}

function bindEvents() {
  $("#startButton").addEventListener("click", startTracking);
  $("#enableCameraButton").addEventListener("click", startTracking);
  $("#stopButton").addEventListener("click", () => stopTracking(true));
  const switchCamera = () => camera.switchCamera().then(restartInference).catch((error) => showCameraError(error.message));
  $("#switchCameraButton").addEventListener("click", switchCamera);
  $("#fullscreenSwitchCameraButton").addEventListener("click", switchCamera);
  $("#resolutionSelect").addEventListener("change", (event) => {
    settings.resolution = event.target.value;
    saveSettings(settings);
    camera.setResolution(settings.resolution).then(restartInference).catch((error) => showCameraError(error.message));
  });
  $("#mirrorButton").addEventListener("click", () => {
    settings.mirror = !settings.mirror;
    stage.classList.toggle("mirrored", settings.mirror);
    saveSettings(settings);
  });
  $("#fullscreenButton").addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) await stage.requestFullscreen();
      else await document.exitFullscreen();
    } catch (error) {
      showCameraError(`Fullscreen is unavailable: ${error.message}`);
    }
  });
  $("#view3dButton").addEventListener("click", () => { void set3dMode(!in3dMode); });
  $("#sessionButton").addEventListener("click", startSession);
  $("#exportButton").addEventListener("click", exportSession);
  $("#clearSessionButton").addEventListener("click", () => {
    stopSession();
    analytics.reset();
    sessionFrames = 0;
    sessionConfidenceTotal = 0;
    sessionFpsTotal = 0;
    maxSessionFps = 0;
    sessionReps = 0;
    repHistory = [];
    angleHistory = [];
    $("#sessionTimer").textContent = "00:00";
    $("#averageFps").textContent = "—";
    $("#maximumFps").textContent = "—";
    $("#sessionReps").textContent = "0";
    $("#sessionStatus").textContent = "No active session";
  });
  $("#exerciseSelect").addEventListener("change", (event) => {
    const result = exerciseTracker.setExercise(event.target.value);
    previousRepCount = 0;
    renderExercise(result);
    $("#repCount").textContent = "0";
  });
  $("#settingsShortcut").addEventListener("click", () => $("#settings").scrollIntoView({ behavior: "smooth" }));
  $("#menuButton").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
  document.querySelectorAll(".side-nav .nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      document.querySelectorAll(".side-nav .nav-link").forEach((item) => item.classList.remove("active"));
      link.classList.add("active");
      $("#sidebar").classList.remove("open");
    });
  });
  window.addEventListener("resize", () => {
    if (lastPoses.length && !in3dMode) renderer.draw(lastPoses, lastHands, getRenderOptions());
  });
  const releaseResources = () => {
    stopSession();
    camera.stop();
    engine.close();
    visualization3d?.dispose();
    visualization3d = null;
    in3dMode = false;
    $("#threeStage").hidden = true;
    poseCanvas.hidden = false;
    $("#view3dButton").textContent = "3D";
    $("#view3dButton").title = "Switch to 3D skeleton";
    updateModelStatus("standby");
  };
  window.addEventListener("beforeunload", releaseResources);
  window.addEventListener("pagehide", releaseResources);
}

function updatePerformance() {
  currentFps = fpsFrames;
  fpsFrames = 0;
  $("#fpsValue").innerHTML = `${currentFps || "—"}<small> fps</small>`;
  const sample = {
    time: new Date().toISOString(),
    fps: currentFps,
    latency: inferenceLatency,
    confidence: averageConfidence,
    people: detectedPeople,
    landmarks: visibleLandmarks
  };
  analytics.updateChart(sample);
  if (sessionActive && animationFrame) analytics.add(sample);
  if (sessionActive) {
    maxSessionFps = Math.max(maxSessionFps, currentFps);
    $("#maximumFps").textContent = String(maxSessionFps);
    $("#averageFps").textContent = sessionFrames ? (sessionFpsTotal / sessionFrames).toFixed(1) : "—";
  }
}

async function initialize() {
  renderAngleList();
  stage.classList.toggle("mirrored", settings.mirror);
  $("#resolutionSelect").value = settings.resolution;
  camera = new CameraController(video, $("#cameraSelect"), updateCameraStatus);
  camera.constraints = resolutionConstraints(settings.resolution);
  await camera.refreshDevices();
  connectSettings(settings, onSettingChange);
  bindEvents();
  $("#cameraSelect").addEventListener("change", () => {
    if (!camera.stream) return;
    camera.start(camera.select.value ? { deviceId: camera.select.value } : {}).then(() => {
      restartInference();
    }).catch((error) => showCameraError(error.message));
  });
  $("#resolutionSelect").value = settings.resolution;
  $("#exerciseSelect").value = exerciseTracker.exercise;
  renderExercise(exerciseTracker.snapshot());
  graphTimer = window.setInterval(updatePerformance, 1000);
  window.addEventListener("pagehide", () => clearInterval(graphTimer), { once: true });
}

initialize().catch((error) => {
  console.error("PoseVision could not initialize.", error);
  updateModelStatus("error", `Application initialization failed: ${error.message}`);
});
