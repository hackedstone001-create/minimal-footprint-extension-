import { PRIVACY_FEATURES } from "./features.js";

const masterToggle = document.getElementById("master-toggle");
const badgeToggle = document.getElementById("badge-toggle");
const resetButton = document.getElementById("reset-button");
const statusBar = document.querySelector(".status-bar");
const statusText = document.getElementById("status-text");
const statusCount = document.getElementById("status-count");
const featuresList = document.getElementById("features-list");
const errorBanner = document.getElementById("error-banner");
const actionFeedback = document.getElementById("action-feedback");

const featureInputs = new Map();
const featureRows = new Map();
const featureLockBadges = new Map();

let feedbackTimer = null;

function showError(message) {
  if (!message) {
    errorBanner.hidden = true;
    errorBanner.textContent = "";
    return;
  }
  errorBanner.textContent = message;
  errorBanner.hidden = false;
}

function showFeedback(message) {
  clearTimeout(feedbackTimer);
  actionFeedback.textContent = message;
  if (message) {
    feedbackTimer = setTimeout(() => {
      actionFeedback.textContent = "";
    }, 1800);
  }
}

function sendCommand(type, payload) {
  return chrome.runtime.sendMessage({ type, payload });
}

function getLockLabel(statusInfo) {
  if (!statusInfo) {
    return "";
  }
  if (statusInfo.status === "unavailable") {
    return "Unavailable";
  }
  if (statusInfo.levelOfControl === "controlled_by_other_extensions") {
    return "Other extension";
  }
  if (statusInfo.levelOfControl === "not_controllable") {
    return "Policy managed";
  }
  if (statusInfo.status === "error") {
    return "Blocked";
  }
  return "";
}

function buildFeatureList() {
  const fragment = document.createDocumentFragment();

  for (const feature of PRIVACY_FEATURES) {
    const li = document.createElement("li");
    li.className = "feature-row";

    const info = document.createElement("div");
    info.className = "feature-info";

    const titleRow = document.createElement("div");
    titleRow.className = "feature-title-row";

    const title = document.createElement("span");
    title.className = "feature-title";
    title.textContent = feature.title;

    const lockPill = document.createElement("span");
    lockPill.className = "lock-pill";
    lockPill.hidden = true;

    titleRow.append(title, lockPill);

    const desc = document.createElement("span");
    desc.className = "feature-desc";
    desc.textContent = feature.description;

    info.append(titleRow, desc);

    const label = document.createElement("label");
    label.className = "switch switch-sm";
    label.setAttribute("aria-label", feature.title);

    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("role", "switch");
    input.dataset.featureId = feature.id;

    input.addEventListener("change", async () => {
      await updateSettings({
        features: { [feature.id]: input.checked }
      });
    });

    const slider = document.createElement("span");
    slider.className = "slider";

    label.append(input, slider);
    li.append(info, label);
    fragment.appendChild(li);

    featureInputs.set(feature.id, input);
    featureRows.set(feature.id, li);
    featureLockBadges.set(feature.id, lockPill);
  }

  featuresList.appendChild(fragment);
}

function renderState(state) {
  const { settings, statuses } = state;
  const statusById = new Map(statuses.map((item) => [item.id, item]));

  masterToggle.checked = settings.enabled;
  badgeToggle.checked = settings.showBadge;

  const enforcedCount = statuses.filter((item) => item.status === "enforced").length;
  const totalCount = PRIVACY_FEATURES.length;

  statusBar.classList.toggle("is-active", settings.enabled && enforcedCount > 0);
  statusBar.classList.toggle("is-paused", !settings.enabled || enforcedCount === 0);

  if (!settings.enabled) {
    statusText.textContent = "Protection Paused";
    statusCount.textContent = "Chrome defaults active";
  } else if (enforcedCount === 0) {
    statusText.textContent = "Enabled (0 rules active)";
    statusCount.textContent = `0 / ${totalCount}`;
  } else {
    statusText.textContent = "Protection Active";
    statusCount.textContent = `${enforcedCount} / ${totalCount} enforced`;
  }

  for (const feature of PRIVACY_FEATURES) {
    const input = featureInputs.get(feature.id);
    const row = featureRows.get(feature.id);
    const lockBadge = featureLockBadges.get(feature.id);
    const info = statusById.get(feature.id);

    const lockLabel = getLockLabel(info);
    const isLocked = Boolean(lockLabel);

    input.checked = Boolean(settings.features[feature.id]);
    input.disabled = !settings.enabled || isLocked;
    row.classList.toggle("is-disabled", !settings.enabled || isLocked);

    if (isLocked) {
      lockBadge.textContent = lockLabel;
      lockBadge.hidden = false;
    } else {
      lockBadge.textContent = "";
      lockBadge.hidden = true;
    }
  }
}

async function loadState() {
  try {
    showError("");
    const response = await sendCommand("GET_STATE");
    if (!response?.ok) {
      throw new Error(response?.error || "Unable to read extension state.");
    }
    renderState(response);
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error));
  }
}

async function updateSettings(payload) {
  try {
    showError("");
    const response = await sendCommand("UPDATE_SETTINGS", payload);
    if (!response?.ok) {
      throw new Error(response?.error || "Unable to save settings.");
    }
    renderState(response);
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error));
    await loadState();
  }
}

masterToggle.addEventListener("change", async () => {
  await updateSettings({ enabled: masterToggle.checked });
});

badgeToggle.addEventListener("change", async () => {
  await updateSettings({ showBadge: badgeToggle.checked });
});

resetButton.addEventListener("click", async () => {
  try {
    showError("");
    const response = await sendCommand("RESET_SETTINGS");
    if (!response?.ok) {
      throw new Error(response?.error || "Unable to reset settings.");
    }
    renderState(response);
    showFeedback("Defaults restored");
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error));
  }
});

buildFeatureList();
loadState();
