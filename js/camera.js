export class CameraController {
  constructor(video, select, onStatus) {
    this.video = video;
    this.select = select;
    this.onStatus = onStatus;
    this.stream = null;
    this.devices = [];
    this.facingMode = "user";
    this.constraints = { width: 1280, height: 720 };
    navigator.mediaDevices?.addEventListener?.("devicechange", () => this.refreshDevices());
  }

  async refreshDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      this.devices = (await navigator.mediaDevices.enumerateDevices()).filter((item) => item.kind === "videoinput");
      const selected = this.select.value;
      this.select.replaceChildren(new Option("Select camera", ""));
      this.devices.forEach((device, index) => {
        const option = new Option(device.label || `Camera ${index + 1}`, device.deviceId);
        this.select.add(option);
      });
      if (this.devices.some((device) => device.deviceId === selected)) this.select.value = selected;
    } catch (error) {
      console.warn("Unable to enumerate cameras.", error);
    }
  }

  async start(options = {}) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera access is not supported in this browser. Use a current version of Chrome, Edge, or Firefox over HTTPS or localhost.");
    }
    this.stop();
    const video = { ...this.constraints, ...options };
    if (!video.deviceId && !video.facingMode) video.facingMode = this.facingMode;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
      this.video.srcObject = this.stream;
      await this.video.play();
      const track = this.stream.getVideoTracks()[0];
      await this.refreshDevices();
      const trackSettings = track?.getSettings?.() || {};
      if (trackSettings.deviceId && this.devices.some((device) => device.deviceId === trackSettings.deviceId)) {
        this.select.value = trackSettings.deviceId;
      }
      this.facingMode = trackSettings.facingMode || this.facingMode;
      this.onStatus?.("active", trackSettings);
      return this.video;
    } catch (error) {
      this.stop();
      const friendlyError = this.#friendlyError(error);
      friendlyError.name = error.name || friendlyError.name;
      throw friendlyError;
    }
  }

  async switchCamera() {
    const currentTrack = this.stream?.getVideoTracks()[0];
    const currentSettings = currentTrack?.getSettings?.() || {};
    const currentFacing = currentSettings.facingMode || this.facingMode;
    const nextFacing = currentFacing === "environment" ? "user" : "environment";
    const currentDeviceId = currentSettings.deviceId || this.select.value;
    this.facingMode = nextFacing;

    try {
      await this.start({ facingMode: { exact: nextFacing } });
    } catch (error) {
      if (!["OverconstrainedError", "NotFoundError", "DevicesNotFoundError"].includes(error.name)) {
        this.facingMode = currentFacing;
        throw error;
      }
      const alternative = currentDeviceId
        ? this.devices.find((device) => device.deviceId !== currentDeviceId)
        : null;
      if (!alternative) {
        this.facingMode = currentFacing;
        throw error;
      }
      this.facingMode = nextFacing;
      await this.start({ deviceId: alternative.deviceId });
    }
  }

  async setResolution(value) {
    const [width, height] = value.split("x").map(Number);
    this.constraints = { width, height };
    if (this.stream) await this.start(this.select.value ? { deviceId: this.select.value } : {});
  }

  stop() {
    if (this.stream) this.stream.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.video.pause();
    this.video.srcObject = null;
    this.onStatus?.("stopped");
  }

  #friendlyError(error) {
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      return new Error("Camera permission was denied. Allow camera access for this site in your browser’s address-bar settings, then try again.");
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return new Error("No camera was found. Connect a camera and try again.");
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return new Error("The camera is busy or unavailable. Close other apps using it and try again.");
    }
    if (error.name === "OverconstrainedError") {
      return new Error("The requested camera mode or resolution is unsupported. Choose another camera or lower the resolution.");
    }
    return new Error(error.message || "Unable to start the camera. Check browser permissions and try again.");
  }
}
