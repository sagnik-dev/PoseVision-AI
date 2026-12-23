const STORAGE_KEY = "posevision-ai-settings-v1";

export const DEFAULT_SETTINGS = Object.freeze({
  detectionConfidence: 0.5,
  trackingConfidence: 0.5,
  modelQuality: "full",
  peopleCount: 1,
  resolution: "1280x720",
  mirror: true,
  showLandmarks: true,
  showConnections: true,
  showLabels: false,
  confidenceThreshold: 0.5,
  jointSize: 4,
  lineWidth: 2,
  skeletonColor: "#47e9e3",
  skeletonOpacity: 0.9
});

export function loadSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch (error) {
    console.warn("Could not load saved settings; defaults will be used.", error);
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn("Settings could not be saved in this browser.", error);
  }
}

export function connectSettings(settings, onChange) {
  const elements = {
    detectionConfidence: document.querySelector("#detectionConfidence"),
    trackingConfidence: document.querySelector("#trackingConfidence"),
    modelQuality: document.querySelector("#modelQuality"),
    peopleCount: document.querySelector("#peopleCount"),
    showLandmarks: document.querySelector("#showLandmarks"),
    showConnections: document.querySelector("#showConnections"),
    showLabels: document.querySelector("#showLabels"),
    confidenceThreshold: document.querySelector("#confidenceThreshold"),
    jointSize: document.querySelector("#jointSize"),
    lineWidth: document.querySelector("#lineWidth"),
    skeletonColor: document.querySelector("#skeletonColor"),
    skeletonOpacity: document.querySelector("#skeletonOpacity")
  };

  const readValue = (key, element) => {
    if (element.type === "checkbox") return element.checked;
    if (element.type === "range" || element.type === "number") return Number(element.value);
    if (key === "peopleCount") return Number(element.value);
    if (key === "skeletonOpacity") return Number(element.value) / 100;
    return element.value;
  };
  const reflect = (key, element, value) => {
    element.value = key === "skeletonOpacity" ? String(Math.round(value * 100)) : String(value);
    if (element.type === "checkbox") element.checked = Boolean(value);
  };

  Object.entries(elements).forEach(([key, element]) => {
    reflect(key, element, settings[key]);
    const eventName = element.type === "range" ? "input" : "change";
    element.addEventListener(eventName, () => {
      settings[key] = readValue(key, element);
      saveSettings(settings);
      updateSettingLabels(key, settings[key]);
      onChange(key, settings[key]);
    });
    updateSettingLabels(key, settings[key]);
  });

  document.querySelector("#resetSettingsButton").addEventListener("click", () => {
    Object.assign(settings, DEFAULT_SETTINGS);
    Object.entries(elements).forEach(([key, element]) => {
      reflect(key, element, settings[key]);
      updateSettingLabels(key, settings[key]);
    });
    saveSettings(settings);
    onChange("reset", settings);
  });
  document.querySelector("#resetVisualButton").addEventListener("click", () => {
    ["showLandmarks", "showConnections", "showLabels", "confidenceThreshold", "jointSize", "lineWidth", "skeletonColor", "skeletonOpacity"]
      .forEach((key) => {
        settings[key] = DEFAULT_SETTINGS[key];
        reflect(key, elements[key], settings[key]);
        updateSettingLabels(key, settings[key]);
      });
    saveSettings(settings);
    onChange("visual-reset", settings);
  });

  return elements;
}

function updateSettingLabels(key, value) {
  const outputSelectors = {
    detectionConfidence: "#detectionConfidence + output",
    trackingConfidence: "#trackingConfidence + output"
  };
  if (outputSelectors[key]) document.querySelector(outputSelectors[key]).value = Number(value).toFixed(2);
  const labels = {
    confidenceThreshold: ["#thresholdValue", Number(value).toFixed(2)],
    jointSize: ["#jointSizeValue", `${value} px`],
    lineWidth: ["#lineWidthValue", `${value} px`],
    skeletonOpacity: ["#opacityValue", `${Math.round(value * 100)}%`]
  };
  if (labels[key]) document.querySelector(labels[key][0]).textContent = labels[key][1];
}
