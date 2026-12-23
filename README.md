# PoseVision AI

A browser-based movement analysis dashboard using MediaPipe Tasks Vision. Camera frames and inference stay on the user's device; this site does not record or upload video.

## Features

- Live webcam capture with camera selection, front/rear switching, resolution controls, mirroring, and permission/error states.
- MediaPipe Pose Landmarker (33 body landmarks, configurable one-to-four people) plus an optional MediaPipe Hand Landmarker for hand keypoints.
- Customizable 2D skeleton overlay, live joint angles and posture feedback, symmetry estimate, and heuristic squat, push-up, plank, and bicep-curl coaching.
- Optional interactive 3D skeleton with orbit, zoom, and pan controls.
- FPS, inference latency, confidence, people/landmark counts, performance chart, session timer, and CSV export.
- Responsive interface; settings are stored locally in browser storage.

Exercise phases and posture cues use landmark-angle heuristics. They are intended for general movement feedback, not clinical or medical assessment. Pose depth in the 3D view is estimated from a single RGB camera and is not a measured distance.

## Run locally

No build step, backend, package install, or API key is required. Serve the project directory from localhost, for example:

```powershell
python -m http.server 8000
```

Open `http://localhost:8000`. Modern browsers require a secure context (`localhost` or HTTPS) for camera access. The first model load requires an internet connection to fetch MediaPipe's pinned JavaScript/WASM runtime and model files from jsDelivr and Google Cloud Storage. Camera video is not sent to either service.

## GitHub Pages deployment

1. Push the contents of this folder to the repository's default branch.
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Choose the default branch and the repository root (`/`) as the folder, then save.
5. Wait for the Pages deployment and open the HTTPS URL shown in the Pages settings.

All local stylesheet, script, and UI links use relative paths, so the app also works from a repository subpath (for example `https://username.github.io/repository/`). It is fully static; no server functions or secrets need configuring.

## Browser requirements and notes

- Use a current Chrome, Edge, or Firefox browser with WebGL enabled for GPU inference and the 3D view. Pose inference falls back to CPU when the GPU delegate cannot initialize; CPU inference may run at a lower frame rate.
- Camera access requires permission. If access is denied, allow it in the browser's site settings and retry.
- The Lite, Full, and Heavy pose models trade accuracy for compute. A slower device may benefit from Lite, fewer detected people, or a lower camera resolution.
- The 3D view displays MediaPipe's estimated world landmarks, not calibrated or medical-grade depth measurements.
- Model and WASM files are fetched remotely at runtime and may be subject to their upstream licenses and availability. See the MediaPipe Tasks Vision documentation and model pages for details.

## Project layout

```text
index.html
css/                 UI, dashboard, and responsive styles
js/                  camera, inference, rendering, analytics, and movement modules
```
