import {
  PRIVACY_FEATURES,
  STORAGE_KEY,
  buildDefaultSettings,
  normalizeSettings
} from "./features.js";

/**
 * Serializes apply operations to avoid out-of-order ChromeSetting writes
 * when the user toggles multiple controls quickly.
 */
let syncQueue = Promise.resolve();

function enqueueSync(task) {
  const run = syncQueue.then(task, task);
  syncQueue = run.catch(() => {});
  return run;
}

/**
 * Safely resolves a chrome.privacy ChromeSetting object.
 * @param {{ namespace: string, property: string }} feature
 */
function resolvePrivacySetting(feature) {
  const ns = chrome.privacy?.[feature.namespace];
  const setting = ns?.[feature.property];
  if (!setting || typeof setting.get !== "function" || typeof setting.set !== "function") {
    return null;
  }
  return setting;
}

/**
 * Reads and normalizes extension settings from isolated local storage.
 */
async function readSettings() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return normalizeSettings(stored[STORAGE_KEY]);
}

/**
 * Persists normalized extension settings to local storage.
 * @param {{ enabled: boolean, showBadge: boolean, features: Record<string, boolean> }} settings
 */
async function saveSettings(settings) {
  const normalized = normalizeSettings(settings);
  await chrome.storage.local.set({ [STORAGE_KEY]: normalized });
  return normalized;
}

/**
 * Applies or clears a single chrome.privacy setting without clobbering
 * user or enterprise-managed preferences when disabled.
 */
async function applyFeature(feature, shouldEnforce) {
  const setting = resolvePrivacySetting(feature);
  if (!setting) {
    return {
      id: feature.id,
      status: "unavailable",
      active: false,
      levelOfControl: "not_controllable"
    };
  }

  try {
    const current = await setting.get({});
    const controllable =
      current.levelOfControl === "controllable_by_this_extension" ||
      current.levelOfControl === "controlled_by_this_extension";

    if (shouldEnforce) {
      if (controllable) {
        await setting.set({ value: feature.hardenedValue });
      }
      const updated = await setting.get({});
      const controlled = updated.levelOfControl === "controlled_by_this_extension";
      return {
        id: feature.id,
        status: controlled ? "enforced" : updated.levelOfControl,
        active: updated.value === feature.hardenedValue,
        levelOfControl: updated.levelOfControl
      };
    }

    if (current.levelOfControl === "controlled_by_this_extension") {
      await setting.clear({});
    }
    const updated = await setting.get({});
    return {
      id: feature.id,
      status: "idle",
      active: false,
      levelOfControl: updated.levelOfControl
    };
  } catch (error) {
    return {
      id: feature.id,
      status: "error",
      active: false,
      levelOfControl: "not_controllable",
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

/**
 * Updates the toolbar badge with the active protection count or OFF state.
 */
async function updateBadge(settings, statuses) {
  if (!settings.showBadge) {
    await chrome.action.setBadgeText({ text: "" });
    return;
  }

  if (!settings.enabled) {
    await chrome.action.setBadgeText({ text: "OFF" });
    await chrome.action.setBadgeBackgroundColor({ color: "#475569" });
    await chrome.action.setBadgeTextColor({ color: "#f8fafc" });
    return;
  }

  const enforcedCount = statuses.filter((item) => item.status === "enforced").length;
  await chrome.action.setBadgeText({ text: String(enforcedCount) });
  await chrome.action.setBadgeBackgroundColor({
    color: enforcedCount > 0 ? "#0d9488" : "#475569"
  });
  await chrome.action.setBadgeTextColor({ color: "#ffffff" });
}

/**
 * Applies all configured privacy controls and refreshes the badge.
 */
function syncAll(settings) {
  return enqueueSync(async () => {
    const statuses = await Promise.all(
      PRIVACY_FEATURES.map((feature) =>
        applyFeature(feature, Boolean(settings.enabled && settings.features[feature.id]))
      )
    );
    await updateBadge(settings, statuses);
    return { settings, statuses };
  });
}

async function initializeExtension() {
  const settings = await readSettings();
  await saveSettings(settings);
  await syncAll(settings);
}

chrome.runtime.onInstalled.addListener(() => {
  initializeExtension().catch((error) => {
    console.error("Minimal Footprint initialization failed:", error);
  });
});

chrome.runtime.onStartup.addListener(() => {
  initializeExtension().catch((error) => {
    console.error("Minimal Footprint startup sync failed:", error);
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !message || typeof message.type !== "string") {
    return false;
  }

  (async () => {
    switch (message.type) {
      case "GET_STATE": {
        const settings = await readSettings();
        const result = await syncAll(settings);
        return { ok: true, ...result };
      }

      case "UPDATE_SETTINGS": {
        const current = await readSettings();
        const patch = message.payload && typeof message.payload === "object" ? message.payload : {};
        const merged = normalizeSettings({
          enabled: typeof patch.enabled === "boolean" ? patch.enabled : current.enabled,
          showBadge: typeof patch.showBadge === "boolean" ? patch.showBadge : current.showBadge,
          features: {
            ...current.features,
            ...(patch.features && typeof patch.features === "object" ? patch.features : {})
          }
        });
        const saved = await saveSettings(merged);
        const result = await syncAll(saved);
        return { ok: true, ...result };
      }

      case "RESET_SETTINGS": {
        const saved = await saveSettings(buildDefaultSettings());
        const result = await syncAll(saved);
        return { ok: true, ...result };
      }

      default:
        return { ok: false, error: "Unsupported message type." };
    }
  })()
    .then(sendResponse)
    .catch((error) => {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      });
    });

  return true;
});
